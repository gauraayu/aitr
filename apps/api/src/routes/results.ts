import { Router } from 'express';
import { z } from 'zod';
import { academicGrade, engagementMap } from '../lib/grades.js';
import { announceLeaderboard } from './leaderboard.js';
import { Attempt, Answer, CodeRun, User, Enrollment } from '../models/index.js';
import { CODE_TYPES } from '../models/question.js';
import { ah, ok, bad, oid, notFound } from '../lib/http.js';
import { requireRole, audit, STAFF } from '../lib/auth.js';
import { loadAssessmentForStaff, loadAttemptForStaff } from '../lib/access.js';
import { evaluateAttempt } from '../lib/examService.js';
import { renderTemplate } from '../lib/variables.js';
import { notify } from '../lib/notify.js';
import { codeSimilarity } from '../lib/similarity.js';

export const resultsRouter = Router();
resultsRouter.use(requireRole(...STAFF));

const DONE = ['SUBMITTED', 'AUTO_SUBMITTED'];

resultsRouter.get(
  '/assessments/:id',
  ah(async (req, res) => {
    const as = await loadAssessmentForStaff(req, req.params.id, true);
    const attempts = await Attempt.find({ assessmentId: as._id, isPreview: false }).populate('studentId', 'name student').lean();
    const done = attempts.filter((a: any) => DONE.includes(a.status));
    const answers = await Answer.find({ assessmentId: as._id, attemptId: { $in: done.map((a) => a._id) } }).lean();
    const pct = (a: any) => (a.maxScore ? (a.score / a.maxScore) * 100 : 0);
    const scores = done.map((a: any) => a.score ?? 0);
    const questionStats = as.questions.map((q: any, i: number) => {
      const qa = answers.filter((x: any) => x.qIndex === i);
      const attempted = qa.filter((x: any) => x.value !== undefined && x.value !== null && x.value !== '').length;
      const correct = qa.filter((x: any) => x.isCorrect).length;
      const avgTime = qa.length ? qa.reduce((t: number, x: any) => t + (x.timeSpentSec ?? 0), 0) / qa.length : 0;
      const avgMarks = qa.length ? qa.reduce((t: number, x: any) => t + (x.marksAwarded ?? 0), 0) / qa.length : 0;
      const tc = qa.filter((x: any) => x.evalDetail?.total);
      return {
        qIndex: i,
        title: q.title,
        type: q.type,
        topic: q.topic,
        difficulty: q.difficulty,
        marks: q.marks,
        attempted,
        skipped: done.length - attempted,
        correct,
        correctRate: done.length ? Math.round((correct / done.length) * 1000) / 10 : 0,
        skipRate: done.length ? Math.round(((done.length - attempted) / done.length) * 1000) / 10 : 0,
        averageMarks: Math.round(avgMarks * 100) / 100,
        averageTimeSec: Math.round(avgTime),
        testCasePassRate: tc.length ? Math.round((tc.reduce((t: number, x: any) => t + x.evalDetail.passed, 0) / tc.reduce((t: number, x: any) => t + x.evalDetail.total, 0)) * 1000) / 10 : undefined,
        pendingManual: qa.filter((x: any) => x.needsManual && !x.manualOverride?.at).length,
      };
    });
    const supportThreshold = as.passMarks ?? (as.totalMarks ?? 0) * 0.4;
    const eng = await engagementMap(done);
    ok(res, {
      assessment: { id: as._id, title: as.title, status: as.status, totalMarks: as.totalMarks, passMarks: as.passMarks, resultMode: as.resultMode, questions: as.questions.length },
      summary: {
        totalSubmissions: done.length,
        autoSubmitted: done.filter((a: any) => a.status === 'AUTO_SUBMITTED').length,
        pendingEvaluations: done.filter((a: any) => a.evalStatus === 'NEEDS_MANUAL').length,
        autoEvaluated: done.filter((a: any) => a.evalStatus === 'AUTO_DONE').length,
        reviewed: done.filter((a: any) => a.evalStatus === 'REVIEWED').length,
        published: done.filter((a: any) => a.resultPublished).length,
        highest: scores.length ? Math.max(...scores) : null,
        lowest: scores.length ? Math.min(...scores) : null,
        average: scores.length ? Math.round((scores.reduce((x, y) => x + y, 0) / scores.length) * 100) / 100 : null,
        averagePct: done.length ? Math.round((done.reduce((t, a) => t + pct(a), 0) / done.length) * 10) / 10 : null,
        passPercentage: as.passMarks != null && done.length ? Math.round((done.filter((a: any) => (a.score ?? 0) >= as.passMarks).length / done.length) * 1000) / 10 : null,
      },
      questionStats,
      rows: attempts.map((a: any) => ({
        attemptId: a._id,
        studentId: a.studentId?._id,
        name: a.studentId?.name,
        rollNumber: a.studentId?.student?.rollNumber,
        status: a.status,
        submitReason: a.submitReason,
        submittedAt: a.submittedAt,
        score: a.score,
        maxScore: a.maxScore,
        pct: a.maxScore ? Math.round(pct(a) * 10) / 10 : null,
        evalStatus: a.evalStatus,
        resultPublished: a.resultPublished,
        flags: a.counters?.flags ?? 0,
        academicGrade: DONE.includes(a.status) && a.maxScore ? academicGrade(pct(a)) : null,
        engagement: eng.get(String(a._id)) ? { score: eng.get(String(a._id))!.score, grade: eng.get(String(a._id))!.grade } : null,
        needsSupport: DONE.includes(a.status) && (a.score ?? 0) < supportThreshold,
      })),
    });
  }),
);

/** Full review of one attempt — includes correct answers (staff only). */
resultsRouter.get(
  '/attempts/:id',
  ah(async (req, res) => {
    const { attempt: a, assessment: as } = await loadAttemptForStaff(req, req.params.id);
    const full: any = await Attempt.findById(a._id).select('+variantAnswers').lean();
    const [student, answers, runs] = await Promise.all([
      User.findById(a.studentId).select('name student email').lean(),
      Answer.find({ attemptId: a._id }).lean(),
      CodeRun.find({ attemptId: a._id }).sort({ createdAt: -1 }).limit(100).lean(),
    ]);
    ok(res, {
      student,
      attempt: { id: a._id, status: a.status, submitReason: a.submitReason, submittedAt: a.submittedAt, score: a.score, maxScore: a.maxScore, evalStatus: a.evalStatus, resultPublished: a.resultPublished, teacherFeedback: a.teacherFeedback, counters: a.counters, reopenHistory: a.reopenHistory },
      assessment: { id: as._id, title: as.title, totalMarks: as.totalMarks },
      questions: as.questions.map((q: any, i: number) => {
        const ans: any = answers.find((x: any) => x.qIndex === i);
        const values = full.variants?.[i]?.values ?? {};
        return {
          qIndex: i,
          type: q.type,
          title: renderTemplate(q.title, values),
          body: renderTemplate(q.body ?? '', values),
          imageUrl: q.imageUrl,
          marks: q.marks,
          variables: q.dynamic?.enabled ? values : undefined,
          correctAnswer: q.dynamic?.enabled ? full.variantAnswers?.[i] : q.answer?.value,
          answerConfig: q.answer,
          testCases: CODE_TYPES.includes(q.type) ? q.coding?.testCases : undefined,
          answer: ans?.value ?? null,
          marksAwarded: ans?.marksAwarded ?? 0,
          isCorrect: ans?.isCorrect,
          needsManual: ans?.needsManual,
          autoEvaluated: ans?.autoEvaluated,
          evalDetail: ans?.evalDetail,
          feedback: ans?.feedback,
          manualOverride: ans?.manualOverride,
          timeSpentSec: ans?.timeSpentSec ?? 0,
          codeRuns: runs.filter((r: any) => r.qIndex === i).slice(0, 10),
        };
      }),
    });
  }),
);

resultsRouter.patch(
  '/attempts/:id/answers/:qIndex',
  ah(async (req, res) => {
    const { attempt: a, assessment: as } = await loadAttemptForStaff(req, req.params.id);
    if (!DONE.includes(a.status)) throw bad('Attempt is not submitted yet');
    const qIndex = Number(req.params.qIndex);
    const q = as.questions[qIndex];
    if (!q) throw notFound('Question');
    const b = z.object({ marks: z.coerce.number().min(0), feedback: z.string().max(3000).optional(), reason: z.string().max(300).optional() }).parse(req.body);
    if (b.marks > q.marks) throw bad(`Marks cannot exceed ${q.marks}`);
    const ans: any = (await Answer.findOne({ attemptId: a._id, qIndex })) ?? new Answer({ attemptId: a._id, assessmentId: a.assessmentId, studentId: a.studentId, qIndex });
    ans.manualOverride = { by: req.user!.id, at: new Date(), from: ans.marksAwarded ?? 0, to: b.marks, reason: b.reason };
    ans.marksAwarded = b.marks;
    ans.maxMarks = q.marks;
    ans.needsManual = false;
    ans.isCorrect = b.marks >= q.marks ? true : b.marks > 0 ? null : false;
    if (b.feedback !== undefined) ans.feedback = b.feedback;
    await ans.save();
    const fresh: any = await evaluateAttempt(a._id, { onlyQIndex: -1 });
    await audit(req, 'MARKS_UPDATED', { targetType: 'Attempt', targetId: a._id, reason: b.reason, meta: { qIndex, from: ans.manualOverride.from, to: b.marks } });
    ok(res, { score: fresh.score, evalStatus: fresh.evalStatus });
  }),
);

resultsRouter.post(
  '/attempts/:id/review',
  ah(async (req, res) => {
    const { attempt: a } = await loadAttemptForStaff(req, req.params.id);
    const b = z.object({ feedback: z.string().max(3000).optional(), approve: z.boolean().default(true) }).parse(req.body);
    const pending = await Answer.exists({ attemptId: a._id, needsManual: true, 'manualOverride.at': { $exists: false } });
    if (b.approve && pending) throw bad('Some answers still need manual marks');
    if (b.feedback !== undefined) a.teacherFeedback = b.feedback;
    if (b.approve) a.evalStatus = 'REVIEWED';
    await a.save();
    ok(res, { evalStatus: a.evalStatus });
  }),
);

resultsRouter.post(
  '/attempts/:id/reevaluate',
  ah(async (req, res) => {
    const { attempt: a } = await loadAttemptForStaff(req, req.params.id);
    if (!DONE.includes(a.status)) throw bad('Attempt is not submitted');
    const r: any = await evaluateAttempt(a._id);
    await audit(req, 'ATTEMPT_REEVALUATED', { targetType: 'Attempt', targetId: a._id });
    ok(res, { score: r.score, evalStatus: r.evalStatus });
  }),
);

resultsRouter.post(
  '/assessments/:id/publish',
  ah(async (req, res) => {
    const as = await loadAssessmentForStaff(req, req.params.id, true);
    const b = z.object({ attemptIds: z.array(z.string()).optional(), publish: z.boolean().default(true), includeUnreviewed: z.boolean().default(false) }).parse(req.body);
    const f: any = { assessmentId: as._id, isPreview: false, status: { $in: DONE } };
    if (b.attemptIds?.length) f._id = { $in: b.attemptIds.map((x) => oid(x)) };
    if (b.publish) {
      const blocked = await Attempt.countDocuments({ ...f, evalStatus: 'NEEDS_MANUAL' });
      f.evalStatus = b.includeUnreviewed ? { $in: ['AUTO_DONE', 'REVIEWED'] } : as.resultMode === 'AFTER_REVIEW' ? 'REVIEWED' : { $in: ['AUTO_DONE', 'REVIEWED'] };
      const targets = await Attempt.find({ ...f, resultPublished: false }).select('studentId').lean();
      await Attempt.updateMany({ _id: { $in: targets.map((t) => t._id) } }, { $set: { resultPublished: true, publishedAt: new Date() } });
      for (const t of targets) await notify(t.studentId, { type: 'RESULT', title: `Result published: ${as.title}`, link: `/student/results/${t._id}` });
      await audit(req, 'RESULTS_PUBLISHED', { targetType: 'Assessment', targetId: as._id, meta: { count: targets.length } });
      if (targets.length) announceLeaderboard(as._id);
      return ok(res, { published: targets.length, blockedNeedsManual: blocked });
    }
    const r = await Attempt.updateMany(f, { $set: { resultPublished: false } });
    await audit(req, 'RESULTS_WITHHELD', { targetType: 'Assessment', targetId: as._id, meta: { count: r.modifiedCount } });
    ok(res, { withheld: r.modifiedCount });
  }),
);

/** Code similarity for teacher review — never an automatic plagiarism verdict. */
resultsRouter.get(
  '/assessments/:id/similarity',
  ah(async (req, res) => {
    const as = await loadAssessmentForStaff(req, req.params.id, true);
    const qIndex = Number(req.query.qIndex ?? as.questions.findIndex((q: any) => CODE_TYPES.includes(q.type)));
    if (qIndex < 0 || !CODE_TYPES.includes(as.questions[qIndex]?.type)) throw bad('Choose a coding question');
    const answers = await Answer.find({ assessmentId: as._id, qIndex, 'value.source': { $exists: true } }).populate('studentId', 'name student').lean();
    const pairs: any[] = [];
    for (let i = 0; i < answers.length; i++)
      for (let j = i + 1; j < answers.length; j++) {
        const A: any = answers[i], B: any = answers[j];
        if (A.value.language !== B.value.language) continue;
        const s = codeSimilarity(A.value.source, B.value.source);
        if (s.score >= Number(req.query.min ?? 0.6)) pairs.push({ a: { name: A.studentId?.name, roll: A.studentId?.student?.rollNumber, attemptId: A.attemptId }, b: { name: B.studentId?.name, roll: B.studentId?.student?.rollNumber, attemptId: B.attemptId }, similarityPct: Math.round(s.score * 1000) / 10, matchingLines: s.matchingLines.slice(0, 20) });
      }
    pairs.sort((x, y) => y.similarityPct - x.similarityPct);
    ok(res, { qIndex, pairs: pairs.slice(0, 200), note: 'Similarity is an indicator for teacher review only, not proof of plagiarism.' });
  }),
);

export { Enrollment };
