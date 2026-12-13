import mongoose from 'mongoose';
import crypto from 'node:crypto';
import { Assessment, Attempt, Answer, ProctorEvent, User, FINAL_STATUSES } from '../models/index.js';
import { CODE_TYPES } from '../models/question.js';
import { buildVariant, renderTemplate } from './variables.js';
import { evaluateAnswer } from './evaluate.js';
import { emitStaff, emitAttempt } from '../realtime/io.js';
import { notify } from './notify.js';
import { scheduleAt, registerJobHandler } from '../jobs/queue.js';

const SEVERITY_RANK: Record<string, number> = { INFO: 0, LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 };

/* ------------------------------------------------------------------ */
/* Student-safe question view                                          */
/* ------------------------------------------------------------------ */
export function publicQuestion(q: any, index: number, variant?: { values: Record<string, number> }) {
  const values = variant?.values ?? {};
  return {
    index,
    type: q.type,
    title: renderTemplate(q.title, values),
    body: renderTemplate(q.body ?? '', values),
    imageUrl: q.imageUrl,
    marks: q.marks,
    blanks: q.type === 'MULTI_BLANK' ? (q.answer?.blanks ?? []).length : undefined,
    coding: CODE_TYPES.includes(q.type) || q.type === 'SQL'
      ? {
          languages: q.type === 'SQL' ? ['sql'] : q.coding?.languages ?? [],
          starterCode: q.coding?.starterCode ? Object.fromEntries(q.coding.starterCode instanceof Map ? q.coding.starterCode : Object.entries(q.coding.starterCode)) : {},
          inputFormat: q.coding?.inputFormat,
          outputFormat: q.coding?.outputFormat,
          constraints: q.coding?.constraints,
          samples: (q.coding?.testCases ?? []).filter((t: any) => !t.hidden).map((t: any) => ({ input: t.input, output: t.expectedOutput })),
          timeLimitMs: q.coding?.timeLimitMs,
          sqlSchema: q.type === 'SQL' ? q.answer?.sqlSetup : undefined,
        }
      : undefined,
  };
}

/* ------------------------------------------------------------------ */
/* Live monitoring row                                                 */
/* ------------------------------------------------------------------ */
export function liveRow(a: any, student?: any, answeredCount = 0, totalQuestions = 0) {
  const now = Date.now();
  return {
    attemptId: String(a._id),
    studentId: String(a.studentId?._id ?? a.studentId),
    name: student?.name ?? a.studentId?.name,
    rollNumber: student?.student?.rollNumber ?? a.studentId?.student?.rollNumber,
    enrollmentNumber: student?.student?.enrollmentNumber ?? a.studentId?.student?.enrollmentNumber,
    joinedAt: a.createdAt,
    lastAwayAt: a.lastAwayAt,
    status: a.status,
    admitted: a.admitted,
    systemCheckPassed: !!a.systemCheck?.passed,
    connection: a.connection,
    currentQuestion: (a.currentQuestion ?? 0) + 1,
    attempted: answeredCount,
    totalQuestions,
    progress: totalQuestions ? Math.round((answeredCount / totalQuestions) * 100) : 0,
    lastActivityAt: a.lastActivityAt,
    inactive: a.inactive,
    inactiveSince: a.inactiveSince,
    currentInactivitySec: a.inactive && a.inactiveSince ? Math.round((now - new Date(a.inactiveSince).getTime()) / 1000) : 0,
    counters: a.counters,
    fullscreen: { isFull: a.fullscreen?.isFull, violationActive: a.fullscreen?.violationActive, deadlineAt: a.fullscreen?.deadlineAt },
    camera: a.camera,
    deadlineAt: a.deadlineAt,
    submittedAt: a.submittedAt,
    submitReason: a.submitReason,
    score: a.score,
  };
}

export async function liveRowFor(attemptId: unknown) {
  const a: any = await Attempt.findById(attemptId).populate('studentId', 'name student').lean();
  if (!a) return null;
  const [answered, as] = await Promise.all([
    Answer.countDocuments({ attemptId: a._id, value: { $nin: [null, ''] } }),
    Assessment.findById(a.assessmentId).select('questions._id').lean(),
  ]);
  return liveRow(a, a.studentId, answered, (as as any)?.questions?.length ?? 0);
}

export async function pushRow(attemptId: unknown, assessmentId: unknown) {
  const row = await liveRowFor(attemptId);
  if (row) emitStaff(assessmentId, 'row_update', row);
}

/* ------------------------------------------------------------------ */
/* Events                                                              */
/* ------------------------------------------------------------------ */
export async function recordEvent(
  attempt: any,
  assessment: any,
  e: { type: string; message: string; severity?: string; isFlag?: boolean; durationSec?: number; meta?: any; qIndex?: number; confidence?: number; autoAction?: string; occurrence?: number },
) {
  const ev = await ProctorEvent.create({
    institutionId: attempt.institutionId,
    assessmentId: attempt.assessmentId,
    attemptId: attempt._id,
    studentId: attempt.studentId?._id ?? attempt.studentId,
    classroomId: attempt.classroomId,
    teacherId: assessment.teacherId,
    type: e.type,
    message: e.message,
    severity: e.severity ?? 'INFO',
    isFlag: !!e.isFlag,
    durationSec: e.durationSec,
    meta: e.meta,
    qIndex: e.qIndex,
    confidence: e.confidence,
    occurrence: e.occurrence,
    autoAction: e.autoAction,
    reviewStatus: e.isFlag ? 'PENDING_REVIEW' : undefined,
  });
  if (attempt.isPreview) return ev;
  const payload = { id: String(ev._id), attemptId: String(attempt._id), type: e.type, message: e.message, severity: ev.severity, isFlag: ev.isFlag, at: ev.at, durationSec: e.durationSec };
  emitStaff(attempt.assessmentId, 'student_activity', payload);
  if (SEVERITY_RANK[ev.severity] >= SEVERITY_RANK.MEDIUM) {
    await notify(assessment.teacherId, {
      type: e.type,
      title: e.message,
      link: `/teacher/live/${attempt.assessmentId}?attempt=${attempt._id}`,
      dedupeKey: e.type === 'FULLSCREEN_EXIT' || e.type === 'AUTO_SUBMIT' ? undefined : `${attempt._id}:${e.type}:${Math.floor(Date.now() / 300000)}`,
    });
  }
  return ev;
}

/* ------------------------------------------------------------------ */
/* Starting                                                            */
/* ------------------------------------------------------------------ */
export function computeDeadline(assessment: any, startedAt: Date, extraMinutes = 0) {
  let d = startedAt.getTime() + (assessment.durationMin + extraMinutes) * 60000;
  if (assessment.endAt) d = Math.min(d, new Date(assessment.endAt).getTime() + extraMinutes * 60000);
  return new Date(d);
}

export async function startAttempt(attemptId: unknown) {
  const a: any = await Attempt.findById(attemptId).select('+variantAnswers');
  const as: any = await Assessment.findById(a.assessmentId).lean();
  if (!a || !as) throw new Error('Attempt not found');
  if (a.status !== 'READY' && a.status !== 'WAITING') return a;
  const n = as.questions.length;
  let order = [...Array(n).keys()];
  if (as.randomizeQuestions) {
    order = order
      .map((i) => ({ i, k: crypto.createHash('sha1').update(`${a._id}:${i}`).digest().readUInt32BE(0) }))
      .sort((x, y) => x.k - y.k)
      .map((x) => x.i);
  }
  const variants: Record<string, any> = {};
  const variantAnswers: Record<string, number> = {};
  as.questions.forEach((q: any, i: number) => {
    if (q.dynamic?.enabled) {
      const seed = q.dynamic.sameForAll ? `${as._id}:${q._id}` : `${a._id}:${q._id}`;
      const v = buildVariant(q, seed);
      variants[i] = { values: v.values };
      variantAnswers[i] = v.expected;
    }
  });
  const now = new Date();
  a.order = order;
  a.variants = variants;
  a.variantAnswers = variantAnswers;
  a.startedAt = now;
  a.deadlineAt = computeDeadline(as, now, a.extraMinutes);
  a.status = 'IN_PROGRESS';
  a.currentQuestion = order[0] ?? 0;
  a.currentQuestionSince = now;
  a.lastActivityAt = now;
  a.markModified('variants');
  a.markModified('variantAnswers');
  await a.save();
  await scheduleAt('time-up', `timeup:${a._id}:${a.deadlineAt.getTime()}`, a.deadlineAt, { attemptId: String(a._id) });
  await recordEvent(a, as, { type: 'STARTED', message: 'Examination started' });
  await pushRow(a._id, a.assessmentId);
  return a;
}

/* ------------------------------------------------------------------ */
/* Time per question (server-side)                                     */
/* ------------------------------------------------------------------ */
export async function accrueQuestionTime(a: any, now = new Date()) {
  if (!a.currentQuestionSince || FINAL_STATUSES.includes(a.status)) return;
  const sec = Math.max(0, Math.min(6 * 3600, Math.round((now.getTime() - new Date(a.currentQuestionSince).getTime()) / 1000)));
  if (sec > 0) {
    await Answer.updateOne(
      { attemptId: a._id, qIndex: a.currentQuestion },
      { $inc: { timeSpentSec: sec }, $setOnInsert: { assessmentId: a.assessmentId, studentId: a.studentId } },
      { upsert: true },
    );
  }
  a.currentQuestionSince = now;
}

/* ------------------------------------------------------------------ */
/* Submission (transactional, duplicate-safe)                          */
/* ------------------------------------------------------------------ */
export type SubmitReason = 'STUDENT' | 'TIME_UP' | 'FULLSCREEN_VIOLATION' | 'TEACHER_FORCE' | 'EXAM_ENDED';

export async function submitAttempt(attemptId: unknown, reason: SubmitReason, opts: { by?: unknown; note?: string } = {}) {
  const session = await mongoose.startSession();
  let submitted: any = null;
  try {
    await session.withTransaction(async () => {
      const now = new Date();
      const cur: any = await Attempt.findById(attemptId).session(session);
      if (!cur || FINAL_STATUSES.includes(cur.status)) return;
      if (cur.status === 'WAITING' || cur.status === 'READY') {
        if (reason !== 'EXAM_ENDED' && reason !== 'TEACHER_FORCE') return;
      }
      // flush time on current question
      if (cur.currentQuestionSince) {
        const sec = Math.max(0, Math.round((now.getTime() - new Date(cur.currentQuestionSince).getTime()) / 1000));
        if (sec > 0)
          await Answer.updateOne(
            { attemptId: cur._id, qIndex: cur.currentQuestion },
            { $inc: { timeSpentSec: Math.min(sec, 6 * 3600) }, $setOnInsert: { assessmentId: cur.assessmentId, studentId: cur.studentId } },
            { upsert: true, session },
          );
      }
      const auto = reason === 'FULLSCREEN_VIOLATION' || reason === 'TIME_UP' || reason === 'EXAM_ENDED';
      // Conditional update guarantees a single submission even under races.
      submitted = await Attempt.findOneAndUpdate(
        { _id: cur._id, status: { $nin: FINAL_STATUSES } },
        {
          $set: {
            status: auto ? 'AUTO_SUBMITTED' : 'SUBMITTED',
            submittedAt: now,
            submitReason: reason,
            submittedBy: opts.by,
            submitNote: opts.note,
            'fullscreen.violationActive': false,
            inactive: false,
            currentQuestionSince: null,
          },
        },
        { new: true, session },
      );
      if (submitted && reason === 'FULLSCREEN_VIOLATION' && cur.fullscreen?.eventId) {
        await ProctorEvent.updateOne(
          { _id: cur.fullscreen.eventId },
          { $set: { autoAction: 'AUTO_SUBMITTED', endedAt: now, durationSec: Math.round((now.getTime() - new Date(cur.fullscreen.violationStartedAt).getTime()) / 1000) } },
          { session },
        );
      }
    });
  } finally {
    await session.endSession();
  }
  if (!submitted) return null;

  const as: any = await Assessment.findById(submitted.assessmentId).lean();
  const student: any = await User.findById(submitted.studentId).select('name student').lean();
  const who = `${student?.name ?? 'Student'} (${student?.student?.rollNumber ?? '-'})`;
  const msg: Record<SubmitReason, string> = {
    STUDENT: `${who} submitted the examination`,
    TIME_UP: `${who}: examination auto-submitted — time expired`,
    FULLSCREEN_VIOLATION: `${who}: examination auto-submitted — did not return to full-screen in time`,
    TEACHER_FORCE: `${who}: examination submitted by teacher${opts.note ? ` — ${opts.note}` : ''}`,
    EXAM_ENDED: `${who}: examination auto-submitted — examination ended`,
  };
  const isAuto = submitted.status === 'AUTO_SUBMITTED';
  if (isAuto || reason === 'TEACHER_FORCE') {
    await Attempt.updateOne({ _id: submitted._id }, { $inc: { 'counters.flags': reason === 'FULLSCREEN_VIOLATION' ? 1 : 0 } });
  }
  await recordEvent(submitted, as, {
    type: isAuto ? 'AUTO_SUBMIT' : 'SUBMITTED',
    message: msg[reason],
    severity: reason === 'FULLSCREEN_VIOLATION' ? 'CRITICAL' : reason === 'TEACHER_FORCE' ? 'HIGH' : 'INFO',
    isFlag: reason === 'FULLSCREEN_VIOLATION',
    autoAction: isAuto ? 'AUTO_SUBMITTED' : undefined,
    meta: { reason, note: opts.note },
  });
  emitAttempt(submitted._id, 'examination_submitted', { status: submitted.status, reason });
  emitStaff(submitted.assessmentId, isAuto ? 'examination_auto_submitted' : 'examination_submitted', { attemptId: String(submitted._id), reason });
  await evaluateAttempt(submitted._id).catch((e) => console.error('evaluation failed', e));
  await pushRow(submitted._id, submitted.assessmentId);
  return submitted;
}

/* ------------------------------------------------------------------ */
/* Evaluation                                                          */
/* ------------------------------------------------------------------ */
export async function evaluateAttempt(attemptId: unknown, opts: { onlyQIndex?: number } = {}) {
  const a: any = await Attempt.findById(attemptId).select('+variantAnswers');
  if (!a) return;
  const as: any = await Assessment.findById(a.assessmentId).lean();
  const answers = await Answer.find({ attemptId: a._id });
  const byIdx = new Map(answers.map((x: any) => [x.qIndex, x]));
  let needsManual = false;
  for (let i = 0; i < as.questions.length; i++) {
    if (opts.onlyQIndex !== undefined && opts.onlyQIndex !== i) continue;
    const q = as.questions[i];
    let ans: any = byIdx.get(i);
    if (ans?.manualOverride?.at) continue; // keep teacher's manual marks
    const r = await evaluateAnswer(q, ans?.value, { dynamicExpected: a.variantAnswers?.[i], allowedLanguages: as.allowedLanguages });
    const update = { marksAwarded: r.marks, maxMarks: r.max, isCorrect: r.isCorrect, autoEvaluated: r.autoEvaluated, needsManual: r.needsManual, evalDetail: r.detail };
    ans = await Answer.findOneAndUpdate(
      { attemptId: a._id, qIndex: i },
      { $set: update, $setOnInsert: { assessmentId: a.assessmentId, studentId: a.studentId } },
      { upsert: true, new: true },
    );
    byIdx.set(i, ans);
  }
  let score = 0;
  let max = 0;
  for (let i = 0; i < as.questions.length; i++) {
    const ans: any = byIdx.get(i);
    max += Number(as.questions[i].marks ?? 0);
    score += Number(ans?.marksAwarded ?? 0);
    if (ans?.needsManual && !ans?.manualOverride?.at) needsManual = true;
  }
  a.score = Math.round(score * 100) / 100;
  a.maxScore = max;
  if (a.evalStatus !== 'REVIEWED') a.evalStatus = needsManual ? 'NEEDS_MANUAL' : 'AUTO_DONE';
  // Result publishing modes
  if (!a.isPreview && as.resultMode === 'INSTANT' && !needsManual && !a.resultPublished) {
    a.resultPublished = true;
    a.publishedAt = new Date();
    await notify(a.studentId, { type: 'RESULT', title: `Result published: ${as.title}`, link: `/student/results/${a._id}` });
  }
  await a.save();
  return a;
}

/* ------------------------------------------------------------------ */
/* Full-screen rule (server authoritative)                             */
/* ------------------------------------------------------------------ */
export async function reportFullscreenExit(a: any, as: any) {
  const sec = as.security ?? {};
  if (!sec.fullscreenRequired || !sec.fullscreenExitDetection) return { locked: false };
  if (a.status !== 'IN_PROGRESS') return { locked: a.status === 'SECURITY_LOCKED', deadlineAt: a.fullscreen?.deadlineAt };
  const now = new Date();
  const grace = Number(sec.fullscreenGraceSeconds ?? 10);
  const deadline = new Date(now.getTime() + grace * 1000);
  const student: any = await User.findById(a.studentId).select('name student').lean();
  const ev = await recordEvent(a, as, {
    type: 'FULLSCREEN_EXIT',
    message: `${student?.name} (${student?.student?.rollNumber ?? '-'}) exited full-screen mode`,
    severity: 'HIGH',
    isFlag: true,
    qIndex: a.currentQuestion,
    occurrence: (a.counters?.fullscreenExits ?? 0) + 1,
  });
  const upd = await Attempt.findOneAndUpdate(
    { _id: a._id, status: 'IN_PROGRESS' },
    {
      $set: {
        status: 'SECURITY_LOCKED',
        'fullscreen.isFull': false,
        'fullscreen.violationActive': true,
        'fullscreen.violationStartedAt': now,
        'fullscreen.deadlineAt': sec.autoSubmitOnFullscreenViolation ? deadline : null,
        'fullscreen.eventId': ev._id,
      },
      $inc: { 'counters.fullscreenExits': 1, 'counters.flags': 1 },
    },
    { new: true },
  );
  if (!upd) return { locked: false };
  if (sec.autoSubmitOnFullscreenViolation) {
    await scheduleAt('fullscreen-deadline', `fs:${a._id}:${ev._id}`, deadline, { attemptId: String(a._id), eventId: String(ev._id) });
    emitStaff(a.assessmentId, 'fullscreen_deadline_started', { attemptId: String(a._id), deadlineAt: deadline });
  }
  emitStaff(a.assessmentId, 'fullscreen_exited', { attemptId: String(a._id) });
  await pushRow(a._id, a.assessmentId);
  return { locked: true, deadlineAt: sec.autoSubmitOnFullscreenViolation ? deadline : null, graceSeconds: grace };
}

const NETWORK_GRACE_MS = 1500;

export async function reportFullscreenRestored(a: any, as: any) {
  if (!a.fullscreen?.violationActive) {
    await Attempt.updateOne({ _id: a._id }, { $set: { 'fullscreen.isFull': true } });
    return { restored: true, status: a.status };
  }
  const now = new Date();
  if (a.fullscreen.deadlineAt && now.getTime() > new Date(a.fullscreen.deadlineAt).getTime() + NETWORK_GRACE_MS) {
    // Too late — the deadline job submits (or has submitted) the exam.
    await processFullscreenDeadline({ attemptId: String(a._id), eventId: String(a.fullscreen.eventId) });
    return { restored: false, status: 'AUTO_SUBMITTED' };
  }
  const duration = Math.round((now.getTime() - new Date(a.fullscreen.violationStartedAt).getTime()) / 100) / 10;
  const upd = await Attempt.findOneAndUpdate(
    { _id: a._id, 'fullscreen.violationActive': true, 'fullscreen.eventId': a.fullscreen.eventId, status: 'SECURITY_LOCKED' },
    { $set: { status: 'IN_PROGRESS', 'fullscreen.isFull': true, 'fullscreen.violationActive': false, 'fullscreen.deadlineAt': null } },
    { new: true },
  );
  if (!upd) return { restored: false, status: (await Attempt.findById(a._id).lean())?.status };
  await ProctorEvent.updateOne({ _id: a.fullscreen.eventId }, { $set: { endedAt: now, durationSec: duration, autoAction: 'RESTORED_WITHIN_GRACE' } });
  const student: any = await User.findById(a.studentId).select('name student').lean();
  await recordEvent(a, as, { type: 'FULLSCREEN_RESTORED', message: `${student?.name} returned to full-screen mode after ${duration} seconds`, severity: 'LOW', durationSec: duration });
  emitStaff(a.assessmentId, 'fullscreen_restored', { attemptId: String(a._id), durationSec: duration });
  await pushRow(a._id, a.assessmentId);
  return { restored: true, status: 'IN_PROGRESS', durationSec: duration };
}

export async function processFullscreenDeadline(data: { attemptId: string; eventId: string }) {
  const a: any = await Attempt.findById(data.attemptId).lean();
  if (!a || !a.fullscreen?.violationActive || String(a.fullscreen.eventId) !== data.eventId || !a.fullscreen.deadlineAt) return;
  if (Date.now() < new Date(a.fullscreen.deadlineAt).getTime()) {
    // fired early (clock skew) — reschedule
    await scheduleAt('fullscreen-deadline', `fs:${a._id}:${data.eventId}:r${Date.now()}`, new Date(a.fullscreen.deadlineAt), data);
    return;
  }
  await submitAttempt(a._id, 'FULLSCREEN_VIOLATION');
}

export async function processTimeUp(data: { attemptId: string }) {
  const a: any = await Attempt.findById(data.attemptId).lean();
  if (!a || FINAL_STATUSES.includes(a.status) || !a.deadlineAt) return;
  const as: any = await Assessment.findById(a.assessmentId).select('status').lean();
  if (as?.status === 'PAUSED') return; // deadline will be extended on resume
  if (Date.now() + 500 < new Date(a.deadlineAt).getTime()) return; // deadline was extended
  await submitAttempt(a._id, 'TIME_UP');
}

registerJobHandler('fullscreen-deadline', processFullscreenDeadline);
registerJobHandler('time-up', processTimeUp);

/** Safety-net sweeper: catches any deadline whose job was lost (e.g. Redis restart). */
export function startSweeper(intervalMs = 3000) {
  const t = setInterval(async () => {
    try {
      const now = new Date();
      const fs = await Attempt.find({ 'fullscreen.violationActive': true, 'fullscreen.deadlineAt': { $lt: new Date(now.getTime() - 2000) }, status: 'SECURITY_LOCKED' }).select('_id fullscreen').lean();
      for (const a of fs as any[]) await processFullscreenDeadline({ attemptId: String(a._id), eventId: String(a.fullscreen.eventId) });
      const due = await Attempt.find({ status: { $in: ['IN_PROGRESS', 'SECURITY_LOCKED', 'TEACHER_LOCKED'] }, deadlineAt: { $lt: new Date(now.getTime() - 2000) } }).select('_id').lean();
      for (const a of due) await processTimeUp({ attemptId: String(a._id) });
    } catch (e) {
      console.error('[sweeper]', e);
    }
  }, intervalMs);
  t.unref();
  return t;
}
