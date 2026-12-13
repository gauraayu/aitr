import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import crypto from 'node:crypto';
import { z } from 'zod';
import { autoMapStudent, verifyAgainstMaster } from '../lib/groups.js';
import { normEnrollment } from '../models/org.js';
import { User, Institution, Attempt, Assessment } from '../models/index.js';
import { ah, ok, bad, HttpError } from '../lib/http.js';
import { hashPassword, verifyPassword, requireAuth, audit, PASSWORD_RULE } from '../lib/auth.js';
import { recordEvent } from '../lib/examService.js';
import { sendMail } from '../lib/mail.js';
import { config } from '../config.js';

export const authRouter = Router();

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: Number(process.env.LOGIN_RATE_LIMIT ?? 30), standardHeaders: true, legacyHeaders: false, message: { ok: false, error: { code: 'RATE_LIMIT', message: 'Too many login attempts. Try again later.' } } });

const MAX_FAILED = 5;
const LOCK_MIN = 15;

authRouter.post(
  '/login',
  loginLimiter,
  ah(async (req, res) => {
    const body = z.object({ identifier: z.string().min(1).max(120), password: z.string().min(1).max(200), remember: z.boolean().optional() }).parse(req.body);
    const id = body.identifier.trim().toLowerCase();
    const user: any = await User.findOne({ $or: [{ loginId: id }, { email: id }, { 'student.enrollmentNumber': new RegExp(`^${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }] }).select('+passwordHash');
    const fail = () => new HttpError(401, 'Invalid login ID or password', 'INVALID_CREDENTIALS');
    if (!user) throw fail();
    if (user.isDemo && !config.enableDemoAccounts) throw new HttpError(403, 'Demo accounts are disabled', 'DEMO_DISABLED');
    if (user.lockedUntil && user.lockedUntil > new Date()) throw new HttpError(423, `Account temporarily locked after repeated failed attempts. Try again after ${user.lockedUntil.toLocaleTimeString('en-IN')}.`, 'LOCKED');
    if (!(await verifyPassword(body.password, user.passwordHash))) {
      user.failedLogins = (user.failedLogins ?? 0) + 1;
      if (user.failedLogins >= MAX_FAILED) {
        user.lockedUntil = new Date(Date.now() + LOCK_MIN * 60000);
        user.failedLogins = 0;
      }
      await user.save();
      throw fail();
    }
    if (!user.active) throw new HttpError(403, 'Your account is deactivated. Contact your administrator.', 'INACTIVE');
    if (!user.approved) throw new HttpError(403, 'Your account is awaiting approval.', 'PENDING_APPROVAL');

    const previousSid = user.currentSessionId;
    const sid = crypto.randomUUID();
    await new Promise<void>((resolve, reject) => req.session.regenerate((e) => (e ? reject(e) : resolve())));
    req.session.userId = String(user._id);
    req.session.role = user.role;
    req.session.institutionId = String(user.institutionId);
    req.session.sid = sid;
    req.session.loginAt = Date.now();
    if (body.remember) req.session.cookie.maxAge = 7 * 24 * 3600 * 1000;
    user.currentSessionId = sid;
    user.failedLogins = 0;
    user.lockedUntil = undefined;
    user.lastLoginAt = new Date();
    await user.save();

    // Multiple-session detection during a running exam
    if (user.role === 'STUDENT' && previousSid) {
      const running: any = await Attempt.findOne({ studentId: user._id, status: { $in: ['IN_PROGRESS', 'SECURITY_LOCKED', 'TEACHER_LOCKED'] } });
      if (running) {
        const as = await Assessment.findById(running.assessmentId).lean();
        await recordEvent(running, as, { type: 'MULTIPLE_LOGIN', message: `${user.name} signed in from another browser/device during the examination`, severity: 'HIGH', isFlag: true });
        await Attempt.updateOne({ _id: running._id }, { $inc: { 'counters.flags': 1 } });
      }
    }
    await audit(req, 'LOGIN', { actor: { id: String(user._id), role: user.role, institutionId: String(user.institutionId), name: user.name } });
    ok(res, { id: user._id, name: user.name, role: user.role, mustChangePassword: user.mustChangePassword });
  }),
);

authRouter.post(
  '/logout',
  ah(async (req, res) => {
    if (req.user) await User.updateOne({ _id: req.user.id, currentSessionId: req.session.sid }, { $unset: { currentSessionId: 1 } });
    await new Promise<void>((r) => req.session.destroy(() => r()));
    res.clearCookie('aitr.sid');
    ok(res, { loggedOut: true });
  }),
);

authRouter.get(
  '/me',
  ah(async (req, res) => {
    if (!req.user) return ok(res, null);
    const u: any = await User.findById(req.user.id).populate('institutionId', 'name code').populate('departmentId', 'name code').lean();
    ok(res, {
      id: u._id,
      name: u.name,
      email: u.email,
      loginId: u.loginId,
      role: u.role,
      mustChangePassword: u.mustChangePassword,
      institution: u.institutionId,
      department: u.departmentId,
      student: u.student,
      designation: u.designation,
      isDemo: u.isDemo,
    });
  }),
);

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(120),
  password: z.string().regex(PASSWORD_RULE, 'Password must be at least 8 characters with letters and numbers'),
  confirmPassword: z.string().optional(),
  enrollmentNumber: z.string().trim().min(3, 'Enrollment number is required').max(40),
  rollNumber: z.string().trim().min(1).max(40),
  course: z.string().trim().min(1, 'Course is required').max(60),
  branch: z.string().trim().min(1, 'Branch is required').max(60),
  academicYear: z.string().trim().min(1, 'Academic year is required').max(30),
  semester: z.coerce.number().int().min(1).max(12),
  section: z.string().trim().min(1, 'Section is required').max(10),
});

/** One-time student registration. One account per enrollment number in the institution. */
authRouter.post(
  '/register',
  rateLimit({ windowMs: 60 * 60 * 1000, limit: Number(process.env.REGISTER_RATE_LIMIT ?? 20) }),
  ah(async (req, res) => {
    const b = registerSchema.parse(req.body);
    b.enrollmentNumber = normEnrollment(b.enrollmentNumber)!;
    if (b.confirmPassword !== undefined && b.confirmPassword !== b.password) throw bad('Passwords do not match');
    const inst = await Institution.findOne({ isDefault: true });
    if (!inst) throw bad('Registration is not configured');
    const loginId = b.rollNumber.toLowerCase().replace(/\s+/g, '');
    if (await User.exists({ institutionId: inst._id, 'student.enrollmentNumber': b.enrollmentNumber })) throw new HttpError(409, 'This enrollment number is already registered. If you have not created this account, please contact your institution administrator for verification and account recovery.', 'DUPLICATE');
    if (await User.exists({ $or: [{ loginId }, { email: b.email.toLowerCase() }] })) throw new HttpError(409, 'An account with this roll number or email already exists', 'DUPLICATE');
    const v = await verifyAgainstMaster(inst._id, b);
    const u = await User.create({
      institutionId: inst._id,
      role: 'STUDENT',
      name: b.name,
      email: b.email,
      loginId,
      approved: v.verified,
      passwordHash: await hashPassword(b.password),
      student: { rollNumber: b.rollNumber, enrollmentNumber: b.enrollmentNumber, course: b.course, branch: b.branch, academicYear: b.academicYear, semester: b.semester, section: b.section },
    });
    const groups = v.verified ? await autoMapStudent(u) : 0;
    ok(res, { id: u._id, loginId, approved: v.verified, status: v.reason, groups }, 201);
  }),
);

authRouter.post(
  '/change-password',
  requireAuth,
  ah(async (req, res) => {
    const b = z.object({ currentPassword: z.string().min(1), newPassword: z.string().regex(PASSWORD_RULE, 'Password must be at least 8 characters with letters and numbers') }).parse(req.body);
    const u: any = await User.findById(req.user!.id).select('+passwordHash');
    if (!(await verifyPassword(b.currentPassword, u.passwordHash))) throw bad('Current password is incorrect');
    if (b.currentPassword === b.newPassword) throw bad('New password must be different');
    u.passwordHash = await hashPassword(b.newPassword);
    u.mustChangePassword = false;
    await u.save();
    await audit(req, 'PASSWORD_CHANGED', { targetType: 'User', targetId: u._id });
    ok(res, { changed: true });
  }),
);

authRouter.post(
  '/forgot-password',
  rateLimit({ windowMs: 15 * 60 * 1000, limit: 10 }),
  ah(async (req, res) => {
    const { identifier } = z.object({ identifier: z.string().min(1).max(120) }).parse(req.body);
    const id = identifier.trim().toLowerCase();
    const u: any = await User.findOne({ $or: [{ loginId: id }, { email: id }] });
    let delivered = false;
    if (u?.email && u.active) {
      const token = crypto.randomBytes(24).toString('hex');
      u.resetTokenHash = crypto.createHash('sha256').update(token).digest('hex');
      u.resetTokenExpires = new Date(Date.now() + 30 * 60000);
      await u.save();
      const link = `${config.webOrigin[0]}/reset-password?token=${token}`;
      delivered = await sendMail(u.email, 'Password reset — AITR Smart Assessment Portal', `Use this link within 30 minutes to reset your password:\n${link}\n\nIf you did not request this, ignore this email.`);
    }
    // Same response either way (no account enumeration)
    ok(res, { message: 'If the account exists and email is configured, a reset link has been sent. Otherwise please contact your teacher or administrator to reset your password.', emailConfigured: delivered || undefined });
  }),
);

authRouter.post(
  '/reset-password',
  rateLimit({ windowMs: 15 * 60 * 1000, limit: 10 }),
  ah(async (req, res) => {
    const b = z.object({ token: z.string().min(10), newPassword: z.string().regex(PASSWORD_RULE, 'Password must be at least 8 characters with letters and numbers') }).parse(req.body);
    const hash = crypto.createHash('sha256').update(b.token).digest('hex');
    const u: any = await User.findOne({ resetTokenHash: hash, resetTokenExpires: { $gt: new Date() } });
    if (!u) throw bad('Reset link is invalid or has expired');
    u.passwordHash = await hashPassword(b.newPassword);
    u.resetTokenHash = undefined;
    u.resetTokenExpires = undefined;
    u.mustChangePassword = false;
    await u.save();
    ok(res, { reset: true });
  }),
);
