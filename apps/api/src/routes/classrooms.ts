import { Router } from 'express';
import { z } from 'zod';
import { autoMapGroup } from '../lib/groups.js';
import { Classroom, Enrollment, ClassSession, Assessment, Attempt, ProctorEvent, User } from '../models/index.js';
import { ah, ok, bad, oid, notFound } from '../lib/http.js';
import { requireRole, audit, STAFF, isAdmin } from '../lib/auth.js';
import { loadClassroom } from '../lib/access.js';

export const classroomRouter = Router();
classroomRouter.use(requireRole(...STAFF));

const classSchema = z.object({
  name: z.string().trim().min(2).max(120),
  course: z.string().trim().max(60).optional(),
  room: z.string().trim().max(60).optional(),
  autoMap: z.boolean().optional(),
  departmentId: z.string().optional().or(z.literal('')),
  branch: z.string().max(60).optional(),
  semester: z.coerce.number().int().min(1).max(12).optional(),
  section: z.string().max(10).optional(),
  subject: z.string().trim().min(1).max(120),
  academicYear: z.string().max(20).optional(),
  academicSession: z.string().max(40).optional(),
  teacherId: z.string().optional(),
  capacity: z.coerce.number().int().min(1).max(1000).optional(),
});

classroomRouter.get(
  '/',
  ah(async (req, res) => {
    const f: any = { institutionId: req.user!.institutionId, archived: req.query.archived === 'true' };
    if (!isAdmin(req.user) || req.query.mine === 'true') f.teacherId = req.user!.id;
    const items = await Classroom.find(f).sort({ updatedAt: -1 }).populate('teacherId', 'name').populate('departmentId', 'name code').lean();
    const counts = await Enrollment.aggregate([{ $match: { classroomId: { $in: items.map((c) => c._id) } } }, { $group: { _id: '$classroomId', n: { $sum: 1 } } }]);
    const open = await ClassSession.find({ classroomId: { $in: items.map((c) => c._id) }, endedAt: null }).select('classroomId startedAt topic').lean();
    const ids = items.map((c) => c._id);
    // group-card statistics from real records
    const [asStats, atStats, lastTop] = await Promise.all([
      Assessment.aggregate([{ $match: { classroomId: { $in: ids }, isTemplate: { $ne: true }, status: { $in: ['LIVE', 'PAUSED', 'ENDED'] } } }, { $group: { _id: '$classroomId', n: { $sum: 1 }, last: { $max: { $ifNull: ['$startedAt', '$updatedAt'] } } } }]),
      Attempt.aggregate([{ $match: { classroomId: { $in: ids }, isPreview: false, status: { $in: ['SUBMITTED', 'AUTO_SUBMITTED'] }, maxScore: { $gt: 0 } } }, { $group: { _id: '$classroomId', avg: { $avg: { $divide: ['$score', '$maxScore'] } }, students: { $addToSet: '$studentId' } } }]),
      Attempt.aggregate([
        { $match: { classroomId: { $in: ids }, isPreview: false, status: { $in: ['SUBMITTED', 'AUTO_SUBMITTED'] }, evalStatus: { $in: ['AUTO_DONE', 'REVIEWED'] } } },
        { $sort: { submittedAt: -1 } },
        { $group: { _id: { c: '$classroomId', a: '$assessmentId' }, at: { $max: '$submittedAt' }, best: { $max: '$score' }, rows: { $push: { s: '$studentId', score: '$score' } } } },
        { $sort: { at: -1 } },
        { $group: { _id: '$_id.c', best: { $first: '$best' }, rows: { $first: '$rows' } } },
      ]),
    ]);
    const topIds = lastTop.map((t: any) => t.rows.find((r: any) => r.score === t.best)?.s).filter(Boolean);
    const topUsers = await User.find({ _id: { $in: topIds } }).select('name').lean();
    ok(
      res,
      items.map((c: any) => {
        const a = asStats.find((x) => String(x._id) === String(c._id));
        const t = atStats.find((x) => String(x._id) === String(c._id));
        const lt: any = lastTop.find((x: any) => String(x._id) === String(c._id));
        const topId = lt?.rows.find((r: any) => r.score === lt.best)?.s;
        return {
          ...c,
          studentCount: counts.find((x) => String(x._id) === String(c._id))?.n ?? 0,
          activeSession: open.find((s) => String(s.classroomId) === String(c._id)) ?? null,
          assessmentsConducted: a?.n ?? 0,
          lastAssessmentAt: a?.last ?? null,
          participated: t?.students?.length ?? 0,
          averagePct: t ? Math.round(t.avg * 1000) / 10 : null,
          recentTopPerformer: topId ? (topUsers.find((u: any) => String(u._id) === String(topId)) as any)?.name ?? null : null,
        };
      }),
    );
  }),
);

classroomRouter.post(
  '/',
  ah(async (req, res) => {
    const b = classSchema.parse(req.body);
    const teacherId = isAdmin(req.user) && b.teacherId ? b.teacherId : req.user!.id;
    if (teacherId !== req.user!.id) {
      const t = await User.findOne({ _id: oid(teacherId), institutionId: req.user!.institutionId, role: 'TEACHER' });
      if (!t) throw bad('Assigned teacher not found');
    }
    // Prevent duplicate academic groups: same teacher + course + branch + year + semester + section + subject (+ session)
    if (b.branch && b.semester && b.section) {
      const rx = (v?: string) => (v ? new RegExp(`^${v.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') : { $in: [null, ''] });
      const dup: any = await Classroom.findOne({ institutionId: req.user!.institutionId, teacherId, archived: false, course: rx(b.course), branch: rx(b.branch), academicYear: rx(b.academicYear), academicSession: rx(b.academicSession), semester: b.semester, section: rx(b.section), subject: rx(b.subject) });
      if (dup) {
        const mapped = await autoMapGroup(dup);
        return ok(res, { ...dup.toObject(), autoMapped: mapped, existing: true }, 200);
      }
    }
    const c = await Classroom.create({ ...b, departmentId: b.departmentId || undefined, teacherId, institutionId: req.user!.institutionId });
    const mapped = await autoMapGroup(c);
    await audit(req, 'CLASSROOM_CREATED', { targetType: 'Classroom', targetId: c._id, meta: { autoMapped: mapped } });
    ok(res, { ...c.toObject(), autoMapped: mapped }, 201);
  }),
);

classroomRouter.get(
  '/:id',
  ah(async (req, res) => {
    const c = await loadClassroom(req, req.params.id);
    await c.populate([{ path: 'teacherId', select: 'name email' }, { path: 'departmentId', select: 'name code' }]);
    const enr = await Enrollment.find({ classroomId: c._id }).populate('studentId', 'name email loginId student active').lean();
    const sessions = await ClassSession.find({ classroomId: c._id }).sort({ startedAt: -1 }).limit(100).lean();
    const assessments = await Assessment.find({ classroomId: c._id, isTemplate: false }).sort({ createdAt: -1 }).select('title kind status startedAt endedAt durationMin totalMarks code resultMode').lean();
    const perf = await Attempt.aggregate([
      { $match: { classroomId: c._id, isPreview: false, status: { $in: ['SUBMITTED', 'AUTO_SUBMITTED'] } } },
      { $group: { _id: '$assessmentId', n: { $sum: 1 }, avg: { $avg: { $cond: [{ $gt: ['$maxScore', 0] }, { $multiply: [{ $divide: ['$score', '$maxScore'] }, 100] }, null] } } } },
    ]);
    const flags = await ProctorEvent.aggregate([{ $match: { classroomId: c._id, isFlag: true } }, { $group: { _id: '$type', n: { $sum: 1 } } }]);
    ok(res, {
      classroom: c,
      students: enr.map((e: any) => e.studentId).filter(Boolean),
      sessions,
      assessments: assessments.map((a: any) => ({ ...a, submissions: perf.find((p) => String(p._id) === String(a._id))?.n ?? 0, averagePct: perf.find((p) => String(p._id) === String(a._id))?.avg ?? null })),
      flagSummary: flags,
    });
  }),
);

classroomRouter.patch(
  '/:id',
  ah(async (req, res) => {
    const c = await loadClassroom(req, req.params.id);
    const b = classSchema.partial().parse(req.body);
    if (b.teacherId && !isAdmin(req.user)) delete b.teacherId;
    Object.assign(c, { ...b, departmentId: b.departmentId === '' ? undefined : b.departmentId ?? c.departmentId });
    await c.save();
    const mapped = await autoMapGroup(c);
    await audit(req, 'CLASSROOM_UPDATED', { targetType: 'Classroom', targetId: c._id, meta: { ...b, autoMapped: mapped } });
    ok(res, { ...c.toObject(), autoMapped: mapped });
  }),
);

classroomRouter.post(
  '/:id/archive',
  ah(async (req, res) => {
    const c = await loadClassroom(req, req.params.id);
    c.archived = !!req.body?.archived;
    await c.save();
    await audit(req, c.archived ? 'CLASSROOM_ARCHIVED' : 'CLASSROOM_RESTORED', { targetType: 'Classroom', targetId: c._id });
    ok(res, c);
  }),
);

/* ---------------- Enrollment ---------------- */
classroomRouter.post(
  '/:id/students',
  ah(async (req, res) => {
    const c = await loadClassroom(req, req.params.id);
    const { studentIds } = z.object({ studentIds: z.array(z.string()).min(1).max(1000) }).parse(req.body);
    const students = await User.find({ _id: { $in: studentIds.map((s) => oid(s)) }, role: 'STUDENT', institutionId: c.institutionId }).select('_id').lean();
    const current = await Enrollment.countDocuments({ classroomId: c._id });
    if (current + students.length > c.capacity) throw bad(`Classroom capacity (${c.capacity}) would be exceeded`);
    let added = 0;
    for (const s of students) {
      const r = await Enrollment.updateOne({ classroomId: c._id, studentId: s._id }, { $setOnInsert: { institutionId: c.institutionId } }, { upsert: true });
      added += r.upsertedCount;
    }
    await audit(req, 'STUDENTS_ENROLLED', { targetType: 'Classroom', targetId: c._id, meta: { added } });
    ok(res, { added });
  }),
);

classroomRouter.delete(
  '/:id/students/:studentId',
  ah(async (req, res) => {
    const c = await loadClassroom(req, req.params.id);
    await Enrollment.deleteOne({ classroomId: c._id, studentId: oid(req.params.studentId) });
    await audit(req, 'STUDENT_UNENROLLED', { targetType: 'Classroom', targetId: c._id, meta: { studentId: req.params.studentId } });
    ok(res, { removed: true });
  }),
);

/* ---------------- Start / End class ---------------- */
classroomRouter.post(
  '/:id/sessions/start',
  ah(async (req, res) => {
    const c = await loadClassroom(req, req.params.id);
    const { topic } = z.object({ topic: z.string().trim().max(200).optional() }).parse(req.body ?? {});
    const open = await ClassSession.findOne({ teacherId: req.user!.id, endedAt: null });
    if (open) throw bad('You already have a class in progress. End it before starting another.');
    const s = await ClassSession.create({ institutionId: c.institutionId, classroomId: c._id, teacherId: req.user!.id, subject: c.subject, topic, startedAt: new Date() });
    await audit(req, 'CLASS_STARTED', { targetType: 'ClassSession', targetId: s._id });
    ok(res, s, 201);
  }),
);

classroomRouter.post(
  '/sessions/:sid/end',
  ah(async (req, res) => {
    const s: any = await ClassSession.findById(oid(req.params.sid));
    if (!s || (String(s.teacherId) !== req.user!.id && !isAdmin(req.user))) throw notFound('Class session');
    if (s.endedAt) throw bad('Class already ended');
    const b = z.object({ remarks: z.string().max(1000).optional(), topic: z.string().max(200).optional() }).parse(req.body ?? {});
    s.endedAt = new Date();
    s.durationMin = Math.max(1, Math.round((s.endedAt.getTime() - s.startedAt.getTime()) / 60000));
    if (b.topic) s.topic = b.topic;
    s.remarks = b.remarks;
    const exams = await Assessment.find({ classroomId: s.classroomId, $or: [{ classSessionId: s._id }, { startedAt: { $gte: s.startedAt, $lte: s.endedAt } }] }).select('_id').lean();
    s.assessmentIds = exams.map((e) => e._id);
    // Participation = students who took part in assessments during this class (not physical attendance)
    s.participantCount = exams.length ? (await Attempt.distinct('studentId', { assessmentId: { $in: s.assessmentIds }, isPreview: false })).length : undefined;
    await s.save();
    await audit(req, 'CLASS_ENDED', { targetType: 'ClassSession', targetId: s._id });
    ok(res, s);
  }),
);

classroomRouter.patch(
  '/sessions/:sid',
  ah(async (req, res) => {
    const s: any = await ClassSession.findById(oid(req.params.sid));
    if (!s || (String(s.teacherId) !== req.user!.id && !isAdmin(req.user))) throw notFound('Class session');
    const b = z.object({ topic: z.string().max(200).optional(), remarks: z.string().max(1000).optional(), startedAt: z.coerce.date().optional(), endedAt: z.coerce.date().optional(), reason: z.string().trim().min(3).max(300) }).parse(req.body);
    for (const k of ['topic', 'remarks', 'startedAt', 'endedAt'] as const) {
      if (b[k] !== undefined && String(b[k]) !== String(s[k])) {
        s.corrections.push({ at: new Date(), by: req.user!.id, field: k, from: s[k], to: b[k], reason: b.reason });
        s[k] = b[k];
      }
    }
    if (s.endedAt && s.startedAt) {
      if (s.endedAt < s.startedAt) throw bad('End time must be after start time');
      s.durationMin = Math.max(1, Math.round((s.endedAt.getTime() - s.startedAt.getTime()) / 60000));
    }
    await s.save();
    await audit(req, 'CLASS_RECORD_CORRECTED', { targetType: 'ClassSession', targetId: s._id, reason: b.reason });
    ok(res, s);
  }),
);

classroomRouter.get(
  '/sessions/active/me',
  ah(async (req, res) => {
    ok(res, await ClassSession.findOne({ teacherId: req.user!.id, endedAt: null }).populate('classroomId', 'name subject').lean());
  }),
);
