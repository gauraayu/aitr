import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { Assessment, Attempt, Answer, ProctorEvent, User, Enrollment, Classroom, CodeRevision, CodeRun, FINAL_STATUSES } from '../models/index.js';
import { REVIEW_STATUS } from '../models/exam.js';
import { ah, ok, bad, oid, notFound, paging } from '../lib/http.js';
import { requireRole, audit, STAFF, isAdmin } from '../lib/auth.js';
import { loadAssessmentForStaff, loadAttemptForStaff } from '../lib/access.js';
import { liveRow, submitAttempt, recordEvent, pushRow, computeDeadline, startAttempt } from '../lib/examService.js';
import { scheduleAt } from '../jobs/queue.js';
import { emitAttempt, emitStudents, emitStaff } from '../realtime/io.js';
import { config } from '../config.js';

export const liveRouter = Router();
liveRouter.use(requireRole(...STAFF));

/* ---------------- Snapshot of the command centre ---------------- */
liveRouter.get(
  '/assessments/:id',
  ah(async (req, res) => {
    const as = await loadAssessmentForStaff(req, req.params.id, true);
    const [group, teacher, attempts, registered, answered, events] = await Promise.all([
      Classroom.findById(as.classroomId).lean(),
      User.findById(as.teacherId).select('name designation').lean(),
      Attempt.find({ assessmentId: as._id, isPreview: false }).populate('studentId', 'name student').lean(),
      Enrollment.find({ classroomId: as.classroomId }).populate('studentId', 'name student').lean(),
      Answer.aggregate([{ $match: { assessmentId: as._id, value: { $nin: [null, ''] } } }, { $group: { _id: '$attemptId', n: { $sum: 1 } } }]),
      ProctorEvent.find({ assessmentId: as._id, type: { $nin: ['ANSWER_SAVED', 'QUESTION_OPENED'] } }).sort({ at: -1 }).limit(100).populate('studentId', 'name student').lean(),
    ]);
    const answeredMap = new Map(answered.map((x) => [String(x._id), x.n]));
    const rows = attempts.map((a: any) => liveRow(a, a.studentId, answeredMap.get(String(a._id)) ?? 0, as.questions.length));
    const joinedIds = new Set(attempts.map((a: any) => String(a.studentId?._id)));
    const notJoined = registered.filter((e: any) => e.studentId && !joinedIds.has(String(e.studentId._id))).map((e: any) => ({ studentId: e.studentId._id, name: e.studentId.name, rollNumber: e.studentId.student?.rollNumber }));
    const cnt = (f: (r: any) => boolean) => rows.filter(f).length;
    ok(res, {
      serverNow: new Date(),
      assessment: { id: as._id, title: as.title, status: as.status, code: as.code, durationMin: as.durationMin, startedAt: as.startedAt, endAt: as.endAt, totalQuestions: as.questions.length, totalMarks: as.totalMarks, security: as.security, requireAdmission: as.requireAdmission, announcements: as.announcements, resultMode: as.resultMode, classroomId: as.classroomId, mode: (as as any).mode ?? 'ASSESSMENT', teacherName: (teacher as any)?.name, teacherDesignation: (teacher as any)?.designation, group: group ? { name: (group as any).name, course: (group as any).course, branch: (group as any).branch, academicYear: (group as any).academicYear, semester: (group as any).semester, section: (group as any).section, subject: (group as any).subject, room: (group as any).room } : null, expectedStudents: (as as any).expectedStudents || undefined },
      summary: {
        registered: registered.length,
        joined: rows.length,
        waiting: cnt((r) => ['WAITING', 'READY'].includes(r.status)),
        ready: cnt((r) => r.status === 'READY'),
        technicalIssues: cnt((r) => r.status === 'WAITING' && r.admitted && r.systemCheckPassed === false && !!r.lastActivityAt),
        active: cnt((r) => ['IN_PROGRESS', 'SECURITY_LOCKED', 'TEACHER_LOCKED'].includes(r.status) && !r.inactive && r.connection !== 'OFFLINE'),
        inactive: cnt((r) => ['IN_PROGRESS', 'SECURITY_LOCKED', 'TEACHER_LOCKED'].includes(r.status) && r.inactive),
        flagged: cnt((r) => (r.counters?.flags ?? 0) > 0),
        disconnected: cnt((r) => r.connection === 'OFFLINE' && !FINAL_STATUSES.includes(r.status)),
        submitted: cnt((r) => r.status === 'SUBMITTED'),
        autoSubmitted: cnt((r) => r.status === 'AUTO_SUBMITTED'),
      },
      rows,
      notJoined,
      events: events.map((e: any) => ({ id: e._id, attemptId: e.attemptId, type: e.type, message: e.message, severity: e.severity, isFlag: e.isFlag, at: e.at, durationSec: e.durationSec, reviewStatus: e.reviewStatus })),
    });
  }),
);

/* ---------------- Exam-level controls ---------------- */
liveRouter.post(
  '/assessments/:id/control',
  ah(async (req, res) => {
    const as = await loadAssessmentForStaff(req, req.params.id);
    const b = z.object({ action: z.enum(['start', 'pause', 'resume', 'end', 'extend', 'announce', 'close_joining', 'open_joining']), minutes: z.coerce.number().int().min(1).max(240).optional(), message: z.string().trim().max(500).optional(), reason: z.string().trim().max(300).optional() }).parse(req.body);
    const now = new Date();
    switch (b.action) {
      case 'start': {
        if (!['PUBLISHED', 'SCHEDULED'].includes(as.status)) throw bad('Only a published examination can be started');
        as.status = 'LIVE';
        as.startedAt = now;
        await as.save();
        emitStudents(as._id, 'examination_started', { at: now });
        break;
      }
      case 'pause': {
        if (as.status !== 'LIVE') throw bad('Examination is not live');
        as.status = 'PAUSED';
        as.pausedAt = now;
        await as.save();
        emitStudents(as._id, 'examination_paused', { at: now, message: b.message });
        break;
      }
      case 'resume': {
        if (as.status !== 'PAUSED') throw bad('Examination is not paused');
        const pausedMs = now.getTime() - new Date(as.pausedAt).getTime();
        as.status = 'LIVE';
        as.pausedAt = undefined;
        await as.save();
        // Paused time is given back to every running student.
        const running = await Attempt.find({ assessmentId: as._id, status: { $in: ['IN_PROGRESS', 'SECURITY_LOCKED', 'TEACHER_LOCKED'] } });
        for (const a of running as any[]) {
          a.deadlineAt = new Date(new Date(a.deadlineAt).getTime() + pausedMs);
          await a.save();
          await scheduleAt('time-up', `timeup:${a._id}:${a.deadlineAt.getTime()}`, a.deadlineAt, { attemptId: String(a._id) });
          emitAttempt(a._id, 'deadline_changed', { deadlineAt: a.deadlineAt });
        }
        emitStudents(as._id, 'examination_resumed', { at: now });
        break;
      }
      case 'extend': {
        if (!b.minutes) throw bad('Minutes required');
        as.durationMin += b.minutes;
        if (as.endAt) as.endAt = new Date(new Date(as.endAt).getTime() + b.minutes * 60000);
        await as.save();
        const running = await Attempt.find({ assessmentId: as._id, status: { $in: ['IN_PROGRESS', 'SECURITY_LOCKED', 'TEACHER_LOCKED'] } });
        for (const a of running as any[]) {
          a.deadlineAt = new Date(new Date(a.deadlineAt).getTime() + b.minutes * 60000);
          await a.save();
          await scheduleAt('time-up', `timeup:${a._id}:${a.deadlineAt.getTime()}`, a.deadlineAt, { attemptId: String(a._id) });
          emitAttempt(a._id, 'deadline_changed', { deadlineAt: a.deadlineAt, message: `Time extended by ${b.minutes} minutes` });
        }
        break;
      }
      case 'announce': {
        if (!b.message) throw bad('Message required');
        as.announcements.push({ at: now, message: b.message, by: req.user!.id });
        await as.save();
        emitStudents(as._id, 'teacher_announcement', { at: now, message: b.message });
        break;
      }
      case 'close_joining':
      case 'open_joining':
        as.code.joiningClosed = b.action === 'close_joining';
        await as.save();
        break;
      case 'end': {
        if (!['LIVE', 'PAUSED', 'PUBLISHED', 'SCHEDULED'].includes(as.status)) throw bad('Examination is not running');
        as.status = 'ENDED';
        as.endedAt = now;
        as.code.enabled = false;
        await as.save();
        const open = await Attempt.find({ assessmentId: as._id, status: { $nin: FINAL_STATUSES } }).select('_id status').lean();
        for (const a of open) {
          if (['WAITING', 'READY'].includes(a.status)) await Attempt.updateOne({ _id: a._id }, { $set: { status: 'REMOVED', submitNote: 'Examination ended before start' } });
          else await submitAttempt(a._id, 'EXAM_ENDED', { by: req.user!.id });
        }
        // AFTER_END results are released now (only fully auto-evaluated ones)
        if (as.resultMode === 'AFTER_END') {
          await Attempt.updateMany({ assessmentId: as._id, isPreview: false, status: { $in: ['SUBMITTED', 'AUTO_SUBMITTED'] }, evalStatus: { $in: ['AUTO_DONE', 'REVIEWED'] } }, { $set: { resultPublished: true, publishedAt: now } });
        }
        emitStudents(as._id, 'examination_ended', { at: now });
        break;
      }
    }
    await audit(req, `EXAM_${b.action.toUpperCase()}`, { targetType: 'Assessment', targetId: as._id, reason: b.reason ?? b.message, meta: { minutes: b.minutes } });
    emitStaff(as._id, 'exam_status', { status: as.status, durationMin: as.durationMin });
    ok(res, { status: as.status, durationMin: as.durationMin, code: as.code });
  }),
);

/* ---------------- Per-student controls ---------------- */
liveRouter.post(
  '/attempts/:id/control',
  ah(async (req, res) => {
    const { attempt: a, assessment: as } = await loadAttemptForStaff(req, req.params.id);
    const b = z
      .object({
        action: z.enum(['admit', 'remove', 'warn', 'lock', 'unlock', 'extend', 'force_submit', 'reopen', 'allow_reconnect', 'system_check_exception', 'camera_exempt', 'request_camera']),
        message: z.string().trim().max(500).optional(),
        reason: z.string().trim().max(500).optional(),
        minutes: z.coerce.number().int().min(1).max(240).optional(),
      })
      .parse(req.body);
    const student: any = await User.findById(a.studentId).select('name student').lean();
    const who = `${student?.name} (${student?.student?.rollNumber ?? '-'})`;
    const needReason = ['force_submit', 'reopen', 'remove', 'lock'];
    if (needReason.includes(b.action) && !b.reason) throw bad('A reason is required for this action');
    switch (b.action) {
      case 'admit':
        a.admitted = true;
        if (a.status === 'WAITING' && a.systemCheck?.passed) a.status = 'READY';
        await a.save();
        emitAttempt(a._id, 'admitted', {});
        break;
      case 'remove':
        if (FINAL_STATUSES.includes(a.status)) throw bad('Attempt already finished');
        if (['IN_PROGRESS', 'SECURITY_LOCKED', 'TEACHER_LOCKED'].includes(a.status)) throw bad('Student has started — use force submit instead');
        a.status = 'REMOVED';
        a.submitNote = b.reason;
        await a.save();
        emitAttempt(a._id, 'removed', { reason: b.reason });
        break;
      case 'warn':
        if (!b.message) throw bad('Warning message required');
        await Attempt.updateOne({ _id: a._id }, { $inc: { 'counters.warnings': 1 } });
        await recordEvent(a, as, { type: 'TEACHER_WARNING', message: `Teacher warning to ${who}: ${b.message}`, severity: 'MEDIUM', meta: { by: req.user!.id } });
        emitAttempt(a._id, 'warning_sent', { message: b.message, at: new Date() });
        break;
      case 'lock':
        if (a.status !== 'IN_PROGRESS') throw bad('Only an in-progress attempt can be locked');
        a.status = 'TEACHER_LOCKED';
        await a.save();
        await recordEvent(a, as, { type: 'TEACHER_ACTION', message: `Teacher locked ${who}'s examination: ${b.reason}`, severity: 'MEDIUM' });
        emitAttempt(a._id, 'examination_locked', { reason: b.reason });
        break;
      case 'unlock':
        if (a.status !== 'TEACHER_LOCKED') throw bad('Attempt is not locked by teacher');
        a.status = 'IN_PROGRESS';
        await a.save();
        await recordEvent(a, as, { type: 'TEACHER_ACTION', message: `Teacher unlocked ${who}'s examination`, severity: 'INFO' });
        emitAttempt(a._id, 'examination_unlocked', {});
        break;
      case 'extend': {
        if (!b.minutes) throw bad('Minutes required');
        a.extraMinutes = (a.extraMinutes ?? 0) + b.minutes;
        if (a.deadlineAt) {
          a.deadlineAt = new Date(new Date(a.deadlineAt).getTime() + b.minutes * 60000);
          await scheduleAt('time-up', `timeup:${a._id}:${a.deadlineAt.getTime()}`, a.deadlineAt, { attemptId: String(a._id) });
        }
        await a.save();
        await recordEvent(a, as, { type: 'TEACHER_ACTION', message: `Teacher gave ${who} ${b.minutes} extra minutes${b.reason ? ` (${b.reason})` : ''}`, severity: 'INFO' });
        emitAttempt(a._id, 'deadline_changed', { deadlineAt: a.deadlineAt, message: `Your time was extended by ${b.minutes} minutes` });
        break;
      }
      case 'force_submit': {
        const r = await submitAttempt(a._id, 'TEACHER_FORCE', { by: req.user!.id, note: b.reason });
        if (!r) throw bad('Attempt already submitted');
        break;
      }
      case 'reopen': {
        if (!FINAL_STATUSES.includes(a.status) || a.status === 'REMOVED') throw bad('Only submitted attempts can be reopened');
        if (['ENDED', 'CANCELLED'].includes(as.status)) throw bad('The examination has ended; it cannot be reopened');
        const minutes = b.minutes ?? Math.max(5, Math.ceil((new Date(a.deadlineAt ?? Date.now()).getTime() - new Date(a.submittedAt ?? Date.now()).getTime()) / 60000));
        a.reopenHistory.push({ at: new Date(), by: req.user!.id, reason: b.reason, previousStatus: a.status, previousReason: a.submitReason, extraMinutes: minutes });
        a.status = 'IN_PROGRESS';
        a.deadlineAt = new Date(Date.now() + minutes * 60000);
        a.fullscreen = { isFull: false, violationActive: false };
        a.currentQuestionSince = new Date();
        a.resultPublished = false;
        a.evalStatus = 'NOT_STARTED';
        await a.save();
        await scheduleAt('time-up', `timeup:${a._id}:${a.deadlineAt.getTime()}`, a.deadlineAt, { attemptId: String(a._id) });
        await recordEvent(a, as, { type: 'TEACHER_ACTION', message: `Teacher reopened ${who}'s examination for ${minutes} min: ${b.reason}`, severity: 'MEDIUM' });
        emitAttempt(a._id, 'examination_reopened', { deadlineAt: a.deadlineAt });
        break;
      }
      case 'allow_reconnect':
        await User.updateOne({ _id: a.studentId }, { $unset: { currentSessionId: 1 } });
        if (a.status === 'TEACHER_LOCKED') a.status = 'IN_PROGRESS';
        a.connection = 'UNKNOWN';
        await a.save();
        await recordEvent(a, as, { type: 'TEACHER_ACTION', message: `Teacher allowed ${who} to reconnect`, severity: 'INFO' });
        break;
      case 'system_check_exception':
        a.systemCheck = { ...(a.systemCheck?.toObject?.() ?? a.systemCheck ?? {}), passed: true, exception: b.reason ?? 'Approved by teacher', at: new Date() };
        if (a.status === 'WAITING' && a.admitted) a.status = 'READY';
        await a.save();
        emitAttempt(a._id, 'system_check_exception', {});
        break;
      case 'camera_exempt':
        a.accommodations = { cameraExempt: true, note: b.reason };
        await a.save();
        emitAttempt(a._id, 'camera_exempt', {});
        break;
      case 'request_camera':
        emitAttempt(a._id, 'camera_request', { reason: 'teacher' });
        break;
    }
    await audit(req, `ATTEMPT_${b.action.toUpperCase()}`, { targetType: 'Attempt', targetId: a._id, reason: b.reason ?? b.message, meta: { assessmentId: as._id, minutes: b.minutes } });
    await pushRow(a._id, a.assessmentId);
    ok(res, { status: (await Attempt.findById(a._id).select('status').lean())?.status });
  }),
);

/** Start a single student immediately (e.g. late joiner after accommodation). */
liveRouter.post(
  '/attempts/:id/start',
  ah(async (req, res) => {
    const { attempt: a, assessment: as } = await loadAttemptForStaff(req, req.params.id);
    if (as.status !== 'LIVE') throw bad('Examination is not live');
    if (!['WAITING', 'READY'].includes(a.status)) throw bad('Attempt already started');
    a.status = 'READY';
    a.admitted = true;
    await a.save();
    const s = await startAttempt(a._id);
    emitAttempt(a._id, 'examination_started', {});
    ok(res, { status: s.status, deadlineAt: computeDeadline(as, s.startedAt) });
  }),
);

/* ---------------- Student timeline ---------------- */
liveRouter.get(
  '/attempts/:id/timeline',
  ah(async (req, res) => {
    const { attempt: a, assessment: as } = await loadAttemptForStaff(req, req.params.id);
    const [student, events, answers, runs, revisions] = await Promise.all([
      User.findById(a.studentId).select('name email loginId student').lean(),
      ProctorEvent.find({ attemptId: a._id }).sort({ at: 1 }).lean(),
      Answer.find({ attemptId: a._id }).select('qIndex savedAt timeSpentSec visits inactiveSec marksAwarded maxMarks').lean(),
      CodeRun.find({ attemptId: a._id }).select('qIndex kind language status passed total createdAt').sort({ createdAt: 1 }).lean(),
      CodeRevision.countDocuments({ attemptId: a._id }),
    ]);
    ok(res, {
      student,
      attempt: liveRow(a.toObject(), student, answers.filter((x: any) => x.savedAt).length, as.questions.length),
      reopenHistory: a.reopenHistory,
      questionTimes: as.questions.map((q: any, i: number) => {
        const x: any = answers.find((y: any) => y.qIndex === i);
        return { qIndex: i, title: q.title, timeSpentSec: x?.timeSpentSec ?? 0, visits: x?.visits ?? 0, inactiveSec: x?.inactiveSec ?? 0, answered: !!x?.savedAt };
      }),
      events,
      codeRuns: runs,
      codeRevisionCount: revisions,
    });
  }),
);

/** Code playback (meaningful revisions, not keystrokes). */
liveRouter.get(
  '/attempts/:id/code-revisions',
  ah(async (req, res) => {
    const { attempt: a } = await loadAttemptForStaff(req, req.params.id);
    const qIndex = Number(req.query.qIndex ?? 0);
    ok(res, await CodeRevision.find({ attemptId: a._id, qIndex }).sort({ createdAt: 1 }).lean());
  }),
);

/* ---------------- Incidents ---------------- */
liveRouter.get(
  '/incidents',
  ah(async (req, res) => {
    const { page, limit, skip } = paging(req);
    const f: any = { institutionId: oid(req.user!.institutionId), isFlag: true };
    if (!isAdmin(req.user)) f.teacherId = oid(req.user!.id);
    if (req.query.assessmentId) f.assessmentId = oid(req.query.assessmentId);
    if (req.query.studentId) f.studentId = oid(req.query.studentId);
    if (req.query.type) f.type = String(req.query.type);
    if (req.query.reviewStatus) f.reviewStatus = String(req.query.reviewStatus);
    if (req.query.severity) f.severity = String(req.query.severity);
    if (req.query.from || req.query.to) f.at = { ...(req.query.from ? { $gte: new Date(String(req.query.from)) } : {}), ...(req.query.to ? { $lte: new Date(String(req.query.to)) } : {}) };
    const [items, total] = await Promise.all([
      ProctorEvent.find(f).sort({ at: -1 }).skip(skip).limit(limit).populate('studentId', 'name student').populate('assessmentId', 'title').populate('reviewedBy', 'name').lean(),
      ProctorEvent.countDocuments(f),
    ]);
    ok(res, { items, total, page, limit });
  }),
);

liveRouter.patch(
  '/incidents/:id',
  ah(async (req, res) => {
    const ev: any = await ProctorEvent.findById(oid(req.params.id));
    if (!ev || String(ev.institutionId) !== req.user!.institutionId || (!isAdmin(req.user) && String(ev.teacherId) !== req.user!.id)) throw notFound('Incident');
    const b = z.object({ reviewStatus: z.enum(REVIEW_STATUS), remarks: z.string().max(2000).optional() }).parse(req.body);
    ev.reviewStatus = b.reviewStatus;
    if (b.remarks !== undefined) ev.remarks = b.remarks;
    ev.reviewedBy = req.user!.id;
    ev.reviewedAt = new Date();
    await ev.save();
    await audit(req, 'INCIDENT_REVIEWED', { targetType: 'ProctorEvent', targetId: ev._id, meta: b });
    ok(res, ev);
  }),
);

/* ---------------- Phase 2: media (camera / screen) access token ---------------- */
/** Short-lived HMAC token the separate media server verifies — no shared database needed. */
export function signMediaToken(payload: Record<string, unknown>, ttlSec = 3600) {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec })).toString('base64url');
  const sig = crypto.createHmac('sha256', config.mediaSharedSecret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

liveRouter.post(
  '/assessments/:id/media-token',
  ah(async (req, res) => {
    const as = await loadAssessmentForStaff(req, req.params.id, true);
    if (as.security?.liveWebcam === 'OFF' && !as.security?.liveScreenShare) throw bad('Live camera / screen view is not enabled for this examination');
    ok(res, { mediaUrl: config.mediaUrl, token: signMediaToken({ role: 'viewer', room: String(as._id), userId: req.user!.id }) });
  }),
);
