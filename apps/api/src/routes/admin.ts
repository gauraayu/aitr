import { Router } from 'express';
import { z } from 'zod';
import { autoMapStudent } from '../lib/groups.js';
import mongoose from 'mongoose';
import { User, Institution, Department, Classroom, Assessment, Attempt, AuditLog, Enrollment, ClassSession, ProctorEvent, Subject, StudentMaster, type Role } from '../models/index.js';
import { ah, ok, bad, forbidden, notFound, oid, paging, escapeRegex } from '../lib/http.js';
import { requireRole, hashPassword, tempPassword, audit, instScope, sameInstitution, ADMINS } from '../lib/auth.js';
import { compilerHealth } from '../lib/compilerClient.js';
import { jobsHealth } from '../jobs/queue.js';
import { getIO } from '../realtime/io.js';
import { config } from '../config.js';

export const adminRouter = Router();
adminRouter.use(requireRole(...ADMINS));

const canManage = (actor: Role, target: Role) => actor === 'HEAD_ADMIN' || (actor === 'ADMIN' && (target === 'TEACHER' || target === 'STUDENT'));

/* ---------------- Overview ---------------- */
adminRouter.get(
  '/overview',
  ah(async (req, res) => {
    const inst = req.user!.role === 'HEAD_ADMIN' && !req.query.institutionId ? {} : { institutionId: oid(instScope(req.user!, req.query.institutionId)) };
    const [institutions, departments, teachers, students, admins, classrooms, exams, running, completed, pending, recent] = await Promise.all([
      req.user!.role === 'HEAD_ADMIN' ? Institution.countDocuments() : 1,
      Department.countDocuments(inst),
      User.countDocuments({ ...inst, role: 'TEACHER' }),
      User.countDocuments({ ...inst, role: 'STUDENT' }),
      User.countDocuments({ ...inst, role: { $in: ['ADMIN', 'HEAD_ADMIN'] } }),
      Classroom.countDocuments({ ...inst, archived: false }),
      Assessment.countDocuments({ ...inst, status: { $ne: 'DRAFT' }, isTemplate: false }),
      Assessment.countDocuments({ ...inst, status: { $in: ['LIVE', 'PAUSED'] } }),
      Assessment.countDocuments({ ...inst, status: 'ENDED' }),
      User.countDocuments({ ...inst, approved: false }),
      AuditLog.find(inst).sort({ createdAt: -1 }).limit(12).populate('actorId', 'name role').lean(),
    ]);
    ok(res, { institutions, departments, teachers, students, admins, classrooms, exams, running, completed, pendingApprovals: pending, recentActivity: recent });
  }),
);

/* ---------------- Users ---------------- */
adminRouter.get(
  '/users',
  ah(async (req, res) => {
    const { page, limit, skip } = paging(req);
    const f: any = { institutionId: oid(instScope(req.user!, req.query.institutionId)) };
    if (req.user!.role === 'HEAD_ADMIN' && req.query.institutionId === 'all') delete f.institutionId;
    if (req.query.role) f.role = String(req.query.role);
    if (req.query.status === 'active') f.active = true;
    if (req.query.status === 'inactive') f.active = false;
    if (req.query.status === 'pending') f.approved = false;
    if (req.query.q) {
      const rx = new RegExp(escapeRegex(String(req.query.q)), 'i');
      f.$or = [{ name: rx }, { email: rx }, { loginId: rx }, { 'student.rollNumber': rx }];
    }
    const [items, total] = await Promise.all([
      User.find(f).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('departmentId', 'name code').lean(),
      User.countDocuments(f),
    ]);
    ok(res, { items, total, page, limit });
  }),
);

const userSchema = z.object({
  role: z.enum(['HEAD_ADMIN', 'ADMIN', 'TEACHER', 'STUDENT']),
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(120).optional().or(z.literal('')),
  loginId: z.string().trim().min(3).max(60).regex(/^[A-Za-z0-9._@-]+$/, 'Login ID may contain letters, numbers, . _ @ -'),
  departmentId: z.string().optional().or(z.literal('')),
  institutionId: z.string().optional(),
  designation: z.string().max(80).optional(),
  /** Optional first password chosen by the admin; otherwise a temporary one is generated. Either way it must be changed at first sign-in. */
  password: z.string().min(8, 'Password must be at least 8 characters').max(100).regex(/[A-Za-z]/, 'Password needs a letter').regex(/[0-9]/, 'Password needs a number').optional().or(z.literal('')),
  student: z
    .object({ rollNumber: z.string().max(40).optional(), enrollmentNumber: z.string().max(40).optional(), branch: z.string().max(60).optional(), semester: z.coerce.number().int().min(1).max(12).optional(), section: z.string().max(10).optional() })
    .optional(),
});

adminRouter.post(
  '/users',
  ah(async (req, res) => {
    const b = userSchema.parse(req.body);
    if (!canManage(req.user!.role, b.role)) throw forbidden(`You cannot create ${b.role} accounts`);
    const institutionId = instScope(req.user!, b.institutionId);
    const { password, ...fields } = b;
    const pw = password || tempPassword();
    const u = await User.create({
      ...fields,
      email: b.email || undefined,
      departmentId: b.departmentId || undefined,
      institutionId,
      loginId: b.loginId.toLowerCase(),
      passwordHash: await hashPassword(pw),
      mustChangePassword: true,
    });
    await audit(req, 'USER_CREATED', { targetType: 'User', targetId: u._id, meta: { role: b.role, loginId: u.loginId } });
    ok(res, { user: u, temporaryPassword: pw }, 201);
  }),
);

async function loadManaged(req: any, id: string) {
  const u: any = await User.findById(oid(id));
  if (!u) throw notFound('User');
  if (!sameInstitution(req.user, u.institutionId)) throw notFound('User');
  if (!canManage(req.user.role, u.role)) throw forbidden();
  return u;
}

adminRouter.patch(
  '/users/:id',
  ah(async (req, res) => {
    const u = await loadManaged(req, req.params.id);
    const b = userSchema.partial().omit({ role: true, institutionId: true }).parse(req.body);
    Object.assign(u, { ...b, email: b.email === '' ? undefined : b.email ?? u.email, departmentId: b.departmentId === '' ? undefined : b.departmentId ?? u.departmentId });
    if (b.loginId) u.loginId = b.loginId.toLowerCase();
    await u.save();
    await audit(req, 'USER_UPDATED', { targetType: 'User', targetId: u._id, meta: b });
    ok(res, u);
  }),
);

adminRouter.post(
  '/users/:id/status',
  ah(async (req, res) => {
    const u = await loadManaged(req, req.params.id);
    const { active } = z.object({ active: z.boolean() }).parse(req.body);
    if (String(u._id) === req.user!.id) throw bad('You cannot change your own status');
    u.active = active;
    if (!active) u.currentSessionId = undefined;
    await u.save();
    await audit(req, active ? 'USER_ACTIVATED' : 'USER_DEACTIVATED', { targetType: 'User', targetId: u._id });
    ok(res, { active });
  }),
);

adminRouter.post(
  '/users/:id/approve',
  ah(async (req, res) => {
    const u = await loadManaged(req, req.params.id);
    u.approved = true;
    await u.save();
    const groups = await autoMapStudent(u);
    await audit(req, 'USER_APPROVED', { targetType: 'User', targetId: u._id, meta: { groups } });
    ok(res, { approved: true, groups });
  }),
);

adminRouter.post(
  '/users/:id/reset-password',
  ah(async (req, res) => {
    const u = await loadManaged(req, req.params.id);
    const pw = tempPassword();
    u.passwordHash = await hashPassword(pw);
    u.mustChangePassword = true;
    u.lockedUntil = undefined;
    u.failedLogins = 0;
    u.sessionsRevokedAt = new Date(); // all existing sessions are signed out
    u.currentSessionId = undefined;
    await u.save();
    await audit(req, 'PASSWORD_RESET', { targetType: 'User', targetId: u._id, meta: { enrollmentNumber: u.student?.enrollmentNumber } });
    ok(res, { temporaryPassword: pw });
  }),
);

adminRouter.delete(
  '/users/:id',
  ah(async (req, res) => {
    const u = await loadManaged(req, req.params.id);
    if (String(u._id) === req.user!.id) throw bad('You cannot delete yourself');
    const used = (await Attempt.exists({ studentId: u._id })) || (await Classroom.exists({ teacherId: u._id })) || (await Assessment.exists({ teacherId: u._id }));
    if (used) throw bad('This user has academic records. Deactivate the account instead of deleting it.');
    await Enrollment.deleteMany({ studentId: u._id });
    await u.deleteOne();
    await audit(req, 'USER_DELETED', { targetType: 'User', targetId: u._id, meta: { loginId: u.loginId } });
    ok(res, { deleted: true });
  }),
);

/* ---------------- Institutions (Head Admin) ---------------- */
adminRouter.get('/institutions', ah(async (req, res) => {
  const f = req.user!.role === 'HEAD_ADMIN' ? {} : { _id: req.user!.institutionId };
  ok(res, await Institution.find(f).sort({ isDefault: -1, name: 1 }).lean());
}));
const instSchema = z.object({ name: z.string().trim().min(2).max(160), code: z.string().trim().min(2).max(20), address: z.string().max(300).optional(), contactEmail: z.string().email().optional().or(z.literal('')), contactPhone: z.string().max(30).optional(), active: z.boolean().optional() });
adminRouter.post('/institutions', requireRole('HEAD_ADMIN'), ah(async (req, res) => {
  const b = instSchema.parse(req.body);
  const i = await Institution.create({ ...b, code: b.code.toUpperCase() });
  await audit(req, 'INSTITUTION_CREATED', { targetType: 'Institution', targetId: i._id });
  ok(res, i, 201);
}));
adminRouter.patch('/institutions/:id', requireRole('HEAD_ADMIN'), ah(async (req, res) => {
  const b = instSchema.partial().parse(req.body);
  const i = await Institution.findByIdAndUpdate(oid(req.params.id), b, { new: true });
  if (!i) throw notFound('Institution');
  await audit(req, 'INSTITUTION_UPDATED', { targetType: 'Institution', targetId: i._id, meta: b });
  ok(res, i);
}));

/* ---------------- Departments & subjects ---------------- */
adminRouter.get('/departments', ah(async (req, res) => {
  ok(res, await Department.find({ institutionId: instScope(req.user!, req.query.institutionId) }).sort({ name: 1 }).lean());
}));
const deptSchema = z.object({ name: z.string().trim().min(2).max(120), code: z.string().trim().min(1).max(20), branches: z.array(z.string().max(60)).optional(), active: z.boolean().optional(), institutionId: z.string().optional() });
adminRouter.post('/departments', ah(async (req, res) => {
  const b = deptSchema.parse(req.body);
  const d = await Department.create({ ...b, code: b.code.toUpperCase(), institutionId: instScope(req.user!, b.institutionId) });
  await audit(req, 'DEPARTMENT_CREATED', { targetType: 'Department', targetId: d._id });
  ok(res, d, 201);
}));
adminRouter.patch('/departments/:id', ah(async (req, res) => {
  const b = deptSchema.partial().omit({ institutionId: true }).parse(req.body);
  const d: any = await Department.findById(oid(req.params.id));
  if (!d || !sameInstitution(req.user!, d.institutionId)) throw notFound('Department');
  Object.assign(d, b);
  await d.save();
  await audit(req, 'DEPARTMENT_UPDATED', { targetType: 'Department', targetId: d._id, meta: b });
  ok(res, d);
}));
adminRouter.delete('/departments/:id', ah(async (req, res) => {
  const d: any = await Department.findById(oid(req.params.id));
  if (!d || !sameInstitution(req.user!, d.institutionId)) throw notFound('Department');
  if ((await User.exists({ departmentId: d._id })) || (await Classroom.exists({ departmentId: d._id }))) throw bad('Department is in use. Mark it inactive instead.');
  await d.deleteOne();
  await audit(req, 'DEPARTMENT_DELETED', { targetType: 'Department', targetId: d._id });
  ok(res, { deleted: true });
}));
adminRouter.get('/subjects', ah(async (req, res) => ok(res, await Subject.find({ institutionId: instScope(req.user!) }).sort({ name: 1 }).lean())));
adminRouter.post('/subjects', ah(async (req, res) => {
  const b = z.object({ name: z.string().trim().min(2).max(120), code: z.string().max(20).optional(), departmentId: z.string().optional() }).parse(req.body);
  ok(res, await Subject.create({ ...b, institutionId: req.user!.institutionId }), 201);
}));

/* ---------------- Teacher-wise statistics ---------------- */
adminRouter.get('/teacher-stats', ah(async (req, res) => {
  const inst = oid(instScope(req.user!, req.query.institutionId));
  const from = req.query.from ? new Date(String(req.query.from)) : new Date(Date.now() - 30 * 86400000);
  const to = req.query.to ? new Date(String(req.query.to)) : new Date();
  const teachers = await User.find({ institutionId: inst, role: 'TEACHER' }).select('name departmentId').populate('departmentId', 'code').lean();
  const ids = teachers.map((t) => t._id);
  const [sessions, exams, attempts, flags] = await Promise.all([
    ClassSession.aggregate([{ $match: { teacherId: { $in: ids }, startedAt: { $gte: from, $lte: to } } }, { $group: { _id: '$teacherId', n: { $sum: 1 }, minutes: { $sum: { $ifNull: ['$durationMin', 0] } } } }]),
    Assessment.aggregate([{ $match: { teacherId: { $in: ids }, startedAt: { $gte: from, $lte: to } } }, { $group: { _id: '$teacherId', n: { $sum: 1 } } }]),
    Attempt.aggregate([
      { $match: { institutionId: inst, isPreview: false, submittedAt: { $gte: from, $lte: to } } },
      { $lookup: { from: 'assessments', localField: 'assessmentId', foreignField: '_id', as: 'as' } },
      { $unwind: '$as' },
      { $group: { _id: '$as.teacherId', n: { $sum: 1 }, avgPct: { $avg: { $cond: [{ $gt: ['$maxScore', 0] }, { $multiply: [{ $divide: ['$score', '$maxScore'] }, 100] }, null] } } } },
    ]),
    ProctorEvent.aggregate([{ $match: { institutionId: inst, isFlag: true, at: { $gte: from, $lte: to } } }, { $group: { _id: '$teacherId', n: { $sum: 1 } } }]),
  ]);
  const m = (arr: any[]) => new Map(arr.map((x) => [String(x._id), x]));
  const S = m(sessions), E = m(exams), A = m(attempts), F = m(flags);
  ok(res, teachers.map((t: any) => ({
    teacherId: t._id,
    name: t.name,
    department: t.departmentId?.code,
    classesConducted: S.get(String(t._id))?.n ?? 0,
    teachingMinutes: S.get(String(t._id))?.minutes ?? 0,
    assessmentsConducted: E.get(String(t._id))?.n ?? 0,
    submissions: A.get(String(t._id))?.n ?? 0,
    averageMarksPct: A.get(String(t._id))?.avgPct != null ? Math.round(A.get(String(t._id)).avgPct * 10) / 10 : null,
    flags: F.get(String(t._id))?.n ?? 0,
  })));
}));

/* ---------------- Live exams, audit logs, health ---------------- */
adminRouter.get('/live-exams', ah(async (req, res) => {
  const f: any = { status: { $in: ['PUBLISHED', 'LIVE', 'PAUSED'] } };
  if (!(req.user!.role === 'HEAD_ADMIN' && !req.query.institutionId)) f.institutionId = instScope(req.user!, req.query.institutionId);
  const items = await Assessment.find(f).select('title status classroomId teacherId startedAt durationMin code').populate('teacherId', 'name').populate('classroomId', 'name').lean();
  const counts = await Attempt.aggregate([{ $match: { assessmentId: { $in: items.map((i) => i._id) } } }, { $group: { _id: { a: '$assessmentId', s: '$status' }, n: { $sum: 1 } } }]);
  ok(res, items.map((i: any) => ({ ...i, attempts: counts.filter((c) => String(c._id.a) === String(i._id)).reduce((o: any, c) => ({ ...o, [c._id.s]: c.n }), {}) })));
}));

adminRouter.get('/audit-logs', ah(async (req, res) => {
  const { page, limit, skip } = paging(req);
  const f: any = {};
  if (!(req.user!.role === 'HEAD_ADMIN' && req.query.institutionId === 'all')) f.institutionId = oid(instScope(req.user!, req.query.institutionId));
  if (req.query.action) f.action = String(req.query.action);
  const [items, total] = await Promise.all([AuditLog.find(f).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('actorId', 'name role loginId').lean(), AuditLog.countDocuments(f)]);
  ok(res, { items, total, page, limit });
}));

adminRouter.get('/health', ah(async (_req, res) => {
  const t0 = Date.now();
  await mongoose.connection.db!.admin().ping();
  const dbMs = Date.now() - t0;
  const compiler = await compilerHealth();
  let media: any = { ok: false };
  try {
    const r = await fetch(`${config.mediaUrl}/health`, { signal: AbortSignal.timeout(2000) });
    media = r.ok ? await r.json() : { ok: false };
  } catch {
    /* media server optional (Phase 2) */
  }
  const io = getIO();
  ok(res, {
    application: { ok: true, uptimeSec: Math.round(process.uptime()), memoryMb: Math.round(process.memoryUsage().rss / 1e6), env: config.env },
    database: { ok: true, pingMs: dbMs },
    realtime: { ok: !!io, connectedSockets: io ? io.engine.clientsCount : 0 },
    jobs: jobsHealth(),
    compiler,
    media,
    activeExamSessions: await Attempt.countDocuments({ status: { $in: ['IN_PROGRESS', 'SECURITY_LOCKED', 'TEACHER_LOCKED'] } }),
  });
}));

/* ---------------- Student account management ---------------- */
adminRouter.get(
  '/students',
  ah(async (req, res) => {
    const { page, limit, skip } = paging(req);
    const f: any = { institutionId: instScope(req.user!), role: 'STUDENT', removedRegistration: { $exists: false } };
    if (req.query.q) {
      const rx = new RegExp(escapeRegex(String(req.query.q)), 'i');
      f.$or = [{ name: rx }, { email: rx }, { loginId: rx }, { 'student.rollNumber': rx }, { 'student.enrollmentNumber': rx }];
    }
    if (req.query.status === 'pending') f.approved = false;
    if (req.query.status === 'inactive') f.active = false;
    for (const k of ['course', 'branch', 'section', 'academicYear']) if (req.query[k]) f[`student.${k}`] = new RegExp(`^${escapeRegex(String(req.query[k]))}$`, 'i');
    if (req.query.semester) f['student.semester'] = Number(req.query.semester);
    const [items, total] = await Promise.all([
      User.find(f).select('name email loginId student active approved createdAt lastLoginAt').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      User.countDocuments(f),
    ]);
    const counts = await Attempt.aggregate([{ $match: { studentId: { $in: items.map((u) => u._id) }, isPreview: false } }, { $group: { _id: '$studentId', n: { $sum: 1 } } }]);
    const cm = new Map(counts.map((c) => [String(c._id), c.n]));
    ok(res, { items: items.map((u: any) => ({ ...u, attempts: cm.get(String(u._id)) ?? 0 })), total, page, limit });
  }),
);

/** Everything known about one enrollment number: active account, removed registrations, institution list entry. */
adminRouter.get(
  '/enrollment/:enrollmentNumber',
  ah(async (req, res) => {
    const en = String(req.params.enrollmentNumber).trim();
    const rx = new RegExp(`^${escapeRegex(en)}$`, 'i');
    const inst = instScope(req.user!);
    const [accounts, removed, master] = await Promise.all([
      User.find({ institutionId: inst, role: 'STUDENT', 'student.enrollmentNumber': rx }).select('name email loginId student active approved createdAt lastLoginAt').lean(),
      User.find({ institutionId: inst, role: 'STUDENT', 'removedRegistration.enrollmentNumber': rx }).select('name email loginId student removedRegistration createdAt').lean(),
      StudentMaster.findOne({ institutionId: req.user!.institutionId, enrollmentNumber: en.toUpperCase() }).lean(),
    ]);
    const withCounts = async (list: any[]) => Promise.all(list.map(async (u) => ({ ...u, attempts: await Attempt.countDocuments({ studentId: u._id, isPreview: false }) })));
    ok(res, { enrollmentNumber: en, accounts: await withCounts(accounts), removed: await withCounts(removed), master });
  }),
);

/**
 * Remove an incorrect / disputed registration (transaction-safe):
 * the account is deactivated, signed out everywhere and its enrollment number, roll number, login ID and email are released.
 * Its attempts stay attached to the removed record for investigation — they are never moved to another student.
 */
adminRouter.post(
  '/students/:id/remove-registration',
  ah(async (req, res) => {
    const b = z.object({ reason: z.string().trim().min(10, 'Give a clear reason (at least 10 characters)').max(500), confirm: z.literal(true, { message: 'Confirm that you verified the student identity' }) }).parse(req.body);
    const u = await loadManaged(req, req.params.id);
    if (u.role !== 'STUDENT') throw bad('Only student registrations can be removed here');
    if (u.removedRegistration?.at) throw bad('This registration was already removed');
    const session = await mongoose.startSession();
    let attempts = 0;
    try {
      await session.withTransaction(async () => {
        attempts = await Attempt.countDocuments({ studentId: u._id }).session(session);
        const en = u.student?.enrollmentNumber;
        await User.updateOne(
          { _id: u._id },
          {
            $set: { active: false, approved: false, loginId: `removed-${u._id}`, sessionsRevokedAt: new Date(), removedRegistration: { at: new Date(), by: oid(req.user!.id), reason: b.reason, enrollmentNumber: en }, 'student.removedRollNumber': u.student?.rollNumber, removedEmail: u.email },
            $unset: { email: 1, currentSessionId: 1, 'student.enrollmentNumber': 1, 'student.rollNumber': 1 },
          },
          { session, strict: false },
        );
        await Enrollment.deleteMany({ studentId: u._id }, { session });
      });
    } finally {
      await session.endSession();
    }
    await audit(req, 'REGISTRATION_REMOVED', { targetType: 'User', targetId: u._id, reason: b.reason, meta: { enrollmentNumber: u.student?.enrollmentNumber, rollNumber: u.student?.rollNumber, email: u.email, attemptsPreserved: attempts } } as any);
    ok(res, { removed: true, enrollmentReleased: u.student?.enrollmentNumber, attemptsPreserved: attempts });
  }),
);

adminRouter.get(
  '/students/:id/activity',
  ah(async (req, res) => {
    const u = await loadManaged(req, req.params.id);
    const [logs, attempts] = await Promise.all([
      AuditLog.find({ $or: [{ actorId: u._id }, { targetId: String(u._id) }] }).sort({ createdAt: -1 }).limit(100).lean(),
      Attempt.find({ studentId: u._id, isPreview: false }).populate('assessmentId', 'title subject startedAt').select('status score maxScore submittedAt createdAt assessmentId counters').sort({ createdAt: -1 }).limit(100).lean(),
    ]);
    ok(res, { student: { _id: u._id, name: u.name, email: u.email, loginId: u.loginId, student: u.student, active: u.active, approved: u.approved, createdAt: (u as any).createdAt, lastLoginAt: u.lastLoginAt }, logs, attempts });
  }),
);