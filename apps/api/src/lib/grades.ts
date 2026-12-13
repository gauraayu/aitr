import { Types } from 'mongoose';
import { Answer, Assessment, Attempt, ProctorEvent, SystemSetting, User } from '../models/index.js';
import { CODE_TYPES } from '../models/question.js';

/* ------------------------------------------------------------------ */
/* Academic grade (from marks only)                                    */
/* ------------------------------------------------------------------ */
export const ACADEMIC_SCALE = [
  { min: 90, grade: 'A+' },
  { min: 80, grade: 'A' },
  { min: 70, grade: 'B' },
  { min: 60, grade: 'C' },
  { min: 50, grade: 'D' },
  { min: 0, grade: 'F' },
];
export const academicGrade = (pct: number | null | undefined) => (pct == null || Number.isNaN(pct) ? null : ACADEMIC_SCALE.find((s) => pct >= s.min)!.grade);

/* ------------------------------------------------------------------ */
/* Engagement grade — always shown next to marks, never mixed in        */
/* ------------------------------------------------------------------ */
export const DEFAULT_ENGAGEMENT_WEIGHTS = { completion: 20, attempted: 25, activeTime: 25, inactivityIncidents: 10, reviewedViolations: 15, warnings: 5 };
export type EngagementWeights = typeof DEFAULT_ENGAGEMENT_WEIGHTS;
export const engagementGrade = (score: number) => (score >= 90 ? 'A+' : score >= 80 ? 'A' : score >= 70 ? 'B' : score >= 60 ? 'C' : 'Requires Review');

export async function getEngagementWeights(): Promise<EngagementWeights> {
  const s: any = await SystemSetting.findOne({ key: 'engagementWeights' }).lean();
  return { ...DEFAULT_ENGAGEMENT_WEIGHTS, ...(s?.value ?? {}) };
}

/**
 * Engagement score for one finished attempt (0–100).
 * Only *reviewed* incidents marked "confirmed violation" count — unreviewed flags, gaze or head alerts never do.
 */
export function engagementFor(a: any, ctx: { attempted: number; totalQuestions: number; confirmedViolations: number }, w: EngagementWeights) {
  const final = ['SUBMITTED', 'AUTO_SUBMITTED'].includes(a.status);
  const c = a.counters ?? {};
  const totalSec = a.startedAt && a.submittedAt ? Math.max(1, (new Date(a.submittedAt).getTime() - new Date(a.startedAt).getTime()) / 1000) : 0;
  const parts = {
    completion: !final ? 0 : a.submitReason === 'STUDENT' || a.submitReason === 'TIME_UP' || a.submitReason === 'EXAM_ENDED' ? 100 : 50,
    attempted: ctx.totalQuestions ? (100 * ctx.attempted) / ctx.totalQuestions : 0,
    activeTime: totalSec ? Math.max(0, 100 * (1 - Math.min(totalSec, c.inactivitySec ?? 0) / totalSec)) : 0,
    inactivityIncidents: Math.max(0, 100 - 20 * (c.inactivityIncidents ?? 0)),
    reviewedViolations: Math.max(0, 100 - 34 * ctx.confirmedViolations),
    warnings: Math.max(0, 100 - 25 * (c.warnings ?? 0)),
  };
  const totalW = Object.values(w).reduce((x, y) => x + y, 0) || 1;
  const score = Math.round(Object.entries(parts).reduce((s, [k, v]) => s + v * ((w as any)[k] ?? 0), 0) / totalW);
  return { score, grade: engagementGrade(score), parts: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, Math.round(v)])), weights: w };
}

/** Engagement for many attempts at once (one round-trip per collection). */
export async function engagementMap(attempts: any[]) {
  if (!attempts.length) return new Map<string, ReturnType<typeof engagementFor>>();
  const ids = attempts.map((a) => a._id);
  const [w, answered, confirmed, assessments] = await Promise.all([
    getEngagementWeights(),
    Answer.aggregate([{ $match: { attemptId: { $in: ids }, value: { $nin: [null, ''] } } }, { $group: { _id: '$attemptId', n: { $sum: 1 } } }]),
    ProctorEvent.aggregate([{ $match: { attemptId: { $in: ids }, reviewStatus: 'CONFIRMED_VIOLATION' } }, { $group: { _id: '$attemptId', n: { $sum: 1 } } }]),
    Assessment.find({ _id: { $in: [...new Set(attempts.map((a) => String(a.assessmentId?._id ?? a.assessmentId)))].map((x) => new Types.ObjectId(x)) } }).select('questions._id').lean(),
  ]);
  const am = new Map(answered.map((x) => [String(x._id), x.n]));
  const cm = new Map(confirmed.map((x) => [String(x._id), x.n]));
  const qm = new Map(assessments.map((x: any) => [String(x._id), x.questions.length]));
  return new Map(attempts.map((a) => [String(a._id), engagementFor(a, { attempted: am.get(String(a._id)) ?? 0, totalQuestions: qm.get(String(a.assessmentId?._id ?? a.assessmentId)) ?? 0, confirmedViolations: cm.get(String(a._id)) ?? 0 }, w)]));
}

/* ------------------------------------------------------------------ */
/* Ranking: equal marks share a rank, next rank skips (1, 1, 3)         */
/* ------------------------------------------------------------------ */
export function rank<T extends { value: number; tieValue?: number }>(rows: T[], tieBreak = false) {
  const sorted = [...rows].sort((a, b) => b.value - a.value || (tieBreak ? (a.tieValue ?? 0) - (b.tieValue ?? 0) : 0));
  let prev: T | null = null;
  let prevRank = 0;
  return sorted.map((r, i) => {
    const same = prev && prev.value === r.value && (!tieBreak || (prev.tieValue ?? 0) === (r.tieValue ?? 0));
    const rk = same ? prevRank : i + 1;
    prev = r;
    prevRank = rk;
    return { ...r, rank: rk };
  });
}

const pct = (score?: number, max?: number) => (max ? Math.round((1000 * (score ?? 0)) / max) / 10 : 0);
const RANKABLE = { status: { $in: ['SUBMITTED', 'AUTO_SUBMITTED'] }, isPreview: false, evalStatus: { $in: ['AUTO_DONE', 'REVIEWED'] } };

/** Assessment-wise leaderboard (Top 3 podium + full ranking). Marks only — flags never change rank. */
export async function assessmentLeaderboard(assessmentId: unknown, opts: { publishedOnly: boolean; viewerId?: string }) {
  const as: any = await Assessment.findById(assessmentId).select('title subject totalMarks leaderboard teacherId classroomId status endedAt questions.type').lean();
  if (!as) return null;
  const f: any = { assessmentId: as._id, ...RANKABLE };
  if (opts.publishedOnly) f.resultPublished = true;
  const attempts: any[] = await Attempt.find(f).populate('studentId', 'name student').lean();
  const pending = await Attempt.countDocuments({ assessmentId: as._id, isPreview: false, status: { $in: ['SUBMITTED', 'AUTO_SUBMITTED'] }, evalStatus: { $in: ['NOT_STARTED', 'NEEDS_MANUAL'] } });
  const tieBreak = !!as.leaderboard?.tieBreakByTime;
  const anonymise = !!as.leaderboard?.anonymise && !!opts.viewerId;
  const ranked = rank(
    attempts.map((a) => ({
      attemptId: String(a._id),
      studentId: String(a.studentId?._id),
      name: a.studentId?.name,
      rollNumber: a.studentId?.student?.rollNumber,
      score: a.score ?? 0,
      maxScore: a.maxScore ?? as.totalMarks ?? 0,
      percentage: pct(a.score, a.maxScore ?? as.totalMarks),
      timeTakenSec: a.startedAt && a.submittedAt ? Math.round((new Date(a.submittedAt).getTime() - new Date(a.startedAt).getTime()) / 1000) : null,
      value: a.score ?? 0,
      tieValue: a.startedAt && a.submittedAt ? new Date(a.submittedAt).getTime() - new Date(a.startedAt).getTime() : Number.MAX_SAFE_INTEGER,
    })),
    tieBreak,
  ).map(({ value, tieValue, ...r }, i) => (anonymise && r.studentId !== opts.viewerId ? { ...r, name: `Student ${i + 1}`, rollNumber: '—', anonymised: true } : { ...r, isMe: r.studentId === opts.viewerId }));
  return {
    assessment: { id: as._id, title: as.title, subject: as.subject, totalMarks: as.totalMarks, status: as.status, endedAt: as.endedAt, coding: as.questions.some((q: any) => CODE_TYPES.includes(q.type)) },
    settings: { enabled: as.leaderboard?.enabled !== false, anonymise: !!as.leaderboard?.anonymise, tieBreakByTime: tieBreak },
    tiePolicy: tieBreak ? 'Equal marks are separated by less time taken; fully equal results share a rank.' : 'Equal marks share the same rank; the next rank is skipped (1, 1, 3).',
    pendingEvaluations: pending,
    podium: ranked.filter((r) => r.rank <= 3),
    ranking: ranked,
  };
}

/**
 * Combined leaderboards (daily / weekly / monthly, optional subject / group / coding filter).
 * Normalised rule: each student's average percentage across the included published attempts;
 * students need at least `minTests` attempts. Coding = marks on coding questions only.
 */
export async function combinedLeaderboard(f: { institutionId: string; from: Date; to: Date; teacherId?: string; classroomIds?: string[]; subject?: string; coding?: boolean; viewerId?: string; minTests?: number }) {
  const asF: any = { institutionId: new Types.ObjectId(f.institutionId), isTemplate: { $ne: true }, 'leaderboard.enabled': { $ne: false } };
  if (f.teacherId) asF.teacherId = new Types.ObjectId(f.teacherId);
  if (f.classroomIds) asF.classroomId = { $in: f.classroomIds.map((x) => new Types.ObjectId(x)) };
  if (f.subject) asF.subject = new RegExp(`^${f.subject.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
  const assessments: any[] = await Assessment.find(asF).select('title subject leaderboard questions.type').lean();
  const codingQ = new Map(assessments.map((a) => [String(a._id), a.questions.map((q: any, i: number) => (CODE_TYPES.includes(q.type) ? i : -1)).filter((i: number) => i >= 0)]));
  const ids = assessments.filter((a) => !f.coding || codingQ.get(String(a._id))!.length).map((a) => a._id);
  const attempts: any[] = await Attempt.find({ assessmentId: { $in: ids }, ...RANKABLE, resultPublished: true, submittedAt: { $gte: f.from, $lt: f.to } }).select('studentId assessmentId score maxScore').lean();
  let perAttempt = attempts.map((a) => ({ studentId: String(a.studentId), pct: pct(a.score, a.maxScore) }));
  if (f.coding && attempts.length) {
    const ans = await Answer.find({ attemptId: { $in: attempts.map((a) => a._id) } }).select('attemptId qIndex marksAwarded maxMarks').lean();
    const byAttempt = new Map<string, { got: number; max: number }>();
    for (const x of ans as any[]) {
      const a = attempts.find((t) => String(t._id) === String(x.attemptId));
      if (!a || !codingQ.get(String(a.assessmentId))!.includes(x.qIndex)) continue;
      const cur = byAttempt.get(String(x.attemptId)) ?? { got: 0, max: 0 };
      cur.got += x.marksAwarded ?? 0;
      cur.max += x.maxMarks ?? 0;
      byAttempt.set(String(x.attemptId), cur);
    }
    perAttempt = attempts.filter((a) => byAttempt.get(String(a._id))?.max).map((a) => ({ studentId: String(a.studentId), pct: pct(byAttempt.get(String(a._id))!.got, byAttempt.get(String(a._id))!.max) }));
  }
  const agg = new Map<string, { sum: number; n: number }>();
  for (const r of perAttempt) {
    const cur = agg.get(r.studentId) ?? { sum: 0, n: 0 };
    cur.sum += r.pct;
    cur.n += 1;
    agg.set(r.studentId, cur);
  }
  const min = f.minTests ?? 1;
  const users = await User.find({ _id: { $in: [...agg.keys()].map((x) => new Types.ObjectId(x)) } }).select('name student').lean();
  const um = new Map(users.map((u: any) => [String(u._id), u]));
  const anonymise = !!f.viewerId && assessments.some((a) => a.leaderboard?.anonymise);
  const ranked = rank([...agg.entries()].filter(([, v]) => v.n >= min).map(([id, v]) => ({ studentId: id, name: (um.get(id) as any)?.name, rollNumber: (um.get(id) as any)?.student?.rollNumber, tests: v.n, averagePercentage: Math.round((10 * v.sum) / v.n) / 10, value: Math.round((10 * v.sum) / v.n) / 10 })))
    .map(({ value, tieValue, ...r }: any, i) => (anonymise && r.studentId !== f.viewerId ? { ...r, name: `Student ${i + 1}`, rollNumber: '—', anonymised: true } : { ...r, isMe: r.studentId === f.viewerId }));
  return { rule: `Average percentage across published ${f.coding ? 'coding-question marks' : 'assessment marks'} in the period (minimum ${min} test${min > 1 ? 's' : ''}). Equal averages share a rank (1, 1, 3).`, podium: ranked.filter((r) => r.rank <= 3), ranking: ranked, assessmentsIncluded: ids.length };
}

export function periodRange(period: string, ref = new Date()) {
  const d = new Date(ref);
  if (period === 'daily') {
    const from = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    return { from, to: new Date(from.getTime() + 864e5) };
  }
  if (period === 'weekly') {
    const day = (d.getDay() + 6) % 7;
    const from = new Date(d.getFullYear(), d.getMonth(), d.getDate() - day);
    return { from, to: new Date(from.getTime() + 7 * 864e5) };
  }
  if (period === 'monthly') return { from: new Date(d.getFullYear(), d.getMonth(), 1), to: new Date(d.getFullYear(), d.getMonth() + 1, 1) };
  return { from: new Date(0), to: new Date(8.64e15) };
}
