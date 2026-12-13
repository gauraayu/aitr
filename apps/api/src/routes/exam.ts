import { Router } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { z } from 'zod';
import { academicGrade, engagementGrade, engagementMap } from '../lib/grades.js';
import { Assessment, Attempt, Answer, Enrollment, CodeRun, CodeRevision, User, Classroom, FINAL_STATUSES } from '../models/index.js';
import { CODE_TYPES } from '../models/question.js';
import { ah, ok, bad, notFound, oid, HttpError, forbidden } from '../lib/http.js';
import { requireAuth } from '../lib/auth.js';
import { loadOwnAttempt } from '../lib/access.js';
import {
  publicQuestion,
  startAttempt,
  submitAttempt,
  recordEvent,
  reportFullscreenExit,
  reportFullscreenRestored,
  accrueQuestionTime,
  pushRow,
} from '../lib/examService.js';
import { runBatch, runSql, CompilerUnavailable } from '../lib/compilerClient.js';
import { verifySeb } from '../lib/seb.js';
import { emitStaff, emitAttempt } from '../realtime/io.js';
import { renderTemplate } from '../lib/variables.js';

export const examRouter = Router();
examRouter.use(requireAuth);

const ACTIVE = ['IN_PROGRESS', 'SECURITY_LOCKED', 'TEACHER_LOCKED'];
const perUser = (limit: number, windowMs = 60000) =>
  rateLimit({ windowMs, limit, keyGenerator: (req) => `${req.user?.id ?? ipKeyGenerator(req.ip ?? '')}:${req.baseUrl}${req.route?.path ?? ''}`, standardHeaders: true, legacyHeaders: false, message: { ok: false, error: { code: 'RATE_LIMIT', message: 'Too many requests, slow down.' } } });

/** Students own their attempts; staff may use their own preview attempts. */
async function myAttempt(req: any, withSecret = false) {
  const a = await loadOwnAttempt(req, req.params.id, withSecret);
  if (req.user.role !== 'STUDENT' && !a.isPreview) throw forbidden();
  return a;
}

/* ---------------- Join with code ---------------- */
examRouter.post(
  '/join',
  perUser(10),
  ah(async (req, res) => {
    if (req.user!.role !== 'STUDENT') throw forbidden('Only students can join examinations. Use Preview to try it as a teacher.');
    const { code } = z.object({ code: z.string().trim().min(4).max(12) }).parse(req.body);
    const as: any = await Assessment.findOne({ 'code.value': code.toUpperCase() }).populate('teacherId', 'name').lean();
    const invalid = () => new HttpError(404, 'Invalid examination code', 'INVALID_CODE');
    if (!as || String(as.institutionId) !== req.user!.institutionId) throw invalid();
    if (!as.code?.enabled) throw new HttpError(403, 'This examination code has been disabled by the teacher', 'CODE_DISABLED');
    if (as.code.expiresAt && new Date(as.code.expiresAt) < new Date()) throw new HttpError(403, 'This examination code has expired', 'CODE_EXPIRED');
    if (['DRAFT', 'CANCELLED'].includes(as.status)) throw invalid();
    if (as.status === 'ENDED') throw new HttpError(403, 'This examination has ended', 'EXAM_ENDED');
    if (!(await Enrollment.exists({ classroomId: as.classroomId, studentId: req.user!.id }))) throw new HttpError(403, 'You are not enrolled in the classroom for this examination', 'NOT_ELIGIBLE');
    const seb = verifySeb(req, as.security);
    const previous = await Attempt.find({ assessmentId: as._id, studentId: req.user!.id, isPreview: false }).sort({ attemptNo: -1 }).lean();
    const open = previous.find((p: any) => !FINAL_STATUSES.includes(p.status));
    if (open) return ok(res, { attemptId: open._id, resumed: true, sebRequired: !!as.security?.requireSEB, sebOk: seb.ok });
    if (previous.some((p: any) => p.status === 'REMOVED')) throw new HttpError(403, 'You were removed from this examination by the teacher', 'REMOVED');
    if (previous.length >= (as.attemptLimit ?? 1)) throw new HttpError(409, previous.length ? 'You have already submitted this examination' : 'Attempt limit reached', 'ALREADY_SUBMITTED');
    if (as.code.joiningClosed) throw new HttpError(403, 'Joining has been closed by the teacher', 'JOINING_CLOSED');
    const at = await Attempt.create({
      institutionId: as.institutionId,
      assessmentId: as._id,
      classroomId: as.classroomId,
      studentId: req.user!.id,
      attemptNo: previous.length + 1,
      status: 'WAITING',
      admitted: !as.requireAdmission,
      connection: 'ONLINE',
      lastHeartbeatAt: new Date(),
    });
    const me: any = await User.findById(req.user!.id).select('name student').lean();
    await recordEvent(at, as, { type: 'JOINED', message: `${me.name} (${me.student?.rollNumber ?? '-'}) joined the waiting room` });
    await pushRow(at._id, as._id);
    emitStaff(as._id, 'student_joined', { attemptId: String(at._id) });
    ok(res, { attemptId: at._id, resumed: false, sebRequired: !!as.security?.requireSEB, sebOk: seb.ok }, 201);
  }),
);

/* ---------------- Attempt state ---------------- */
examRouter.get(
  '/attempts/:id',
  ah(async (req, res) => {
    const a = await myAttempt(req);
    const as: any = await Assessment.findById(a.assessmentId).populate('teacherId', 'name').populate('classroomId', 'name subject').lean();
    const live = ACTIVE.includes(a.status);
    const answers = live || FINAL_STATUSES.includes(a.status) ? await Answer.find({ attemptId: a._id }).select('qIndex value language markedForReview savedAt').lean() : [];
    const sec = { ...as.security };
    delete sec.sebConfigKeys;
    delete sec.sebBrowserExamKeys;
    ok(res, {
      serverNow: new Date(),
      attempt: {
        id: a._id,
        status: a.status,
        isPreview: a.isPreview,
        admitted: a.admitted,
        systemCheck: a.systemCheck,
        startedAt: a.startedAt,
        deadlineAt: a.deadlineAt,
        currentQuestion: a.currentQuestion,
        order: a.order,
        fullscreen: a.fullscreen,
        submittedAt: a.submittedAt,
        submitReason: a.submitReason,
        resultPublished: a.resultPublished,
      },
      assessment: {
        id: as._id,
        title: as.title,
        description: as.description,
        status: as.status,
        teacher: as.teacherId?.name,
        classroom: as.classroomId?.name,
        subject: as.subject,
        durationMin: as.durationMin,
        totalQuestions: as.questions.length,
        totalMarks: as.totalMarks,
        instructions: as.instructions,
        resultMode: as.resultMode,
        mode: as.mode ?? 'ASSESSMENT',
        oneWayNavigation: !!as.oneWayNavigation,
        security: sec,
        allowedLanguages: as.allowedLanguages,
        announcements: (as.announcements ?? []).slice(-10),
        startAt: as.startAt,
      },
      questions: live ? as.questions.map((q: any, i: number) => publicQuestion(q, i, a.variants?.[i])) : undefined,
      answers,
    });
  }),
);

/* ---------------- System check ---------------- */
examRouter.post(
  '/attempts/:id/system-check',
  ah(async (req, res) => {
    const a = await myAttempt(req);
    if (FINAL_STATUSES.includes(a.status)) throw bad('Examination already submitted');
    const as: any = await Assessment.findById(a.assessmentId).lean();
    const b = z.object({ checks: z.record(z.string(), z.enum(['PASSED', 'FAILED', 'ACTION_REQUIRED', 'NOT_REQUIRED'])), userAgent: z.string().max(500).optional() }).parse(req.body);
    const s = as.security ?? {};
    const required = ['browser', 'connectivity'];
    if (s.fullscreenRequired) required.push('fullscreen');
    if (s.webcamMonitoring && !a.accommodations?.cameraExempt) required.push('camera', 'face');
    if (s.backgroundNoiseDetection) required.push('microphone');
    if (s.liveScreenShare) required.push('screenShare');
    if (s.requireSEB) required.push('seb');
    if (s.requireSEB) b.checks.seb = verifySeb(req, s).ok ? 'PASSED' : 'FAILED';
    const failed = required.filter((k) => b.checks[k] !== 'PASSED');
    const passed = failed.length === 0 || !!a.systemCheck?.exception;
    a.systemCheck = { passed, at: new Date(), details: { ...b.checks, required, failed, userAgent: b.userAgent }, exception: a.systemCheck?.exception };
    if (passed && a.status === 'WAITING' && a.admitted) a.status = 'READY';
    await a.save();
    await recordEvent(a, as, { type: 'SYSTEM_CHECK', message: passed ? 'System check passed' : `System check failed: ${failed.join(', ')}`, severity: passed ? 'INFO' : 'LOW' });
    await pushRow(a._id, a.assessmentId);
    emitStaff(a.assessmentId, passed ? 'student_ready' : 'student_activity', { attemptId: String(a._id) });
    ok(res, { passed, failed, status: a.status });
  }),
);

/* ---------------- Start ---------------- */
examRouter.post(
  '/attempts/:id/start',
  ah(async (req, res) => {
    let a = await myAttempt(req);
    if (ACTIVE.includes(a.status)) return ok(res, { status: a.status });
    if (FINAL_STATUSES.includes(a.status)) throw bad('Examination already submitted');
    const as: any = await Assessment.findById(a.assessmentId).lean();
    if (as.security?.requireSEB) {
      const v = verifySeb(req, as.security);
      if (!v.ok) throw new HttpError(403, v.reason!, 'SEB_REQUIRED');
    }
    if (!a.admitted) throw new HttpError(403, 'Waiting for the teacher to admit you', 'NOT_ADMITTED');
    if (!a.systemCheck?.passed) throw new HttpError(403, 'Complete the system check first', 'SYSTEM_CHECK');
    let status = as.status;
    if ((status === 'PUBLISHED' || status === 'SCHEDULED') && as.startAt && new Date(as.startAt) <= new Date()) {
      await Assessment.updateOne({ _id: as._id, status }, { $set: { status: 'LIVE', startedAt: new Date() } });
      status = 'LIVE';
    }
    if (status === 'PAUSED') throw new HttpError(409, 'The examination is paused by the teacher', 'PAUSED');
    if (status !== 'LIVE') throw new HttpError(409, 'Waiting for the teacher to start the examination', 'NOT_STARTED');
    if (as.endAt && new Date(as.endAt) < new Date()) throw new HttpError(409, 'The examination window has closed', 'EXAM_ENDED');
    if (a.status === 'WAITING') {
      a.status = 'READY';
      await a.save();
    }
    a = await startAttempt(a._id);
    ok(res, { status: a.status, deadlineAt: a.deadlineAt });
  }),
);

/* ---------------- Autosave ---------------- */
const answerValue = z.union([
  z.string().max(20000),
  z.array(z.string().max(1000)).max(30),
  z.object({ language: z.string().max(20), source: z.string().max(100000) }),
  z.null(),
]);

examRouter.post(
  '/attempts/:id/answers',
  perUser(240),
  ah(async (req, res) => {
    const a = await myAttempt(req);
    const b = z.object({ qIndex: z.number().int().min(0), value: answerValue.optional(), markedForReview: z.boolean().optional() }).parse(req.body);
    if (a.status === 'SECURITY_LOCKED') throw new HttpError(423, 'Examination is locked until you return to full-screen mode', 'SECURITY_LOCKED');
    if (a.status === 'TEACHER_LOCKED') throw new HttpError(423, 'Your examination has been locked by the teacher', 'TEACHER_LOCKED');
    if (a.status !== 'IN_PROGRESS') throw new HttpError(409, 'Examination is not in progress', 'NOT_IN_PROGRESS');
    const as: any = await Assessment.findById(a.assessmentId).select('questions.type questions.coding.languages status allowedLanguages').lean();
    if (as.status === 'PAUSED') throw new HttpError(423, 'Examination is paused', 'PAUSED');
    if (a.deadlineAt && Date.now() > new Date(a.deadlineAt).getTime() + 2000) throw new HttpError(409, 'Time is over', 'TIME_UP');
    const q = as.questions[b.qIndex];
    if (!q) throw bad('Invalid question');
    if (b.value !== undefined && b.value !== null) {
      const isCode = CODE_TYPES.includes(q.type) || q.type === 'SQL';
      if (isCode && typeof b.value !== 'object') throw bad('Code answer expected');
      if (q.type === 'MULTI_BLANK' && !Array.isArray(b.value)) throw bad('Blanks expected');
      if (!isCode && q.type !== 'MULTI_BLANK' && typeof b.value !== 'string') throw bad('Text answer expected');
    }
    const now = new Date();
    const set: any = { savedAt: now };
    if (b.value !== undefined) set.value = b.value;
    if (b.markedForReview !== undefined) set.markedForReview = b.markedForReview;
    if (b.value && typeof b.value === 'object' && !Array.isArray(b.value)) set.language = (b.value as any).language;
    const prev: any = await Answer.findOneAndUpdate(
      { attemptId: a._id, qIndex: b.qIndex },
      { $set: set, $inc: { saveCount: 1 }, $setOnInsert: { assessmentId: a.assessmentId, studentId: a.studentId } },
      { upsert: true, new: false },
    ).lean();
    // Code playback: keep meaningful revisions (not keystrokes)
    if (b.value && typeof b.value === 'object' && !Array.isArray(b.value)) {
      const last: any = await CodeRevision.findOne({ attemptId: a._id, qIndex: b.qIndex }).sort({ createdAt: -1 }).lean();
      const src = (b.value as any).source as string;
      if (!last || (last.source !== src && (now.getTime() - new Date(last.createdAt).getTime() > 10000 || Math.abs(last.source.length - src.length) > 40))) {
        await CodeRevision.create({ attemptId: a._id, qIndex: b.qIndex, language: (b.value as any).language, source: src });
      }
    }
    a.lastActivityAt = now;
    await a.save();
    if (!prev?.value && b.value) await pushRow(a._id, a.assessmentId);
    emitStaff(a.assessmentId, 'answer_saved', { attemptId: String(a._id), qIndex: b.qIndex, at: now });
    ok(res, { savedAt: now });
  }),
);

examRouter.post(
  '/attempts/:id/navigate',
  perUser(240),
  ah(async (req, res) => {
    const a = await myAttempt(req);
    const { qIndex } = z.object({ qIndex: z.number().int().min(0) }).parse(req.body);
    if (a.status !== 'IN_PROGRESS') throw new HttpError(423, 'Navigation is disabled right now', 'LOCKED');
    if (qIndex === a.currentQuestion) return ok(res, {});
    const nav: any = await Assessment.findById(a.assessmentId).select('oneWayNavigation questions._id').lean();
    if (qIndex >= (nav?.questions?.length ?? 0)) throw bad('No such question');
    if (nav?.oneWayNavigation) {
      const order: number[] = a.order?.length ? a.order : nav.questions.map((_: any, i: number) => i);
      if (order.indexOf(qIndex) < order.indexOf(a.currentQuestion)) throw new HttpError(409, 'This examination is one question at a time — you cannot go back.', 'ONE_WAY');
    }
    await accrueQuestionTime(a);
    a.currentQuestion = qIndex;
    a.lastActivityAt = new Date();
    await a.save();
    await Answer.updateOne({ attemptId: a._id, qIndex }, { $inc: { visits: 1 }, $setOnInsert: { assessmentId: a.assessmentId, studentId: a.studentId } }, { upsert: true });
    emitStaff(a.assessmentId, 'question_changed', { attemptId: String(a._id), currentQuestion: qIndex + 1 });
    ok(res, {});
  }),
);

/* ---------------- Full-screen rule ---------------- */
examRouter.post(
  '/attempts/:id/fullscreen',
  ah(async (req, res) => {
    const a = await myAttempt(req);
    const { state } = z.object({ state: z.enum(['entered', 'exited', 'restored']) }).parse(req.body);
    const as: any = await Assessment.findById(a.assessmentId).lean();
    if (FINAL_STATUSES.includes(a.status)) return ok(res, { status: a.status });
    if (state === 'entered') {
      await Attempt.updateOne({ _id: a._id }, { $set: { 'fullscreen.isFull': true } });
      if (a.fullscreen?.violationActive) return ok(res, await reportFullscreenRestored(a, as));
      return ok(res, { status: a.status });
    }
    if (state === 'exited') return ok(res, await reportFullscreenExit(a, as));
    return ok(res, await reportFullscreenRestored(a, as));
  }),
);

/* ---------------- Monitoring events (batched) ---------------- */
const CLIENT_EVENTS = ['TAB_SWITCH', 'FOCUS_LOSS', 'CLIPBOARD', 'INACTIVITY', 'ACTIVITY_RESUMED', 'PAGE_RELOAD', 'HEAD_MOVEMENT', 'GAZE', 'FACE_MISSING', 'MULTIPLE_FACES', 'CAMERA', 'AUDIO', 'SCREEN_SHARE_STOPPED', 'ACTIVITY', 'WATERMARK_TAMPER'] as const;
const eventSchema = z.object({
  type: z.enum(CLIENT_EVENTS),
  durationSec: z.number().min(0).max(36000).optional(),
  confidence: z.number().min(0).max(1).optional(),
  meta: z.record(z.string(), z.any()).optional(),
});

examRouter.post(
  '/attempts/:id/events',
  perUser(300),
  ah(async (req, res) => {
    const a = await myAttempt(req);
    if (!ACTIVE.includes(a.status)) return ok(res, { status: a.status, ignored: true });
    const { events } = z.object({ events: z.array(eventSchema).min(1).max(30) }).parse(req.body);
    const as: any = await Assessment.findById(a.assessmentId).select('security teacherId status').lean();
    const s = as.security ?? {};
    const me: any = await User.findById(a.studentId).select('name student').lean();
    const who = `${me?.name} (${me?.student?.rollNumber ?? '-'})`;
    const inc: Record<string, number> = {};
    const set: Record<string, any> = {};
    if (events.some((e) => e.type !== 'INACTIVITY')) set.lastActivityAt = new Date();
    let requestCamera = false;
    for (const e of events) {
      const d = e.durationSec ? Math.round(e.durationSec) : undefined;
      const flag = (key: string) => {
        inc['counters.flags'] = (inc['counters.flags'] ?? 0) + 1;
        if (key) inc[`counters.${key}`] = (inc[`counters.${key}`] ?? 0) + 1;
      };
      switch (e.type) {
        case 'ACTIVITY':
          break;
        case 'TAB_SWITCH':
          if (!s.tabSwitchDetection) break;
          flag('tabSwitches');
          set.lastAwayAt = new Date();
          await recordEvent(a, as, { type: 'TAB_SWITCH', message: `${who} switched tab / left the examination page${d ? ` for ${d} s` : ''}`, severity: 'MEDIUM', isFlag: true, durationSec: d, qIndex: a.currentQuestion, occurrence: (a.counters?.tabSwitches ?? 0) + (inc['counters.tabSwitches'] ?? 0) });
          emitStaff(a.assessmentId, 'tab_switched', { attemptId: String(a._id) });
          break;
        case 'FOCUS_LOSS':
          if (!s.focusMonitoring) break;
          inc['counters.focusLoss'] = (inc['counters.focusLoss'] ?? 0) + 1;
          set.lastAwayAt = new Date();
          await recordEvent(a, as, { type: 'FOCUS_LOSS', message: `${who}: examination window lost focus${d ? ` for ${d} s` : ''}`, severity: 'LOW', durationSec: d, qIndex: a.currentQuestion });
          break;
        case 'CLIPBOARD':
          if (!s.blockClipboard) break;
          flag('clipboard');
          await recordEvent(a, as, { type: 'CLIPBOARD', message: `${who} attempted to ${e.meta?.action ?? 'paste'}${e.meta?.target ? ` in ${e.meta.target}` : ''} (blocked)`, severity: 'MEDIUM', isFlag: true, qIndex: a.currentQuestion, meta: e.meta, autoAction: 'BLOCKED' });
          emitStaff(a.assessmentId, 'clipboard_attempt', { attemptId: String(a._id) });
          break;
        case 'INACTIVITY': {
          if (!s.inactivityDetection) break;
          const idle = Math.round(Number(e.meta?.idleSec ?? s.inactivityMarkSec ?? 60));
          const level = e.meta?.level ?? 'mark';
          if (level === 'mark' && !a.inactive) {
            set.inactive = true;
            set.inactiveSince = new Date(Date.now() - idle * 1000);
            emitStaff(a.assessmentId, 'inactivity_detected', { attemptId: String(a._id), idleSec: idle });
          } else if (level === 'notify') {
            await recordEvent(a, as, { type: 'INACTIVITY', message: `${who} has been inactive for ${idle} seconds`, severity: 'MEDIUM', durationSec: idle, qIndex: a.currentQuestion });
          } else if (level === 'flag') {
            flag('');
            await recordEvent(a, as, { type: 'INACTIVITY', message: `${who} inactive for ${idle} seconds — review flag`, severity: 'MEDIUM', isFlag: true, durationSec: idle, qIndex: a.currentQuestion });
          }
          break;
        }
        case 'ACTIVITY_RESUMED': {
          if (!a.inactive || !a.inactiveSince) break;
          const dur = Math.round((Date.now() - new Date(a.inactiveSince).getTime()) / 1000);
          inc['counters.inactivitySec'] = (inc['counters.inactivitySec'] ?? 0) + dur;
          inc['counters.inactivityIncidents'] = (inc['counters.inactivityIncidents'] ?? 0) + 1;
          if (dur > (a.counters?.longestInactivitySec ?? 0)) set['counters.longestInactivitySec'] = dur;
          set.inactive = false;
          set.inactiveSince = null;
          await Answer.updateOne({ attemptId: a._id, qIndex: a.currentQuestion }, { $inc: { inactiveSec: dur }, $setOnInsert: { assessmentId: a.assessmentId, studentId: a.studentId } }, { upsert: true });
          await recordEvent(a, as, { type: 'ACTIVITY_RESUMED', message: `${who} resumed activity after ${dur} seconds of inactivity`, severity: 'INFO', durationSec: dur, qIndex: a.currentQuestion });
          emitStaff(a.assessmentId, 'activity_resumed', { attemptId: String(a._id), durationSec: dur });
          a.inactive = false;
          break;
        }
        case 'WATERMARK_TAMPER':
          flag('watermarkTamper');
          await recordEvent(a, as, { type: 'WATERMARK_TAMPER', message: `${who}: exam watermark was removed or hidden in the browser (restored automatically)`, severity: 'HIGH', isFlag: true, qIndex: a.currentQuestion, meta: e.meta, autoAction: 'RESTORED' });
          break;
        case 'PAGE_RELOAD':
          await recordEvent(a, as, { type: 'PAGE_RELOAD', message: `${who} reloaded the examination page`, severity: 'LOW' });
          break;
        case 'HEAD_MOVEMENT':
        case 'GAZE': {
          if (e.type === 'HEAD_MOVEMENT' && !s.headMovementDetection) break;
          if (e.type === 'GAZE' && !s.gazeDetection) break;
          const dir = String(e.meta?.direction ?? 'away');
          const isFlag = !!e.meta?.flag;
          inc[`counters.${e.type === 'GAZE' ? 'lookingAway' : 'headMovement'}`] = (inc[`counters.${e.type === 'GAZE' ? 'lookingAway' : 'headMovement'}`] ?? 0) + 1;
          if (d) inc['counters.lookingAwaySec'] = (inc['counters.lookingAwaySec'] ?? 0) + d;
          if (isFlag) flag('');
          set[e.type === 'GAZE' ? 'camera.gaze' : 'camera.head'] = dir;
          await recordEvent(a, as, { type: e.type, message: `${who} ${e.type === 'GAZE' ? 'looked' : 'turned head'} toward the ${dir}${d ? ` for ${d} s` : ''}`, severity: isFlag ? 'MEDIUM' : 'LOW', isFlag, durationSec: d, confidence: e.confidence, qIndex: a.currentQuestion, meta: e.meta });
          emitStaff(a.assessmentId, e.type === 'GAZE' ? 'gaze_deviation_detected' : 'head_movement_detected', { attemptId: String(a._id), direction: dir });
          requestCamera ||= isFlag;
          break;
        }
        case 'FACE_MISSING':
          if (!s.faceMissingDetection) break;
          flag('faceMissing');
          set['camera.status'] = 'FACE_MISSING';
          await recordEvent(a, as, { type: 'FACE_MISSING', message: `${who}'s face is not visible${d ? ` (${d} s)` : ''}`, severity: 'HIGH', isFlag: true, durationSec: d, confidence: e.confidence });
          emitStaff(a.assessmentId, 'face_missing', { attemptId: String(a._id) });
          requestCamera = true;
          break;
        case 'MULTIPLE_FACES':
          if (!s.multipleFaceDetection) break;
          flag('multipleFaces');
          await recordEvent(a, as, { type: 'MULTIPLE_FACES', message: `${who}: ${e.meta?.count ?? 'multiple'} faces detected in camera frame`, severity: 'HIGH', isFlag: true, confidence: e.confidence, meta: e.meta });
          emitStaff(a.assessmentId, 'multiple_faces_detected', { attemptId: String(a._id) });
          requestCamera = true;
          break;
        case 'CAMERA':
          if (!s.webcamMonitoring) break;
          inc['counters.cameraAlerts'] = (inc['counters.cameraAlerts'] ?? 0) + 1;
          set['camera.status'] = String(e.meta?.status ?? 'ALERT');
          await recordEvent(a, as, { type: 'CAMERA', message: `${who}: camera ${String(e.meta?.status ?? 'alert').toLowerCase().replace(/_/g, ' ')}`, severity: ['DISABLED', 'BLOCKED', 'INTERRUPTED'].includes(e.meta?.status) ? 'HIGH' : 'LOW', isFlag: ['DISABLED', 'BLOCKED'].includes(e.meta?.status), meta: e.meta });
          emitStaff(a.assessmentId, 'camera_alert', { attemptId: String(a._id), status: e.meta?.status });
          break;
        case 'AUDIO':
          if (!s.backgroundNoiseDetection) break;
          inc['counters.audio'] = (inc['counters.audio'] ?? 0) + 1;
          await recordEvent(a, as, { type: 'AUDIO', message: `${who}: ${e.meta?.kind === 'sustained' ? 'sustained elevated' : 'sudden'} background noise${d ? ` (${d} s)` : ''}`, severity: 'LOW', isFlag: !!e.meta?.flag, durationSec: d, meta: e.meta });
          emitStaff(a.assessmentId, 'audio_alert', { attemptId: String(a._id) });
          break;
        case 'SCREEN_SHARE_STOPPED':
          if (!s.liveScreenShare) break;
          flag('');
          await recordEvent(a, as, { type: 'SCREEN_SHARE_STOPPED', message: `${who} stopped screen sharing`, severity: 'HIGH', isFlag: true });
          emitStaff(a.assessmentId, 'screen_share_stopped', { attemptId: String(a._id) });
          break;
      }
    }
    await Attempt.updateOne({ _id: a._id }, { ...(Object.keys(inc).length ? { $inc: inc } : {}), $set: set });
    if (requestCamera && s.liveWebcam === 'FLAGGED_ONLY') {
      emitAttempt(a._id, 'camera_request', { reason: 'flag' });
      emitStaff(a.assessmentId, 'camera_available', { attemptId: String(a._id) });
    }
    await pushRow(a._id, a.assessmentId);
    ok(res, { accepted: events.length });
  }),
);

/* ---------------- Code run (custom input / samples) ---------------- */
examRouter.post(
  '/attempts/:id/run',
  perUser(20),
  ah(async (req, res) => {
    const a = await myAttempt(req);
    if (a.status !== 'IN_PROGRESS') throw new HttpError(423, 'Examination is not active', 'LOCKED');
    const b = z.object({ qIndex: z.number().int().min(0), language: z.string().max(20), source: z.string().min(1).max(100000), customInput: z.string().max(100000).optional(), useSamples: z.boolean().optional() }).parse(req.body);
    const as: any = await Assessment.findById(a.assessmentId).lean();
    const q = as.questions[b.qIndex];
    if (!q) throw bad('Invalid question');
    try {
      if (q.type === 'SQL') {
        const r = await runSql({ setup: q.answer?.sqlSetup ?? '', query: b.source });
        await CodeRun.create({ attemptId: a._id, studentId: a.studentId, qIndex: b.qIndex, kind: 'RUN', language: 'sql', source: b.source, status: r.status, error: r.error });
        return ok(res, { sql: r });
      }
      if (!CODE_TYPES.includes(q.type)) throw bad('Not a coding question');
      const langs = q.coding?.languages?.length ? q.coding.languages : as.allowedLanguages;
      if (langs?.length && !langs.includes(b.language)) throw bad('Language not allowed for this question');
      const samples = (q.coding?.testCases ?? []).filter((t: any) => !t.hidden);
      const inputs = b.useSamples ? samples.map((t: any) => t.input ?? '') : [b.customInput ?? ''];
      const out = await runBatch({ language: b.language, source: b.source, inputs, timeLimitMs: q.coding?.timeLimitMs, memoryMb: q.coding?.memoryMb });
      const { normalizeOutput } = await import('../lib/compilerClient.js');
      const results = out.results.map((r, i) => ({
        status: r.status,
        stdout: r.stdout.slice(0, 10000),
        stderr: r.stderr.slice(0, 5000),
        timeMs: r.timeMs,
        input: inputs[i],
        expected: b.useSamples ? samples[i].expectedOutput : undefined,
        passed: b.useSamples ? r.status === 'OK' && normalizeOutput(r.stdout) === normalizeOutput(samples[i].expectedOutput ?? '') : undefined,
      }));
      await CodeRun.create({ attemptId: a._id, studentId: a.studentId, qIndex: b.qIndex, kind: 'RUN', language: b.language, source: b.source, stdin: b.customInput, status: out.compile?.status === 'COMPILE_ERROR' ? 'COMPILE_ERROR' : results[0]?.status, results, passed: results.filter((r) => r.passed).length, total: b.useSamples ? results.length : undefined });
      if (!a.isPreview) emitStaff(a.assessmentId, 'student_activity', { attemptId: String(a._id), type: 'CODE_RUN', message: `Code executed (Q${b.qIndex + 1})`, severity: 'INFO', at: new Date() });
      a.lastActivityAt = new Date();
      await a.save();
      ok(res, { compileError: out.compile?.status === 'COMPILE_ERROR' ? out.compile.compileOutput || out.compile.stderr : undefined, results });
    } catch (e: any) {
      if (e instanceof CompilerUnavailable) throw new HttpError(503, 'Code execution service is temporarily unavailable. Your code is saved — try again shortly.', 'COMPILER_UNAVAILABLE');
      throw e;
    }
  }),
);

/* ---------------- Submit ---------------- */
examRouter.post(
  '/attempts/:id/submit',
  ah(async (req, res) => {
    const a = await myAttempt(req);
    if (FINAL_STATUSES.includes(a.status)) return ok(res, { status: a.status, alreadySubmitted: true });
    if (a.status === 'SECURITY_LOCKED') throw new HttpError(423, 'Return to full-screen mode before submitting', 'SECURITY_LOCKED');
    if (!ACTIVE.includes(a.status)) throw bad('Examination has not started');
    const r = await submitAttempt(a._id, 'STUDENT', { by: req.user!.id });
    const fresh: any = await Attempt.findById(a._id).lean();
    ok(res, { status: fresh.status, resultPublished: fresh.resultPublished, score: fresh.resultPublished ? fresh.score : undefined, maxScore: fresh.resultPublished ? fresh.maxScore : undefined, submitted: !!r });
  }),
);

/* ---------------- Student dashboard & results ---------------- */
examRouter.get(
  '/my/dashboard',
  ah(async (req, res) => {
    const me = oid(req.user!.id);
    const classIds = await Enrollment.distinct('classroomId', { studentId: me });
    const [assessments, attempts] = await Promise.all([
      Assessment.find({ classroomId: { $in: classIds }, status: { $in: ['SCHEDULED', 'PUBLISHED', 'LIVE', 'PAUSED'] }, isTemplate: false }).select('title subject topic kind status startAt endAt durationMin totalMarks classroomId').populate('classroomId', 'name').sort({ startAt: 1 }).lean(),
      Attempt.find({ studentId: me, isPreview: false }).populate({ path: 'assessmentId', select: 'title subject topic kind totalMarks resultMode endedAt status' }).sort({ createdAt: -1 }).lean(),
    ]);
    const attemptedIds = new Set(attempts.map((a: any) => String(a.assessmentId?._id)));
    const published = attempts.filter((a: any) => a.resultPublished);
    const pct = (a: any) => (a.maxScore ? (a.score / a.maxScore) * 100 : 0);
    const bySubject: Record<string, number[]> = {};
    for (const a of published as any[]) (bySubject[a.assessmentId?.subject ?? 'Other'] ??= []).push(pct(a));
    const eng = await engagementMap(published);
    const trend = [...published].reverse().map((a: any) => ({ attemptId: a._id, title: a.assessmentId?.title, subject: a.assessmentId?.subject, at: a.submittedAt, percentage: Math.round(pct(a) * 10) / 10, academicGrade: academicGrade(pct(a)), engagementScore: eng.get(String(a._id))?.score, engagementGrade: eng.get(String(a._id))?.grade }));
    const avg = published.length ? published.reduce((t, a) => t + pct(a), 0) / published.length : null;
    const avgEng = trend.length ? trend.reduce((t, x) => t + (x.engagementScore ?? 0), 0) / trend.length : null;
    ok(res, {
      gradeTrend: trend,
      academicGrade: avg == null ? null : academicGrade(avg),
      engagementGrade: avgEng == null ? null : engagementGrade(avgEng),
      engagementScore: avgEng == null ? null : Math.round(avgEng),
      upcoming: assessments.filter((a) => !attemptedIds.has(String(a._id)) && a.status === 'SCHEDULED'),
      available: assessments.filter((a) => !attemptedIds.has(String(a._id)) && a.status !== 'SCHEDULED').map((a) => ({ ...a, needsCode: true })),
      active: attempts.filter((a: any) => !FINAL_STATUSES.includes(a.status)).map((a: any) => ({ id: a._id, status: a.status, assessment: a.assessmentId })),
      completed: attempts.filter((a: any) => ['SUBMITTED', 'AUTO_SUBMITTED'].includes(a.status)).map((a: any) => ({ id: a._id, status: a.status, submittedAt: a.submittedAt, submitReason: a.submitReason, assessment: a.assessmentId, resultPublished: a.resultPublished, score: a.resultPublished ? a.score : undefined, maxScore: a.resultPublished ? a.maxScore : undefined, feedback: a.resultPublished ? a.teacherFeedback : undefined, academicGrade: a.resultPublished && a.maxScore ? academicGrade(pct(a)) : undefined, engagementGrade: a.resultPublished ? eng.get(String(a._id))?.grade : undefined })),
      averagePct: published.length ? Math.round((published.reduce((t, a) => t + pct(a), 0) / published.length) * 10) / 10 : null,
      subjectPerformance: Object.entries(bySubject).map(([subject, v]) => ({ subject, averagePct: Math.round((v.reduce((x, y) => x + y, 0) / v.length) * 10) / 10, tests: v.length })),
    });
  }),
);

examRouter.get(
  '/my/results/:id',
  ah(async (req, res) => {
    const a: any = await loadOwnAttempt(req, req.params.id, true);
    if (!a.resultPublished) throw new HttpError(403, 'Result not published yet', 'NOT_PUBLISHED');
    const as: any = await Assessment.findById(a.assessmentId).lean();
    const answers = await Answer.find({ attemptId: a._id }).lean();
    const byIdx = new Map(answers.map((x: any) => [x.qIndex, x]));
    // Answer keys and explanations stay hidden while classmates are still writing the same examination.
    const keysHidden = ['LIVE', 'PAUSED'].includes(as.status) && !!(await Attempt.exists({ assessmentId: as._id, _id: { $ne: a._id }, isPreview: false, status: { $in: ACTIVE } }));
    const eng = (await engagementMap([a])).get(String(a._id));
    ok(res, {
      assessment: { id: as._id, title: as.title, subject: as.subject, totalMarks: as.totalMarks, passMarks: as.passMarks },
      keysHidden,
      academicGrade: a.maxScore ? academicGrade((100 * (a.score ?? 0)) / a.maxScore) : null,
      engagement: eng ? { score: eng.score, grade: eng.grade, parts: eng.parts } : null,
      evaluationPending: a.evalStatus === 'NEEDS_MANUAL',
      score: a.score,
      maxScore: a.maxScore,
      passed: as.passMarks != null ? a.score >= as.passMarks : undefined,
      submittedAt: a.submittedAt,
      submitReason: a.submitReason,
      feedback: a.teacherFeedback,
      questions: as.questions.map((q: any, i: number) => {
        const ans: any = byIdx.get(i);
        const values = a.variants?.[i]?.values ?? {};
        const expected = q.dynamic?.enabled ? a.variantAnswers?.[i] : undefined;
        return {
          index: i,
          type: q.type,
          title: renderTemplate(q.title, values),
          body: renderTemplate(q.body ?? '', values),
          imageUrl: q.imageUrl,
          marks: q.marks,
          yourAnswer: ans?.value ?? null,
          marksAwarded: ans?.marksAwarded ?? 0,
          isCorrect: ans?.isCorrect,
          correctAnswer: keysHidden || CODE_TYPES.includes(q.type) ? undefined : expected ?? (q.type === 'MULTI_BLANK' ? (q.answer?.blanks ?? []).map((b: any) => b.accepted?.[0]) : q.type === 'SHORT_ANSWER' ? q.answer?.modelAnswer : q.answer?.value),
          explanation: keysHidden ? undefined : q.answer?.explanation,
          testSummary: ans?.evalDetail?.total ? { passed: ans.evalDetail.passed, total: ans.evalDetail.total } : undefined,
          feedback: ans?.feedback,
          timeSpentSec: ans?.timeSpentSec,
        };
      }),
    });
  }),
);

/** Phase 2: publisher token for the separate camera/video server. */
examRouter.post(
  '/attempts/:id/media-token',
  ah(async (req, res) => {
    const a = await myAttempt(req);
    if (!ACTIVE.includes(a.status)) throw bad('Examination is not active');
    const as: any = await Assessment.findById(a.assessmentId).select('security').lean();
    if (as.security?.liveWebcam === 'OFF' && !as.security?.liveScreenShare) throw bad('Live view is not enabled');
    const { signMediaToken } = await import('./live.js');
    const { config } = await import('../config.js');
    ok(res, { mediaUrl: config.mediaUrl, token: signMediaToken({ role: 'publisher', room: String(a.assessmentId), attemptId: String(a._id), userId: req.user!.id }, 4 * 3600) });
  }),
);

examRouter.get(
  '/my/classrooms',
  ah(async (req, res) => {
    const ids = await Enrollment.distinct('classroomId', { studentId: oid(req.user!.id) });
    ok(res, await Classroom.find({ _id: { $in: ids } }).select('name subject semester section').populate('teacherId', 'name').lean());
  }),
);

export { notFound };

/** Student's own consolidated report (published results only), as PDF / Excel / CSV / JSON. */
examRouter.get(
  '/my/report',
  ah(async (req, res) => {
    const q = z.object({ period: z.enum(['monthly', 'semester', 'custom', 'weekly']).default('monthly'), from: z.string().optional(), to: z.string().optional(), format: z.enum(['json', 'pdf', 'xlsx', 'csv']).default('json') }).parse(req.query);
    const { consolidatedStudentReport } = await import('../lib/reportsExtra.js');
    const { renderPdf, renderXlsx, renderCsv } = await import('../lib/reportRender.js');
    const doc = await consolidatedStudentReport(req.user!.id, q.period, q.from, q.to, { publishedOnly: true });
    const base = `My-Performance-Report-${new Date().toISOString().slice(0, 10)}`;
    if (q.format === 'pdf') { res.setHeader('Content-Type', 'application/pdf'); res.setHeader('Content-Disposition', `attachment; filename="${base}.pdf"`); return res.send(await renderPdf(doc, req.user!.name)); }
    if (q.format === 'xlsx') { res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); res.setHeader('Content-Disposition', `attachment; filename="${base}.xlsx"`); return res.send(await renderXlsx(doc, req.user!.name)); }
    if (q.format === 'csv') { res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', `attachment; filename="${base}.csv"`); return res.send(renderCsv(doc)); }
    ok(res, doc);
  }),
);

/** Achievements with clearly defined criteria, computed from published results only. */
examRouter.get(
  '/my/achievements',
  ah(async (req, res) => {
    const { combinedLeaderboard, periodRange, assessmentLeaderboard } = await import('../lib/grades.js');
    const me = req.user!.id;
    const classroomIds = (await Enrollment.distinct('classroomId', { studentId: oid(me) })).map(String);
    const base = { institutionId: req.user!.institutionId, classroomIds, viewerId: me };
    const rankIn = async (period: string, coding = false) => {
      if (!classroomIds.length) return null;
      const { from, to } = periodRange(period);
      const lb = await combinedLeaderboard({ ...base, from, to, coding });
      return lb.ranking.find((r: any) => r.studentId === me) ?? null;
    };
    const [day, week, month, codingMonth] = await Promise.all([rankIn('daily'), rankIn('weekly'), rankIn('monthly'), rankIn('monthly', true)]);
    const published: any[] = await Attempt.find({ studentId: oid(me), isPreview: false, resultPublished: true, maxScore: { $gt: 0 } }).select('assessmentId score maxScore submittedAt').sort({ submittedAt: 1 }).lean();
    const pct = (a: any) => (100 * (a.score ?? 0)) / a.maxScore;
    const now = new Date();
    const thisM = published.filter((a) => new Date(a.submittedAt) >= new Date(now.getFullYear(), now.getMonth(), 1));
    const lastM = published.filter((a) => new Date(a.submittedAt) >= new Date(now.getFullYear(), now.getMonth() - 1, 1) && new Date(a.submittedAt) < new Date(now.getFullYear(), now.getMonth(), 1));
    const avg = (xs: any[]) => (xs.length ? xs.reduce((t, a) => t + pct(a), 0) / xs.length : null);
    const recent = published.slice(-3);
    let podiums = 0;
    for (const a of published.slice(-30)) {
      const lb = await assessmentLeaderboard(a.assessmentId, { publishedOnly: true });
      const r = lb?.ranking.find((x: any) => x.studentId === me);
      if (r && r.rank <= 3 && lb?.settings.enabled) podiums++;
    }
    const items = [
      { key: 'daily', title: 'Daily Top Performer', earned: day?.rank === 1, detail: day ? `Rank ${day.rank} today` : 'No published test today', criteria: 'Rank 1 by average percentage among your classes today.' },
      { key: 'weekly', title: 'Weekly Top Performer', earned: week?.rank === 1, detail: week ? `Rank ${week.rank} this week` : 'No published test this week', criteria: 'Rank 1 by average percentage among your classes this week.' },
      { key: 'monthly', title: 'Monthly Top Performer', earned: month?.rank === 1, detail: month ? `Rank ${month.rank} this month` : 'No published test this month', criteria: 'Rank 1 by average percentage among your classes this month.' },
      { key: 'consistent', title: 'Consistent Performer', earned: recent.length === 3 && recent.every((a) => pct(a) >= 75), detail: `${recent.filter((a) => pct(a) >= 75).length}/3 recent tests at 75%+`, criteria: 'Your last 3 published tests are all 75% or higher.' },
      { key: 'improved', title: 'Most Improved Student', earned: avg(thisM) != null && avg(lastM) != null && avg(thisM)! - avg(lastM)! >= 10, detail: avg(thisM) != null && avg(lastM) != null ? `${Math.round(avg(thisM)! - avg(lastM)!)} points vs last month` : 'Needs tests in both months', criteria: 'This month’s average is at least 10 percentage points above last month’s.' },
      { key: 'coding', title: 'Coding Excellence', earned: !!codingMonth && codingMonth.rank <= 3, detail: codingMonth ? `Coding rank ${codingMonth.rank} this month` : 'No published coding test this month', criteria: 'Top 3 on the monthly coding leaderboard of your classes.' },
    ];
    ok(res, { items, podiumFinishes: podiums, ranks: { daily: day?.rank ?? null, weekly: week?.rank ?? null, monthly: month?.rank ?? null } });
  }),
);
