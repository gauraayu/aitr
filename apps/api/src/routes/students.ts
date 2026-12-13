import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { User, Enrollment, Classroom, Attempt, ProctorEvent, Answer, StudentMaster } from '../models/index.js';
import { autoMapStudent } from '../lib/groups.js';
import { ah, ok, bad, oid, notFound, paging, escapeRegex } from '../lib/http.js';
import { requireRole, audit, STAFF, isAdmin, hashPassword, tempPassword } from '../lib/auth.js';
import { loadClassroom, teacherCanSeeStudent } from '../lib/access.js';
import { readSheet, templateWorkbook } from '../lib/sheets.js';

export const studentRouter = Router();
studentRouter.use(requireRole(...STAFF));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

async function myClassroomIds(req: any) {
  const f: any = { institutionId: req.user.institutionId };
  if (!isAdmin(req.user)) f.teacherId = req.user.id;
  return (await Classroom.find(f).select('_id').lean()).map((c) => c._id);
}

studentRouter.get(
  '/',
  ah(async (req, res) => {
    const { page, limit, skip } = paging(req);
    const f: any = { role: 'STUDENT', institutionId: oid(req.user!.institutionId) };
    let classIds = await myClassroomIds(req);
    if (req.query.classroomId) classIds = classIds.filter((c) => String(c) === String(req.query.classroomId));
    if (!isAdmin(req.user) || req.query.classroomId) {
      f._id = { $in: await Enrollment.distinct('studentId', { classroomId: { $in: classIds } }) };
    }
    if (req.query.q) {
      const rx = new RegExp(escapeRegex(String(req.query.q)), 'i');
      f.$or = [{ name: rx }, { email: rx }, { loginId: rx }, { 'student.rollNumber': rx }, { 'student.enrollmentNumber': rx }];
    }
    for (const k of ['branch', 'section'] as const) if (req.query[k]) f[`student.${k}`] = String(req.query[k]);
    if (req.query.semester) f['student.semester'] = Number(req.query.semester);
    if (req.query.status) f.active = req.query.status === 'active';
    const [items, total] = await Promise.all([User.find(f).sort({ 'student.rollNumber': 1 }).skip(skip).limit(limit).lean(), User.countDocuments(f)]);
    const enr = await Enrollment.find({ studentId: { $in: items.map((i) => i._id) }, classroomId: { $in: classIds } }).populate('classroomId', 'name').lean();
    ok(res, { items: items.map((s: any) => ({ ...s, classrooms: enr.filter((e) => String(e.studentId) === String(s._id)).map((e: any) => e.classroomId) })), total, page, limit });
  }),
);

const studentSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(120).optional().or(z.literal('')),
  rollNumber: z.string().trim().min(1).max(40),
  enrollmentNumber: z.string().trim().max(40).optional(),
  studentId: z.string().trim().max(60).optional(),
  course: z.string().trim().max(60).optional(),
  academicYear: z.string().trim().max(30).optional(),
  branch: z.string().trim().max(60).optional(),
  semester: z.coerce.number().int().min(1).max(12).optional(),
  section: z.string().trim().max(10).optional(),
  classroomId: z.string().optional(),
});

async function createStudent(req: any, b: z.infer<typeof studentSchema>) {
  const loginId = (b.studentId || b.rollNumber).toLowerCase().replace(/\s+/g, '');
  const pw = tempPassword();
  const u = await User.create({
    institutionId: req.user.institutionId,
    role: 'STUDENT',
    name: b.name,
    email: b.email || undefined,
    loginId,
    passwordHash: await hashPassword(pw),
    mustChangePassword: true,
    student: { rollNumber: b.rollNumber, enrollmentNumber: b.enrollmentNumber, course: b.course, branch: b.branch, academicYear: b.academicYear, semester: b.semester, section: b.section },
  });
  await autoMapStudent(u);
  return { user: u, temporaryPassword: pw };
}

studentRouter.post(
  '/',
  ah(async (req, res) => {
    const b = studentSchema.parse(req.body);
    const cls = b.classroomId ? await loadClassroom(req, b.classroomId) : null;
    const r = await createStudent(req, b);
    if (cls) await Enrollment.updateOne({ classroomId: cls._id, studentId: r.user._id }, { $setOnInsert: { institutionId: cls.institutionId } }, { upsert: true });
    await audit(req, 'STUDENT_CREATED', { targetType: 'User', targetId: r.user._id });
    ok(res, { student: r.user, loginId: r.user.loginId, temporaryPassword: r.temporaryPassword }, 201);
  }),
);

studentRouter.get(
  '/template',
  ah(async (_req, res) => {
    const buf = await templateWorkbook(
      'Students',
      ['Full Name', 'Roll Number', 'Enrollment Number', 'Student ID', 'Email', 'Branch', 'Semester', 'Section'],
      [['Aarav Sharma', '0827CS231001', 'EN2023CS1001', '', 'aarav@example.com', 'CSE', 3, 'A']],
      ['Full Name and Roll Number are required.', 'Student ID is used as the login ID when given, otherwise the Roll Number is used.', 'Temporary passwords are generated after import — download them from the import summary.'],
    );
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="student-upload-template.xlsx"');
    res.send(buf);
  }),
);

function mapStudentRow(r: Record<string, string>) {
  return {
    name: r.full_name ?? r.name ?? '',
    rollNumber: r.roll_number ?? r.roll_no ?? r.roll ?? '',
    enrollmentNumber: r.enrollment_number ?? r.enrollment_no ?? '',
    studentId: r.student_id ?? '',
    email: r.email ?? '',
    course: r.course ?? '',
    academicYear: r.academic_year ?? r.year ?? '',
    branch: r.branch ?? '',
    semester: r.semester ?? '',
    section: r.section ?? '',
  };
}

/** Step 1: preview with row-wise validation; Step 2: commit=true creates accounts. */
studentRouter.post(
  '/import',
  upload.single('file'),
  ah(async (req, res) => {
    if (!req.file) throw bad('Upload a file');
    const commit = req.body.commit === 'true';
    const cls = req.body.classroomId ? await loadClassroom(req, req.body.classroomId) : null;
    const rows = (await readSheet(req.file.buffer, req.file.originalname)).map(mapStudentRow);
    if (!rows.length) throw bad('The file has no data rows');
    if (rows.length > 1000) throw bad('Maximum 1000 students per upload');
    const seen = new Set<string>();
    const ids = rows.map((r) => (r.studentId || r.rollNumber).toLowerCase().replace(/\s+/g, ''));
    const existing = new Set((await User.find({ loginId: { $in: ids } }).select('loginId').lean()).map((u) => u.loginId));
    const preview = rows.map((r, i) => {
      const errors: string[] = [];
      const parsed = studentSchema.safeParse({ ...r, semester: r.semester || undefined, email: r.email || undefined });
      if (!parsed.success) errors.push(...parsed.error.issues.map((x) => `${x.path.join('.')}: ${x.message}`));
      const lid = ids[i];
      if (seen.has(lid)) errors.push('Duplicate in file');
      seen.add(lid);
      const exists = existing.has(lid);
      return { row: i + 2, ...r, loginId: lid, errors, exists };
    });
    if (!commit) return ok(res, { preview, valid: preview.filter((p) => !p.errors.length).length, invalid: preview.filter((p) => p.errors.length).length });
    const created: any[] = [];
    let enrolledExisting = 0;
    for (const p of preview) {
      if (p.errors.length) continue;
      if (p.exists) {
        if (cls) {
          const u = await User.findOne({ loginId: p.loginId, role: 'STUDENT', institutionId: req.user!.institutionId });
          if (u) {
            const r = await Enrollment.updateOne({ classroomId: cls._id, studentId: u._id }, { $setOnInsert: { institutionId: cls.institutionId } }, { upsert: true });
            enrolledExisting += r.upsertedCount;
          }
        }
        continue;
      }
      const r = await createStudent(req, studentSchema.parse({ ...p, semester: p.semester || undefined, email: p.email || undefined }));
      if (cls) await Enrollment.updateOne({ classroomId: cls._id, studentId: r.user._id }, { $setOnInsert: { institutionId: cls.institutionId } }, { upsert: true });
      created.push({ name: r.user.name, rollNumber: p.rollNumber, loginId: r.user.loginId, temporaryPassword: r.temporaryPassword });
    }
    await audit(req, 'STUDENTS_IMPORTED', { meta: { created: created.length, enrolledExisting, classroomId: cls?._id } });
    ok(res, { created, createdCount: created.length, enrolledExisting, skipped: preview.length - created.length - enrolledExisting });
  }),
);

async function loadStudent(req: any) {
  const s: any = await User.findOne({ _id: oid(req.params.id), role: 'STUDENT', institutionId: req.user.institutionId });
  if (!s) throw notFound('Student');
  await teacherCanSeeStudent(req, s._id);
  return s;
}

studentRouter.patch(
  '/:id',
  ah(async (req, res) => {
    const s = await loadStudent(req);
    const b = studentSchema.partial().omit({ classroomId: true }).parse(req.body);
    if (b.name) s.name = b.name;
    if (b.email !== undefined) s.email = b.email || undefined;
    s.student = { ...s.student?.toObject?.() ?? s.student, ...Object.fromEntries(Object.entries({ rollNumber: b.rollNumber, enrollmentNumber: b.enrollmentNumber, course: b.course, academicYear: b.academicYear, branch: b.branch, semester: b.semester, section: b.section }).filter(([, v]) => v !== undefined)) };
    await s.save();
    await autoMapStudent(s);
    await audit(req, 'STUDENT_UPDATED', { targetType: 'User', targetId: s._id, meta: b });
    ok(res, s);
  }),
);

studentRouter.post(
  '/:id/status',
  ah(async (req, res) => {
    const s = await loadStudent(req);
    s.active = !!req.body.active;
    if (!s.active) s.currentSessionId = undefined;
    await s.save();
    await audit(req, s.active ? 'STUDENT_ACTIVATED' : 'STUDENT_DEACTIVATED', { targetType: 'User', targetId: s._id });
    ok(res, { active: s.active });
  }),
);

studentRouter.post(
  '/:id/reset-password',
  ah(async (req, res) => {
    const s = await loadStudent(req);
    const pw = tempPassword();
    s.passwordHash = await hashPassword(pw);
    s.mustChangePassword = true;
    s.lockedUntil = undefined;
    await s.save();
    await audit(req, 'STUDENT_PASSWORD_RESET', { targetType: 'User', targetId: s._id });
    ok(res, { loginId: s.loginId, temporaryPassword: pw });
  }),
);

/** Student profile: academic history kept separate from proctoring activity. */
studentRouter.get(
  '/:id/profile',
  ah(async (req, res) => {
    const s = await loadStudent(req);
    const classIds = await myClassroomIds(req);
    const attempts = await Attempt.find({ studentId: s._id, isPreview: false, classroomId: { $in: classIds } })
      .populate('assessmentId', 'title subject topic kind startedAt totalMarks')
      .sort({ createdAt: -1 })
      .lean();
    const codingAgg = await Answer.aggregate([
      { $match: { studentId: s._id, attemptId: { $in: attempts.map((a) => a._id) }, 'evalDetail.total': { $gt: 0 } } },
      { $group: { _id: null, passed: { $sum: '$evalDetail.passed' }, total: { $sum: '$evalDetail.total' } } },
    ]);
    const flags = await ProctorEvent.find({ studentId: s._id, classroomId: { $in: classIds }, isFlag: true }).sort({ at: -1 }).limit(200).lean();
    const warnings = await ProctorEvent.countDocuments({ studentId: s._id, classroomId: { $in: classIds }, type: 'TEACHER_WARNING' });
    const enr = await Enrollment.find({ studentId: s._id, classroomId: { $in: classIds } }).populate('classroomId', 'name subject').lean();
    const done = attempts.filter((a: any) => ['SUBMITTED', 'AUTO_SUBMITTED'].includes(a.status));
    const pcts = done.filter((a: any) => a.maxScore > 0).map((a: any) => (a.score / a.maxScore) * 100);
    const sum = (k: string) => done.reduce((t: number, a: any) => t + (a.counters?.[k] ?? 0), 0);
    ok(res, {
      student: s,
      classrooms: enr.map((e: any) => e.classroomId),
      academic: {
        attempts: attempts.map((a: any) => ({ id: a._id, assessment: a.assessmentId, status: a.status, score: a.score, maxScore: a.maxScore, submittedAt: a.submittedAt, submitReason: a.submitReason, resultPublished: a.resultPublished })),
        averagePct: pcts.length ? Math.round((pcts.reduce((x, y) => x + y, 0) / pcts.length) * 10) / 10 : null,
        highestPct: pcts.length ? Math.round(Math.max(...pcts) * 10) / 10 : null,
        lowestPct: pcts.length ? Math.round(Math.min(...pcts) * 10) / 10 : null,
        codingSuccessRate: codingAgg[0]?.total ? Math.round((codingAgg[0].passed / codingAgg[0].total) * 1000) / 10 : null,
      },
      proctoring: {
        totals: {
          inactivitySec: sum('inactivitySec'),
          inactivityIncidents: sum('inactivityIncidents'),
          tabSwitches: sum('tabSwitches'),
          fullscreenExits: sum('fullscreenExits'),
          clipboard: sum('clipboard'),
          headMovement: sum('headMovement'),
          lookingAway: sum('lookingAway'),
          faceMissing: sum('faceMissing'),
          flags: sum('flags'),
          autoSubmissions: done.filter((a: any) => a.status === 'AUTO_SUBMITTED').length,
          warnings,
        },
        recentFlags: flags,
      },
    });
  }),
);

/* ---------------- Registration approvals (teachers see students matching their groups) ---------------- */
async function pendingFilter(req: any) {
  const f: any = { institutionId: req.user.institutionId, role: 'STUDENT', approved: false };
  if (isAdmin(req.user)) return f;
  const groups = await Classroom.find({ teacherId: req.user.id, archived: false }).select('branch semester section').lean();
  const or = groups.filter((g: any) => g.branch && g.semester && g.section).map((g: any) => ({ 'student.branch': new RegExp(`^${escapeRegex(g.branch)}$`, 'i'), 'student.semester': g.semester, 'student.section': new RegExp(`^${escapeRegex(g.section)}$`, 'i') }));
  return or.length ? { ...f, $or: or } : { ...f, _id: null };
}
studentRouter.get(
  '/pending',
  ah(async (req, res) => {
    ok(res, await User.find(await pendingFilter(req)).select('name email loginId student createdAt').sort({ createdAt: -1 }).limit(500).lean());
  }),
);
studentRouter.post(
  '/:id/approve',
  ah(async (req, res) => {
    const u: any = await User.findOne({ ...(await pendingFilter(req)), _id: oid(req.params.id) });
    if (!u) throw notFound('Pending student not found in your scope');
    u.approved = true;
    await u.save();
    const groups = await autoMapStudent(u);
    await audit(req, 'USER_APPROVED', { targetType: 'User', targetId: u._id, meta: { groups } });
    ok(res, { approved: true, groups });
  }),
);

/* ---------------- Institution student master list (admins) ---------------- */
studentRouter.get(
  '/master-list',
  requireRole('HEAD_ADMIN', 'ADMIN'),
  ah(async (req, res) => ok(res, { count: await StudentMaster.countDocuments({ institutionId: req.user!.institutionId }) })),
);
studentRouter.post(
  '/master-list',
  requireRole('HEAD_ADMIN', 'ADMIN'),
  upload.single('file'),
  ah(async (req, res) => {
    if (!req.file) throw bad('Upload a file');
    const rows = await readSheet(req.file.buffer, req.file.originalname);
    if (!rows.length) throw bad('The file has no data rows');
    if (rows.length > 20000) throw bad('Maximum 20,000 students per upload');
    let saved = 0;
    const errors: string[] = [];
    for (const [i, r] of rows.entries()) {
      const en = String(r.enrollment_number ?? r.enrollment_no ?? '').trim().toUpperCase();
      if (!en) { errors.push(`Row ${i + 2}: enrollment number missing`); continue; }
      await StudentMaster.updateOne(
        { institutionId: req.user!.institutionId, enrollmentNumber: en },
        { $set: { rollNumber: String(r.roll_number ?? r.roll_no ?? '').trim().toUpperCase() || undefined, name: r.full_name ?? r.name, course: r.course || undefined, branch: r.branch || undefined, academicYear: r.academic_year || undefined, semester: Number(r.semester) || undefined, section: r.section || undefined } },
        { upsert: true },
      );
      saved++;
    }
    await audit(req, 'STUDENT_MASTER_UPLOADED', { meta: { saved, errors: errors.length } });
    ok(res, { saved, errors: errors.slice(0, 50) });
  }),
);
