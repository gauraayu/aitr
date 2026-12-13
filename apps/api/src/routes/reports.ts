import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { Classroom, Attempt, Assessment, ClassSession, ProctorEvent, Enrollment, User, Report, Answer } from '../models/index.js';
import { ah, ok, bad, oid } from '../lib/http.js';
import { requireRole, STAFF, isAdmin, ADMINS, audit } from '../lib/auth.js';
import { loadClassroom, loadAssessmentForStaff, teacherCanSeeStudent } from '../lib/access.js';
import { classroomReport, assessmentReport, studentReport, institutionReport, resolvePeriod, type ReportDoc } from '../lib/reportData.js';
import { renderPdf, renderXlsx, renderCsv } from '../lib/reportRender.js';
import { consolidatedStudentReport, leaderboardReport, gradeReport } from '../lib/reportsExtra.js';

export const reportsRouter = Router();
reportsRouter.use(requireRole(...STAFF));

const KINDS = ['CLASSROOM', 'ASSESSMENT', 'STUDENT', 'TEACHER', 'INSTITUTION', 'INCIDENTS', 'CONSOLIDATED_STUDENT', 'LEADERBOARD', 'GRADES'] as const;
const FOCUS = ['Inactivity', 'Head Movement', 'Camera Proctoring', 'Full-Screen Violation', 'Copy-Paste Violation', 'Automatic Submission', 'Flags and Warnings', 'Student Activity'] as const;
const reqSchema = z.object({
  kind: z.enum(KINDS),
  period: z.enum(['daily', 'weekly', 'monthly', 'semester', 'custom']).default('weekly'),
  from: z.string().optional(),
  to: z.string().optional(),
  classroomId: z.string().optional(),
  assessmentId: z.string().optional(),
  studentId: z.string().optional(),
  teacherId: z.string().optional(),
  focus: z.enum(FOCUS).optional(),
  subject: z.string().max(120).optional(),
  format: z.enum(['json', 'pdf', 'xlsx', 'csv']).default('json'),
  table: z.string().optional(),
});

async function build(req: any, b: z.infer<typeof reqSchema>): Promise<ReportDoc> {
  switch (b.kind) {
    case 'CLASSROOM':
    case 'INCIDENTS': {
      if (!b.classroomId) throw bad('Select a classroom');
      const c = await loadClassroom(req, b.classroomId);
      return classroomReport(String(c._id), b.period, b.from, b.to, b.kind === 'INCIDENTS' ? b.focus ?? 'Flags and Warnings' : b.focus);
    }
    case 'ASSESSMENT': {
      if (!b.assessmentId) throw bad('Select an assessment');
      const a = await loadAssessmentForStaff(req, b.assessmentId, true);
      return assessmentReport(String(a._id));
    }
    case 'STUDENT': {
      if (!b.studentId) throw bad('Select a student');
      await teacherCanSeeStudent(req, oid(b.studentId));
      const f: any = { institutionId: req.user.institutionId };
      if (!isAdmin(req.user)) f.teacherId = req.user.id;
      if (b.classroomId) f._id = oid(b.classroomId);
      const classes = (await Classroom.find(f).select('_id').lean()).map((c) => c._id as mongoose.Types.ObjectId);
      return studentReport(b.studentId, classes, b.period, b.from, b.to);
    }
    case 'TEACHER':
      if (!isAdmin(req.user) && b.teacherId && b.teacherId !== req.user.id) throw bad('Teachers can only generate their own teacher-wise report');
      return institutionReport(req.user.institutionId, b.period, b.from, b.to, isAdmin(req.user) ? b.teacherId : req.user.id);
    case 'INSTITUTION':
      if (!ADMINS.includes(req.user.role)) throw bad('Only administrators can generate the institutional report');
      return institutionReport(req.user.institutionId, b.period, b.from, b.to);
    case 'CONSOLIDATED_STUDENT': {
      // One student identity across teachers and subjects. Teachers see only their own assessments; admins/HODs see all.
      if (!b.studentId) throw bad('Select a student');
      await teacherCanSeeStudent(req, oid(b.studentId));
      return consolidatedStudentReport(b.studentId, b.period === 'weekly' && !b.from ? 'monthly' : b.period, b.from, b.to, { teacherId: isAdmin(req.user) ? b.teacherId : req.user.id, subject: b.subject, classroomId: b.classroomId });
    }
    case 'LEADERBOARD': {
      if (!b.assessmentId) throw bad('Select an assessment');
      const a = await loadAssessmentForStaff(req, b.assessmentId, true);
      return leaderboardReport(String(a._id));
    }
    case 'GRADES': {
      if (!b.classroomId) throw bad('Select an academic group');
      const c = await loadClassroom(req, b.classroomId);
      return gradeReport(String(c._id), b.period, b.from, b.to);
    }
  }
}

async function send(req: any, res: any, b: z.infer<typeof reqSchema>) {
  const doc = await build(req, b);
  const stamp = new Date().toISOString().slice(0, 10);
  const base = `${doc.title.replace(/[^A-Za-z0-9]+/g, '-')}-${stamp}`.replace(/-+/g, '-');
  if (b.format !== 'json') {
    await Report.create({ institutionId: req.user.institutionId, generatedBy: req.user.id, kind: b.kind, format: b.format, params: b });
    await audit(req, 'REPORT_GENERATED', { meta: { kind: b.kind, format: b.format } });
  }
  if (b.format === 'pdf') {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${base}.pdf"`);
    return res.send(await renderPdf(doc, req.user.name));
  }
  if (b.format === 'xlsx') {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${base}.xlsx"`);
    return res.send(await renderXlsx(doc, req.user.name));
  }
  if (b.format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${base}.csv"`);
    return res.send(renderCsv(doc, b.table));
  }
  ok(res, doc);
}

reportsRouter.get('/generate', ah(async (req, res) => send(req, res, reqSchema.parse(req.query))));
reportsRouter.post('/generate', ah(async (req, res) => send(req, res, reqSchema.parse(req.body))));

reportsRouter.get(
  '/history',
  ah(async (req, res) => {
    const f: any = { institutionId: req.user!.institutionId };
    if (!isAdmin(req.user)) f.generatedBy = req.user!.id;
    ok(res, await Report.find(f).sort({ createdAt: -1 }).limit(50).populate('generatedBy', 'name').lean());
  }),
);

/* ---------------- Dashboards & analytics ---------------- */
reportsRouter.get(
  '/teacher-dashboard',
  ah(async (req, res) => {
    const me = oid(req.user!.id);
    const weekStart = new Date(Date.now() - 7 * 86400000);
    const classes = await Classroom.find({ teacherId: me, archived: false }).select('_id name subject').lean();
    const cIds = classes.map((c) => c._id);
    const [students, classesWeek, assessWeek, upcoming, live, pendingEval, flagsPending, recentAssess, recentAlerts, perfAgg, weekly] = await Promise.all([
      Enrollment.distinct('studentId', { classroomId: { $in: cIds } }).then((x) => x.length),
      ClassSession.countDocuments({ teacherId: me, startedAt: { $gte: weekStart } }),
      Assessment.countDocuments({ teacherId: me, startedAt: { $gte: weekStart } }),
      Assessment.find({ teacherId: me, status: { $in: ['SCHEDULED', 'PUBLISHED'] }, isTemplate: false }).select('title startAt status code classroomId').populate('classroomId', 'name').sort({ startAt: 1 }).limit(8).lean(),
      Assessment.find({ teacherId: me, status: { $in: ['LIVE', 'PAUSED'] } }).select('title status code startedAt').lean(),
      Attempt.countDocuments({ classroomId: { $in: cIds }, isPreview: false, evalStatus: 'NEEDS_MANUAL' }),
      ProctorEvent.countDocuments({ teacherId: me, isFlag: true, reviewStatus: 'PENDING_REVIEW' }),
      Assessment.find({ teacherId: me, status: 'ENDED' }).select('title endedAt totalMarks classroomId').populate('classroomId', 'name').sort({ endedAt: -1 }).limit(6).lean(),
      ProctorEvent.find({ teacherId: me, isFlag: true }).sort({ at: -1 }).limit(8).populate('studentId', 'name student').populate('assessmentId', 'title').lean(),
      Attempt.aggregate([
        { $match: { classroomId: { $in: cIds }, isPreview: false, status: { $in: ['SUBMITTED', 'AUTO_SUBMITTED'] }, maxScore: { $gt: 0 } } },
        { $group: { _id: '$classroomId', avg: { $avg: { $multiply: [{ $divide: ['$score', '$maxScore'] }, 100] } }, n: { $sum: 1 } } },
      ]),
      ClassSession.aggregate([
        { $match: { teacherId: me, startedAt: { $gte: new Date(Date.now() - 56 * 86400000) } } },
        { $group: { _id: { $dateToString: { format: '%G-W%V', date: '$startedAt', timezone: 'Asia/Kolkata' } }, classes: { $sum: 1 }, withAssessment: { $sum: { $cond: [{ $gt: [{ $size: { $ifNull: ['$assessmentIds', []] } }, 0] }, 1, 0] } } } },
        { $sort: { _id: 1 } },
      ]),
    ]);
    const trend = await Attempt.aggregate([
      { $match: { classroomId: { $in: cIds }, isPreview: false, status: { $in: ['SUBMITTED', 'AUTO_SUBMITTED'] }, maxScore: { $gt: 0 } } },
      { $lookup: { from: 'assessments', localField: 'assessmentId', foreignField: '_id', as: 'as' } },
      { $unwind: '$as' },
      { $group: { _id: '$assessmentId', title: { $first: '$as.title' }, at: { $first: '$as.startedAt' }, avg: { $avg: { $multiply: [{ $divide: ['$score', '$maxScore'] }, 100] } }, n: { $sum: 1 } } },
      { $sort: { at: 1 } },
      { $limit: 12 },
    ]);
    // assessment pipeline (for the status strip) — additive, read-only
    const allMine = await Assessment.find({ teacherId: me, isTemplate: false }).select('_id status').lean();
    const endedIds = allMine.filter((a: any) => a.status === 'ENDED').map((a: any) => a._id);
    const [publishedIds, manualIds] = endedIds.length ? await Promise.all([
      Attempt.distinct('assessmentId', { assessmentId: { $in: endedIds }, resultPublished: true }),
      Attempt.distinct('assessmentId', { assessmentId: { $in: endedIds }, evalStatus: 'NEEDS_MANUAL' }),
    ]) : [[], []];
    const pub = new Set(publishedIds.map(String));
    const man = new Set(manualIds.map(String).filter((x) => !pub.has(x)));
    const pipeline = {
      notStarted: allMine.filter((a: any) => ['DRAFT', 'SCHEDULED', 'PUBLISHED'].includes(a.status)).length,
      inProgress: allMine.filter((a: any) => ['LIVE', 'PAUSED'].includes(a.status)).length,
      underReview: man.size,
      completed: endedIds.length - pub.size - man.size,
      evaluated: pub.size,
      total: allMine.filter((a: any) => a.status !== 'CANCELLED').length,
    };
    // live examinations with joined counts; recent classes with size and last assessment
    const liveDetail = await Promise.all(live.map(async (a: any) => {
      const full: any = await Assessment.findById(a._id).select('durationMin expectedStudents classroomId').populate('classroomId', 'name').lean();
      const joined = await Attempt.countDocuments({ assessmentId: a._id, isPreview: false });
      const expected = full?.expectedStudents || (full?.classroomId ? await Enrollment.countDocuments({ classroomId: full.classroomId._id }) : 0);
      const endsAt = a.startedAt && full?.durationMin ? new Date(new Date(a.startedAt).getTime() + full.durationMin * 60000) : null;
      return { ...a, classroomName: full?.classroomId?.name ?? null, durationMin: full?.durationMin, joined, expected, endsAt };
    }));
    const recentClasses = await Promise.all(classes.slice(0, 6).map(async (c: any) => {
      const [n, last] = await Promise.all([
        Enrollment.countDocuments({ classroomId: c._id }),
        Assessment.findOne({ classroomId: c._id, isTemplate: false, status: { $in: ['LIVE', 'PAUSED', 'ENDED'] } }).sort({ startedAt: -1 }).select('title startedAt').lean(),
      ]);
      return { id: c._id, name: c.name, subject: c.subject, students: n, lastAssessment: last ? { id: (last as any)._id, title: (last as any).title, at: (last as any).startedAt } : null };
    }));
    const totalAvg = perfAgg.length ? perfAgg.reduce((t, p) => t + p.avg * p.n, 0) / perfAgg.reduce((t, p) => t + p.n, 0) : null;
    ok(res, {
      cards: { classrooms: classes.length, students, classesThisWeek: classesWeek, assessmentsThisWeek: assessWeek, upcoming: upcoming.length, live: live.length, averagePerformance: totalAvg != null ? Math.round(totalAvg * 10) / 10 : null, pendingEvaluations: pendingEval, flagsToReview: flagsPending },
      live: liveDetail,
      pipeline,
      recentClasses,
      upcoming,
      recentAssessments: recentAssess,
      recentAlerts,
      classroomPerformance: classes.map((c: any) => ({ id: c._id, name: c.name, subject: c.subject, averagePct: perfAgg.find((p) => String(p._id) === String(c._id))?.avg ?? null, submissions: perfAgg.find((p) => String(p._id) === String(c._id))?.n ?? 0 })),
      weeklyActivity: weekly.map((w) => ({ week: w._id, classes: w.classes, withAssessment: w.withAssessment })),
      performanceTrend: trend.map((t) => ({ title: t.title, averagePct: Math.round(t.avg * 10) / 10, submissions: t.n })),
    });
  }),
);

reportsRouter.get(
  '/analytics',
  ah(async (req, res) => {
    const { start, end } = resolvePeriod(String(req.query.period ?? 'custom'), req.query.from as string, req.query.to as string);
    const cf: any = { institutionId: oid(req.user!.institutionId) };
    if (!isAdmin(req.user)) cf.teacherId = oid(req.user!.id);
    else if (req.query.teacherId) cf.teacherId = oid(req.query.teacherId);
    for (const k of ['departmentId'] as const) if (req.query[k]) cf[k] = oid(req.query[k]);
    for (const k of ['branch', 'section', 'subject'] as const) if (req.query[k]) cf[k] = String(req.query[k]);
    if (req.query.semester) cf.semester = Number(req.query.semester);
    if (req.query.classroomId) cf._id = oid(req.query.classroomId);
    const classes = await Classroom.find(cf).select('_id name').lean();
    const cIds = classes.map((c) => c._id);
    const af: any = { classroomId: { $in: cIds }, isTemplate: false, status: { $nin: ['DRAFT', 'CANCELLED'] }, startedAt: { $gte: start, $lte: end } };
    if (req.query.kind) af.kind = String(req.query.kind);
    const assessments: any[] = await Assessment.find(af).select('title kind startedAt classroomId questions.topic questions.difficulty questions.type questions.marks topic').lean();
    const aIds = assessments.map((a) => a._id);
    const [attempts, sessions, events, students] = await Promise.all([
      Attempt.find({ assessmentId: { $in: aIds }, isPreview: false }).select('assessmentId classroomId studentId status score maxScore counters submittedAt').lean(),
      ClassSession.countDocuments({ classroomId: { $in: cIds }, startedAt: { $gte: start, $lte: end } }),
      ProctorEvent.aggregate([{ $match: { assessmentId: { $in: aIds } } }, { $group: { _id: '$type', n: { $sum: 1 }, flags: { $sum: { $cond: ['$isFlag', 1, 0] } } } }]),
      Enrollment.distinct('studentId', { classroomId: { $in: cIds } }),
    ]);
    const done: any[] = attempts.filter((a: any) => ['SUBMITTED', 'AUTO_SUBMITTED'].includes(a.status));
    const pct = (a: any) => (a.maxScore ? (a.score / a.maxScore) * 100 : 0);
    const sumC = (k: string) => attempts.reduce((t, a: any) => t + (a.counters?.[k] ?? 0), 0);
    const answers: any[] = aIds.length ? await Answer.find({ assessmentId: { $in: aIds }, attemptId: { $in: done.map((a) => a._id) } }).select('assessmentId qIndex marksAwarded maxMarks isCorrect value timeSpentSec evalDetail').lean() : [];
    const topic = new Map<string, { g: number; m: number }>();
    const diff = new Map<string, { c: number; n: number }>();
    for (const x of answers) {
      const as = assessments.find((a) => String(a._id) === String(x.assessmentId));
      const q = as?.questions?.[x.qIndex];
      const t = q?.topic || as?.topic || 'General';
      const o = topic.get(t) ?? { g: 0, m: 0 };
      o.g += x.marksAwarded ?? 0;
      o.m += x.maxMarks ?? q?.marks ?? 0;
      topic.set(t, o);
      const d = diff.get(q?.difficulty ?? 'MEDIUM') ?? { c: 0, n: 0 };
      d.n++;
      if (x.isCorrect) d.c++;
      diff.set(q?.difficulty ?? 'MEDIUM', d);
    }
    const weekKey = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
    const weekly = new Map<string, number[]>();
    done.forEach((a) => a.submittedAt && weekly.set(weekKey(a.submittedAt), [...(weekly.get(weekKey(a.submittedAt)) ?? []), pct(a)]));
    const coding = answers.filter((x) => x.evalDetail?.total);
    ok(res, {
      period: { start, end },
      metrics: {
        totalClasses: sessions,
        totalTests: assessments.length,
        totalStudents: students.length,
        averageParticipation: assessments.length && students.length ? Math.round((done.length / (assessments.length * students.length)) * 1000) / 10 : null,
        averageMarks: done.length ? Math.round((done.reduce((t, a) => t + pct(a), 0) / done.length) * 10) / 10 : null,
        highestMarks: done.length ? Math.round(Math.max(...done.map(pct)) * 10) / 10 : null,
        lowestMarks: done.length ? Math.round(Math.min(...done.map(pct)) * 10) / 10 : null,
        passingPercentage: done.length ? Math.round((done.filter((a) => pct(a) >= 40).length / done.length) * 1000) / 10 : null,
        questionAttemptPct: answers.length ? Math.round((answers.filter((x) => x.value !== undefined && x.value !== null && x.value !== '').length / answers.length) * 1000) / 10 : null,
        totalFlags: sumC('flags'),
        studentsFlagged: new Set(attempts.filter((a: any) => (a.counters?.flags ?? 0) > 0).map((a: any) => String(a.studentId))).size,
        totalInactivitySec: sumC('inactivitySec'),
        tabSwitches: sumC('tabSwitches'),
        fullscreenExits: sumC('fullscreenExits'),
        copyPasteAttempts: sumC('clipboard'),
        headMovementAlerts: sumC('headMovement'),
        eyeGazeAlerts: sumC('lookingAway'),
        faceMissingAlerts: sumC('faceMissing'),
        multipleFaceAlerts: sumC('multipleFaces'),
        audioAlerts: sumC('audio'),
        teacherWarnings: sumC('warnings'),
        automaticSubmissions: done.filter((a) => a.status === 'AUTO_SUBMITTED').length,
        codingSuccessPct: coding.length ? Math.round((coding.reduce((t, x) => t + x.evalDetail.passed, 0) / coding.reduce((t, x) => t + x.evalDetail.total, 0)) * 1000) / 10 : null,
      },
      charts: {
        weeklyPerformance: [...weekly.entries()].sort().map(([w, v]) => ({ week: w, averagePct: Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 })),
        classroomComparison: classes.map((c: any) => { const d = done.filter((a) => String(a.classroomId) === String(c._id)); return { classroom: c.name, averagePct: d.length ? Math.round((d.reduce((t, a) => t + pct(a), 0) / d.length) * 10) / 10 : 0, submissions: d.length }; }),
        assessmentComparison: assessments.map((as) => { const d = done.filter((a) => String(a.assessmentId) === String(as._id)); return { assessment: as.title, averagePct: d.length ? Math.round((d.reduce((t, a) => t + pct(a), 0) / d.length) * 10) / 10 : 0, participation: d.length }; }),
        incidentBreakdown: events.filter((e) => !['JOINED', 'STARTED', 'SUBMITTED', 'SYSTEM_CHECK', 'ACTIVITY_RESUMED', 'FULLSCREEN_RESTORED'].includes(e._id)).map((e) => ({ type: e._id, count: e.n, flags: e.flags })),
        topicMastery: [...topic.entries()].map(([t, o]) => ({ topic: t, masteryPct: o.m ? Math.round((o.g / o.m) * 1000) / 10 : 0 })).sort((a, b) => a.masteryPct - b.masteryPct),
        difficulty: [...diff.entries()].map(([d, o]) => ({ difficulty: d, correctPct: o.n ? Math.round((o.c / o.n) * 1000) / 10 : 0, answers: o.n })),
      },
    });
  }),
);

export { User };
