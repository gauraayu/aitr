import { Router } from 'express';
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { z } from 'zod';
import { Assessment, Question, Attempt, ClassSession } from '../models/index.js';
import { ASSESSMENT_KINDS, RESULT_MODES } from '../models/exam.js';
import { LANGUAGES } from '../models/question.js';
import { ah, ok, bad, oid, notFound } from '../lib/http.js';
import { requireRole, audit, STAFF, isAdmin } from '../lib/auth.js';
import { loadClassroom, loadAssessmentForStaff } from '../lib/access.js';
import { questionErrors, questionInput } from '../lib/questionValidation.js';
import { startAttempt } from '../lib/examService.js';
import { config } from '../config.js';

export const assessmentRouter = Router();
assessmentRouter.use(requireRole(...STAFF));

const securitySchema = z
  .object({
    preset: z.enum(['STANDARD', 'STRICT', 'CUSTOM']).optional(),
    fullscreenRequired: z.boolean().optional(),
    fullscreenExitDetection: z.boolean().optional(),
    fullscreenGraceSeconds: z.coerce.number().int().min(3).max(120).optional(),
    autoSubmitOnFullscreenViolation: z.boolean().optional(),
    blockClipboard: z.boolean().optional(),
    tabSwitchDetection: z.boolean().optional(),
    focusMonitoring: z.boolean().optional(),
    inactivityDetection: z.boolean().optional(),
    inactivityMarkSec: z.coerce.number().int().min(15).max(3600).optional(),
    inactivityNotifySec: z.coerce.number().int().min(15).max(3600).optional(),
    inactivityFlagSec: z.coerce.number().int().min(15).max(3600).optional(),
    webcamMonitoring: z.boolean().optional(),
    headMovementDetection: z.boolean().optional(),
    gazeDetection: z.boolean().optional(),
    faceMissingDetection: z.boolean().optional(),
    multipleFaceDetection: z.boolean().optional(),
    backgroundNoiseDetection: z.boolean().optional(),
    liveWebcam: z.enum(['OFF', 'FLAGGED_ONLY', 'ALWAYS']).optional(),
    liveScreenShare: z.boolean().optional(),
    incidentSnapshots: z.boolean().optional(),
    requireSEB: z.boolean().optional(),
    sebConfigKeys: z.array(z.string().regex(/^[a-f0-9]{64}$/i)).max(10).optional(),
    sebBrowserExamKeys: z.array(z.string().regex(/^[a-f0-9]{64}$/i)).max(10).optional(),
  })
  .partial();

export const PRESETS = {
  STANDARD: { fullscreenRequired: false, fullscreenExitDetection: false, autoSubmitOnFullscreenViolation: false, blockClipboard: true, tabSwitchDetection: true, focusMonitoring: true, inactivityDetection: true, webcamMonitoring: false, headMovementDetection: false, gazeDetection: false, faceMissingDetection: false, multipleFaceDetection: false },
  STRICT: { fullscreenRequired: true, fullscreenExitDetection: true, fullscreenGraceSeconds: 10, autoSubmitOnFullscreenViolation: true, blockClipboard: true, tabSwitchDetection: true, focusMonitoring: true, inactivityDetection: true, webcamMonitoring: true, headMovementDetection: true, gazeDetection: true, faceMissingDetection: true, multipleFaceDetection: true },
};

/** Camera / microphone / SEB settings are switched off for regular (Assessment-mode) tests. */
export const CAMERA_OFF = { webcamMonitoring: false, headMovementDetection: false, gazeDetection: false, faceMissingDetection: false, multipleFaceDetection: false, backgroundNoiseDetection: false, incidentSnapshots: false, liveWebcam: 'OFF', liveScreenShare: false, requireSEB: false };
const EXAM_KINDS: string[] = ['MID_SEM', 'END_SEM', 'INTERNAL', 'SEMESTER', 'PRACTICAL_EXAM', 'ONLINE_EXAM', 'PLACEMENT', 'CONTEST', 'ENTRANCE'];

/** Settings dependencies — returns human-readable problems. */
export function securityErrors(s: any): string[] {
  const e: string[] = [];
  if (s.autoSubmitOnFullscreenViolation && !s.fullscreenRequired) e.push('Auto-submit after full-screen violation requires Mandatory Full-Screen Mode');
  if (s.fullscreenExitDetection && !s.fullscreenRequired) e.push('Full-screen exit detection requires Mandatory Full-Screen Mode');
  const cam = ['headMovementDetection', 'gazeDetection', 'faceMissingDetection', 'multipleFaceDetection', 'incidentSnapshots'].filter((k) => s[k]);
  if (cam.length && !s.webcamMonitoring) e.push(`Webcam monitoring must be ON for: ${cam.join(', ')}`);
  if (s.liveWebcam && s.liveWebcam !== 'OFF' && !s.webcamMonitoring) e.push('Live webcam view requires webcam monitoring');
  if (s.inactivityMarkSec && s.inactivityNotifySec && s.inactivityNotifySec < s.inactivityMarkSec) e.push('Inactivity notify threshold must be ≥ mark-inactive threshold');
  if (s.inactivityNotifySec && s.inactivityFlagSec && s.inactivityFlagSec < s.inactivityNotifySec) e.push('Inactivity flag threshold must be ≥ notify threshold');
  return e;
}

const assessmentSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().max(5000).optional(),
  classroomId: z.string(),
  classSessionId: z.string().optional().nullable(),
  subject: z.string().max(120).optional(),
  topic: z.string().max(200).optional(),
  kind: z.enum(ASSESSMENT_KINDS).default('QUICK'),
  mode: z.enum(['ASSESSMENT', 'EXAMINATION']).optional(),
  expectedStudents: z.coerce.number().int().min(1).max(5000).optional().nullable(),
  oneWayNavigation: z.boolean().optional(),
  leaderboard: z.object({ enabled: z.boolean().optional(), anonymise: z.boolean().optional(), tieBreakByTime: z.boolean().optional() }).optional(),
  durationMin: z.coerce.number().int().min(1).max(600),
  startAt: z.coerce.date().optional().nullable(),
  endAt: z.coerce.date().optional().nullable(),
  passMarks: z.coerce.number().min(0).optional().nullable(),
  attemptLimit: z.coerce.number().int().min(1).max(10).default(1),
  randomizeQuestions: z.boolean().default(false),
  allowedLanguages: z.array(z.enum(LANGUAGES)).optional(),
  resultMode: z.enum(RESULT_MODES).default('AFTER_REVIEW'),
  instructions: z.string().max(5000).optional(),
  requireAdmission: z.boolean().default(false),
  security: securitySchema.default({}),
  items: z.array(z.object({ questionId: z.string(), marks: z.coerce.number().min(0).max(1000).optional() })).max(200).default([]),
  isTemplate: z.boolean().optional(),
});

async function resolveItems(req: any, items: { questionId: string; marks?: number }[]) {
  const ids = items.map((i) => oid(i.questionId, 'question id'));
  const qs = await Question.find({ _id: { $in: ids }, institutionId: req.user.institutionId, $or: [{ ownerId: req.user.id }, { sharedWith: req.user.id }] }).lean();
  const byId = new Map(qs.map((q: any) => [String(q._id), q]));
  return items.map((it) => {
    const q: any = byId.get(it.questionId);
    if (!q) throw bad(`Question ${it.questionId} not found or not accessible`);
    const { _id, ownerId, institutionId, sharedWith, bank, source, savedToBank, archived, version, timesUsed, createdAt, updatedAt, __v, ...content } = q;
    return { ...content, questionId: _id, questionVersion: version, marks: it.marks ?? q.marks };
  });
}

assessmentRouter.get(
  '/',
  ah(async (req, res) => {
    const f: any = { institutionId: req.user!.institutionId, isTemplate: req.query.templates === 'true' };
    if (!isAdmin(req.user) || req.query.mine === 'true') f.teacherId = req.user!.id;
    if (req.query.status) f.status = { $in: String(req.query.status).split(',') };
    if (req.query.classroomId) f.classroomId = oid(req.query.classroomId);
    const items = await Assessment.find(f).sort({ updatedAt: -1 }).limit(500).select('-questions.answer -questions.coding -questions.dynamic').populate('classroomId', 'name subject').lean();
    const counts = await Attempt.aggregate([{ $match: { assessmentId: { $in: items.map((i) => i._id) }, isPreview: false } }, { $group: { _id: { a: '$assessmentId', s: '$status' }, n: { $sum: 1 } } }]);
    ok(
      res,
      items.map((a: any) => {
        const c = counts.filter((x) => String(x._id.a) === String(a._id));
        const n = (s: string[]) => c.filter((x) => s.includes(x._id.s)).reduce((t, x) => t + x.n, 0);
        return { ...a, questionCount: a.questions.length, questions: undefined, joined: n(['WAITING', 'READY', 'IN_PROGRESS', 'SECURITY_LOCKED', 'TEACHER_LOCKED', 'SUBMITTED', 'AUTO_SUBMITTED']), submitted: n(['SUBMITTED', 'AUTO_SUBMITTED']) };
      }),
    );
  }),
);

assessmentRouter.get('/:id', ah(async (req, res) => ok(res, await loadAssessmentForStaff(req, req.params.id, true))));

async function applyBody(req: any, a: any, b: z.infer<typeof assessmentSchema>) {
  const cls = await loadClassroom(req, b.classroomId);
  if (b.startAt && b.endAt && b.endAt <= b.startAt) throw bad('End time must be after start time');
  const preset = b.security.preset && b.security.preset !== 'CUSTOM' ? PRESETS[b.security.preset] : {};
  const sec: any = { ...(a.security?.toObject?.() ?? a.security ?? {}), ...preset, ...b.security };
  const mode = b.mode ?? (EXAM_KINDS.includes(b.kind) ? 'EXAMINATION' : 'ASSESSMENT');
  if (mode === 'ASSESSMENT') Object.assign(sec, CAMERA_OFF); // regular assessments never ask for camera, microphone or SEB
  const questions = await resolveItems(req, b.items);
  a.set({
    title: b.title,
    description: b.description,
    classroomId: cls._id,
    classSessionId: b.classSessionId || undefined,
    subject: b.subject ?? cls.subject,
    topic: b.topic,
    kind: b.kind,
    mode,
    expectedStudents: b.expectedStudents ?? undefined,
    oneWayNavigation: !!b.oneWayNavigation,
    leaderboard: { enabled: b.leaderboard?.enabled ?? a.leaderboard?.enabled ?? true, anonymise: b.leaderboard?.anonymise ?? a.leaderboard?.anonymise ?? false, tieBreakByTime: b.leaderboard?.tieBreakByTime ?? a.leaderboard?.tieBreakByTime ?? false },
    durationMin: b.durationMin,
    startAt: b.startAt ?? undefined,
    endAt: b.endAt ?? undefined,
    passMarks: b.passMarks ?? undefined,
    attemptLimit: b.attemptLimit,
    randomizeQuestions: b.randomizeQuestions,
    allowedLanguages: b.allowedLanguages,
    resultMode: b.resultMode,
    instructions: b.instructions,
    requireAdmission: b.requireAdmission,
    security: sec,
    questions,
    totalMarks: questions.reduce((t, q: any) => t + Number(q.marks ?? 0), 0),
    isTemplate: !!b.isTemplate,
  });
}

assessmentRouter.post(
  '/',
  ah(async (req, res) => {
    const b = assessmentSchema.parse(req.body);
    const a: any = new Assessment({ institutionId: req.user!.institutionId, teacherId: req.user!.id, status: 'DRAFT', durationMin: b.durationMin, classroomId: oid(b.classroomId), title: b.title });
    await applyBody(req, a, b);
    if (!a.classSessionId) {
      const open = await ClassSession.findOne({ teacherId: req.user!.id, classroomId: a.classroomId, endedAt: null }).select('_id').lean();
      if (open) a.classSessionId = open._id;
    }
    await a.save();
    await audit(req, 'ASSESSMENT_CREATED', { targetType: 'Assessment', targetId: a._id });
    ok(res, a, 201);
  }),
);

assessmentRouter.put(
  '/:id',
  ah(async (req, res) => {
    const a = await loadAssessmentForStaff(req, req.params.id);
    if (!['DRAFT', 'SCHEDULED', 'PUBLISHED'].includes(a.status) || a.startedAt) throw bad('Only unstarted assessments can be edited');
    const b = assessmentSchema.parse(req.body);
    await applyBody(req, a, b);
    if (a.status !== 'DRAFT') a.version += 1;
    await a.save();
    await audit(req, 'ASSESSMENT_UPDATED', { targetType: 'Assessment', targetId: a._id });
    ok(res, a);
  }),
);

/** Randomized assessment helper: pick questions from the bank by topic/difficulty/count. */
assessmentRouter.post(
  '/random-pick',
  ah(async (req, res) => {
    const b = z.object({ count: z.coerce.number().int().min(1).max(100), subject: z.string().optional(), topics: z.array(z.string()).optional(), difficulty: z.array(z.enum(['EASY', 'MEDIUM', 'HARD'])).optional(), types: z.array(z.string()).optional(), excludeIds: z.array(z.string()).optional() }).parse(req.body);
    const f: any = { institutionId: oid(req.user!.institutionId), archived: false, savedToBank: true, $or: [{ ownerId: oid(req.user!.id) }, { sharedWith: oid(req.user!.id) }] };
    if (b.subject) f.subject = b.subject;
    if (b.topics?.length) f.topic = { $in: b.topics };
    if (b.difficulty?.length) f.difficulty = { $in: b.difficulty };
    if (b.types?.length) f.type = { $in: b.types };
    if (b.excludeIds?.length) f._id = { $nin: b.excludeIds.map((x) => oid(x)) };
    const picked = await Question.aggregate([{ $match: f }, { $sample: { size: b.count } }, { $project: { title: 1, type: 1, marks: 1, difficulty: 1, topic: 1 } }]);
    ok(res, { picked, requested: b.count, available: await Question.countDocuments(f) });
  }),
);

async function uniqueCode() {
  for (let i = 0; i < 30; i++) {
    const digits = i < 20 ? 4 : 5;
    const code = `AITR${crypto.randomInt(10 ** (digits - 1), 10 ** digits)}`;
    if (!(await Assessment.exists({ 'code.value': code }))) return code;
  }
  throw new Error('Could not generate a unique code');
}

assessmentRouter.post(
  '/:id/publish',
  ah(async (req, res) => {
    const a = await loadAssessmentForStaff(req, req.params.id);
    if (a.status !== 'DRAFT') throw bad('Assessment is already published');
    const errs: string[] = [];
    if (!a.questions.length) errs.push('Add at least one question');
    a.questions.forEach((q: any, i: number) => {
      const p = questionInput.safeParse(JSON.parse(JSON.stringify(q)));
      const qe = p.success ? questionErrors(p.data) : p.error.issues.map((x) => x.message);
      qe.forEach((m) => errs.push(`Q${i + 1}: ${m}`));
    });
    errs.push(...securityErrors(a.security));
    if (a.passMarks && a.passMarks > a.totalMarks) errs.push('Passing marks cannot exceed total marks');
    if (a.endAt && a.endAt < new Date()) errs.push('End time is in the past');
    if (errs.length) throw bad(`Cannot publish: ${errs.join('; ')}`, errs);
    // refresh snapshot to the latest question versions at publish time
    const items = a.questions.map((q: any) => ({ questionId: String(q.questionId), marks: q.marks }));
    a.questions = await resolveItems(req, items);
    a.totalMarks = a.questions.reduce((t: number, q: any) => t + Number(q.marks ?? 0), 0);
    a.code = { value: await uniqueCode(), enabled: true, expiresAt: a.endAt ?? undefined, joiningClosed: false };
    a.status = a.startAt && a.startAt > new Date() ? 'SCHEDULED' : 'PUBLISHED';
    a.publishedAt = new Date();
    await a.save();
    await Question.updateMany({ _id: { $in: items.map((i: any) => oid(i.questionId)) } }, { $inc: { timesUsed: 1 } });
    await audit(req, 'ASSESSMENT_PUBLISHED', { targetType: 'Assessment', targetId: a._id, meta: { code: a.code.value } });
    ok(res, a);
  }),
);

assessmentRouter.post(
  '/:id/code',
  ah(async (req, res) => {
    const a = await loadAssessmentForStaff(req, req.params.id);
    if (a.status === 'DRAFT') throw bad('Publish the assessment first');
    const b = z.object({ action: z.enum(['regenerate', 'disable', 'enable', 'expiry']), expiresAt: z.coerce.date().optional().nullable() }).parse(req.body);
    if (b.action === 'regenerate') a.code.value = await uniqueCode();
    if (b.action === 'disable') a.code.enabled = false;
    if (b.action === 'enable') a.code.enabled = true;
    if (b.action === 'expiry') a.code.expiresAt = b.expiresAt ?? undefined;
    await a.save();
    await audit(req, `CODE_${b.action.toUpperCase()}`, { targetType: 'Assessment', targetId: a._id, meta: { code: a.code.value } });
    ok(res, a.code);
  }),
);

assessmentRouter.get(
  '/:id/qr',
  ah(async (req, res) => {
    const a = await loadAssessmentForStaff(req, req.params.id, true);
    if (!a.code?.value) throw bad('No joining code yet');
    const url = `${config.webOrigin[0]}/student/join?code=${a.code.value}`;
    ok(res, { code: a.code.value, url, dataUrl: await QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: '#191D40', light: '#FFFFFF' } }) });
  }),
);

assessmentRouter.post(
  '/:id/duplicate',
  ah(async (req, res) => {
    const a = await loadAssessmentForStaff(req, req.params.id, true);
    const { _id, code, status, startedAt, endedAt, pausedAt, publishedAt, createdAt, updatedAt, __v, version, ...rest } = a;
    const copy = await Assessment.create({ ...rest, title: req.body?.title || `${a.title} (copy)`, status: 'DRAFT', teacherId: req.user!.id, isTemplate: !!req.body?.asTemplate });
    await audit(req, 'ASSESSMENT_DUPLICATED', { targetType: 'Assessment', targetId: copy._id, meta: { from: _id } });
    ok(res, copy, 201);
  }),
);

assessmentRouter.delete(
  '/:id',
  ah(async (req, res) => {
    const a = await loadAssessmentForStaff(req, req.params.id);
    if (a.status !== 'DRAFT' && !a.isTemplate) {
      if (await Attempt.exists({ assessmentId: a._id, isPreview: false })) throw bad('Students have joined this assessment; cancel it instead of deleting');
    }
    await Attempt.deleteMany({ assessmentId: a._id, isPreview: true });
    await a.deleteOne();
    await audit(req, 'ASSESSMENT_DELETED', { targetType: 'Assessment', targetId: a._id });
    ok(res, { deleted: true });
  }),
);

assessmentRouter.post(
  '/:id/cancel',
  ah(async (req, res) => {
    const a = await loadAssessmentForStaff(req, req.params.id);
    if (['ENDED', 'CANCELLED', 'LIVE', 'PAUSED'].includes(a.status)) throw bad('Live or finished assessments cannot be cancelled; end them instead');
    a.status = 'CANCELLED';
    a.code.enabled = false;
    await a.save();
    await audit(req, 'ASSESSMENT_CANCELLED', { targetType: 'Assessment', targetId: a._id, reason: req.body?.reason });
    ok(res, a);
  }),
);

/** Teacher preview: a private attempt that never appears in reports. */
assessmentRouter.post(
  '/:id/preview',
  ah(async (req, res) => {
    const a = await loadAssessmentForStaff(req, req.params.id, true);
    if (!a.questions.length) throw bad('Add questions to preview');
    await Attempt.deleteMany({ assessmentId: a._id, studentId: oid(req.user!.id), isPreview: true });
    const at = await Attempt.create({ institutionId: a.institutionId, assessmentId: a._id, classroomId: a.classroomId, studentId: req.user!.id, isPreview: true, status: 'READY', attemptNo: 99, systemCheck: { passed: true, at: new Date() } });
    await startAttempt(at._id);
    ok(res, { attemptId: at._id }, 201);
  }),
);

/** Safe Exam Browser config file (.seb, plain XML plist). */
assessmentRouter.get(
  '/:id/seb-config',
  ah(async (req, res) => {
    const a = await loadAssessmentForStaff(req, req.params.id, true);
    if (!a.security?.requireSEB) throw bad('SEB is not required for this assessment');
    const start = `${config.webOrigin[0]}/exam/seb?code=${a.code?.value ?? ''}`;
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>startURL</key><string>${esc(start)}</string>
  <key>sendBrowserExamKey</key><true/>
  <key>browserWindowAllowReload</key><true/>
  <key>allowQuit</key><true/>
  <key>quitURL</key><string>${esc(config.webOrigin[0])}/student</string>
  <key>quitURLConfirm</key><true/>
  <key>enablePrivateClipboard</key><true/>
  <key>allowSpellCheck</key><false/>
  <key>allowAudioCapture</key><${a.security.backgroundNoiseDetection ? 'true' : 'false'}/>
  <key>allowVideoCapture</key><${a.security.webcamMonitoring ? 'true' : 'false'}/>
  <key>browserMediaAutoplay</key><true/>
  <key>URLFilterEnable</key><true/>
  <key>URLFilterRules</key>
  <array>
    <dict><key>action</key><integer>1</integer><key>active</key><true/><key>expression</key><string>${esc(new URL(config.webOrigin[0]).host)}</string><key>regex</key><false/></dict>
  </array>
  <key>examSessionClearCookiesOnStart</key><false/>
</dict>
</plist>`;
    res.setHeader('Content-Type', 'application/seb');
    res.setHeader('Content-Disposition', `attachment; filename="${a.code?.value ?? 'exam'}.seb"`);
    res.send(xml);
  }),
);

export { notFound };
