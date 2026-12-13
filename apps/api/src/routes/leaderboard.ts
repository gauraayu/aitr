import { Router } from 'express';
import { z } from 'zod';
import { Assessment, Attempt, Classroom, Enrollment, SystemSetting } from '../models/index.js';
import { ah, ok, bad, oid, HttpError } from '../lib/http.js';
import { requireAuth, requireRole, audit, isAdmin, STAFF } from '../lib/auth.js';
import { loadAssessmentForStaff } from '../lib/access.js';
import { assessmentLeaderboard, combinedLeaderboard, periodRange, DEFAULT_ENGAGEMENT_WEIGHTS, getEngagementWeights } from '../lib/grades.js';
import { emitStudents } from '../realtime/io.js';

export const leaderboardRouter = Router();
leaderboardRouter.use(requireAuth);

/** Assessment-wise leaderboard. Students only see it after results are published and when the teacher has not hidden it. */
leaderboardRouter.get(
  '/assessment/:id',
  ah(async (req, res) => {
    const isStudent = req.user!.role === 'STUDENT';
    if (!isStudent) {
      await loadAssessmentForStaff(req, req.params.id, true);
      return ok(res, await assessmentLeaderboard(req.params.id, { publishedOnly: false }));
    }
    const as: any = await Assessment.findById(oid(req.params.id)).select('classroomId leaderboard institutionId').lean();
    if (!as || String(as.institutionId) !== req.user!.institutionId) throw new HttpError(404, 'Assessment not found');
    const member = (await Enrollment.exists({ classroomId: as.classroomId, studentId: oid(req.user!.id) })) || (await Attempt.exists({ assessmentId: as._id, studentId: oid(req.user!.id) }));
    if (!member) throw new HttpError(403, 'You are not part of this assessment');
    if (as.leaderboard?.enabled === false) throw new HttpError(403, 'Rankings for this assessment are hidden by your teacher', 'HIDDEN');
    const lb = await assessmentLeaderboard(as._id, { publishedOnly: true, viewerId: req.user!.id });
    ok(res, { ...lb, pendingEvaluations: undefined });
  }),
);

/** Teacher changes leaderboard visibility for one assessment. */
leaderboardRouter.patch(
  '/assessment/:id/settings',
  requireRole(...STAFF),
  ah(async (req, res) => {
    const as: any = await loadAssessmentForStaff(req, req.params.id);
    const b = z.object({ enabled: z.boolean().optional(), anonymise: z.boolean().optional(), tieBreakByTime: z.boolean().optional() }).parse(req.body);
    as.leaderboard = { ...(as.leaderboard?.toObject?.() ?? as.leaderboard ?? {}), ...b };
    await as.save();
    await audit(req, 'LEADERBOARD_SETTINGS', { targetType: 'Assessment', targetId: as._id, meta: b });
    ok(res, as.leaderboard);
  }),
);

/** Daily / weekly / monthly / all-time leaderboards, optionally per subject, group or coding only. */
leaderboardRouter.get(
  '/',
  ah(async (req, res) => {
    const q = z.object({ period: z.enum(['daily', 'weekly', 'monthly', 'all']).default('weekly'), subject: z.string().max(120).optional(), classroomId: z.string().optional(), coding: z.enum(['1', 'true', '0', 'false']).optional(), date: z.string().optional(), minTests: z.coerce.number().int().min(1).max(50).optional() }).parse(req.query);
    const { from, to } = periodRange(q.period, q.date ? new Date(q.date) : new Date());
    const base = { institutionId: req.user!.institutionId, from, to, subject: q.subject || undefined, coding: q.coding === '1' || q.coding === 'true', minTests: q.minTests };
    if (req.user!.role === 'STUDENT') {
      const mine = (await Enrollment.distinct('classroomId', { studentId: oid(req.user!.id) })).map(String);
      if (q.classroomId && !mine.includes(q.classroomId)) throw new HttpError(403, 'Not your academic group');
      const classroomIds = q.classroomId ? [q.classroomId] : mine;
      if (!classroomIds.length) return ok(res, { period: q.period, from, to, rule: 'Join an academic group to see rankings.', podium: [], ranking: [], assessmentsIncluded: 0 });
      return ok(res, { period: q.period, from, to, ...(await combinedLeaderboard({ ...base, classroomIds, viewerId: req.user!.id })) });
    }
    let classroomIds: string[] | undefined;
    if (q.classroomId) {
      const c: any = await Classroom.findOne({ _id: oid(q.classroomId), institutionId: req.user!.institutionId }).lean();
      if (!c || (!isAdmin(req.user) && String(c.teacherId) !== req.user!.id)) throw new HttpError(403, 'Not your academic group');
      classroomIds = [q.classroomId];
    }
    ok(res, { period: q.period, from, to, ...(await combinedLeaderboard({ ...base, classroomIds, teacherId: isAdmin(req.user) ? undefined : req.user!.id })) });
  }),
);

/** Institution engagement-grade weights (admins). */
leaderboardRouter.get('/engagement-weights', requireRole(...STAFF), ah(async (_req, res) => ok(res, { weights: await getEngagementWeights(), defaults: DEFAULT_ENGAGEMENT_WEIGHTS })));
leaderboardRouter.put(
  '/engagement-weights',
  requireRole('HEAD_ADMIN', 'ADMIN'),
  ah(async (req, res) => {
    const n = z.coerce.number().min(0).max(100);
    const b = z.object({ completion: n, attempted: n, activeTime: n, inactivityIncidents: n, reviewedViolations: n, warnings: n }).parse(req.body);
    if (Object.values(b).reduce((x, y) => x + y, 0) <= 0) throw bad('At least one weight must be above zero');
    await SystemSetting.updateOne({ key: 'engagementWeights' }, { $set: { value: b } }, { upsert: true });
    await audit(req, 'ENGAGEMENT_WEIGHTS_UPDATED', { meta: b });
    ok(res, { weights: b });
  }),
);

/** Notify students that a leaderboard is ready (called after publishing). */
export function announceLeaderboard(assessmentId: unknown) {
  try { emitStudents(assessmentId, 'leaderboard_published', { assessmentId: String(assessmentId) }); } catch { /* realtime optional */ }
}
