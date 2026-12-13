import mongoose from 'mongoose';
import { Assessment, Attempt, Answer, ProctorEvent, User, Classroom, Enrollment } from '../models/index.js';
import { resolvePeriod, type ReportDoc, type Column } from './reportData.js';
import { academicGrade, engagementGrade, engagementMap, assessmentLeaderboard } from './grades.js';

/* Extra reports for the master spec: consolidated monthly student report (across teachers and subjects),
   leaderboard report, and academic + engagement grade report. Every number comes from stored records. */

const DONE = ['SUBMITTED', 'AUTO_SUBMITTED'];
const r1 = (x: number) => Math.round(x * 10) / 10;
const pctOf = (a: any) => (a.maxScore ? (100 * (a.score ?? 0)) / a.maxScore : 0);
const mins = (s: number) => (s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`);
const day = (d?: Date | string | null) => (d ? new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' }) : '—');
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/**
 * Consolidated student report for one permanent student identity (by enrollment number), across every teacher and subject
 * the viewer is allowed to see. `teacherId` limits it to one teacher's assessments; `publishedOnly` is used for the student's own copy.
 */
export async function consolidatedStudentReport(studentId: string, period: string, from?: string, to?: string, opts: { teacherId?: string; subject?: string; classroomId?: string; publishedOnly?: boolean } = {}): Promise<ReportDoc> {
  const { start, end, label } = resolvePeriod(period, from, to);
  const student: any = await User.findById(studentId).select('name email student').lean();
  if (!student) throw new Error('Student not found');
  const asF: any = {};
  if (opts.teacherId) asF.teacherId = new mongoose.Types.ObjectId(opts.teacherId);
  if (opts.subject) asF.subject = opts.subject;
  if (opts.classroomId) asF.classroomId = new mongoose.Types.ObjectId(opts.classroomId);
  const scopeIds = Object.keys(asF).length ? (await Assessment.find(asF).select('_id').lean()).map((a) => a._id) : null;
  const atF: any = { studentId: student._id, isPreview: false, status: { $in: DONE }, submittedAt: { $gte: start, $lte: end } };
  if (scopeIds) atF.assessmentId = { $in: scopeIds };
  if (opts.publishedOnly) atF.resultPublished = true;
  const attempts: any[] = await Attempt.find(atF).populate({ path: 'assessmentId', select: 'title subject teacherId classroomId questions.title questions.marks totalMarks endedAt', populate: { path: 'teacherId', select: 'name' } }).sort({ submittedAt: 1 }).lean();

  // assessments the student was eligible for in the period (their groups) — for attendance
  const groups = (await Enrollment.find({ studentId: student._id }).select('classroomId').lean()).map((e) => e.classroomId);
  const eligF: any = { classroomId: { $in: groups }, isTemplate: { $ne: true }, status: { $in: ['LIVE', 'PAUSED', 'ENDED'] }, $or: [{ startedAt: { $gte: start, $lte: end } }, { endedAt: { $gte: start, $lte: end } }] };
  if (scopeIds) eligF._id = { $in: scopeIds };
  const eligible = await Assessment.countDocuments(eligF);

  const eng = await engagementMap(attempts);
  const ids = attempts.map((a) => a._id);
  const [answers, flagsReviewed] = await Promise.all([
    Answer.find({ attemptId: { $in: ids } }).select('attemptId qIndex marksAwarded maxMarks timeSpentSec inactiveSec').lean(),
    ProctorEvent.countDocuments({ attemptId: { $in: ids }, isFlag: true, reviewStatus: { $nin: [null, 'PENDING_REVIEW'] } }),
  ]);
  const sumC = (k: string) => attempts.reduce((t, a) => t + (a.counters?.[k] ?? 0), 0);
  const pcts = attempts.map(pctOf);

  // achievements: top-3 finishes in published assessment leaderboards
  let podiums = 0;
  for (const a of attempts.filter((x) => x.resultPublished).slice(-40)) {
    const lb = await assessmentLeaderboard(a.assessmentId._id, { publishedOnly: true });
    const me = lb?.ranking.find((r) => r.studentId === String(student._id));
    if (me && me.rank <= 3) podiums++;
  }

  const bySubject = new Map<string, any[]>();
  for (const a of attempts) {
    const key = `${a.assessmentId?.subject ?? 'Other'}|${a.assessmentId?.teacherId?.name ?? '—'}`;
    bySubject.set(key, [...(bySubject.get(key) ?? []), a]);
  }
  const subjectRows = [...bySubject.entries()].map(([k, list]) => {
    const [subject, teacher] = k.split('|');
    const p = avg(list.map(pctOf))!;
    const e = avg(list.map((a) => eng.get(String(a._id))?.score ?? 0))!;
    return { subject, teacher, tests: list.length, average: `${r1(p)}%`, academicGrade: academicGrade(p), engagementGrade: engagementGrade(e) };
  });
  const historyRows = attempts.map((a) => ({
    date: day(a.submittedAt),
    assessment: a.assessmentId?.title,
    subject: a.assessmentId?.subject ?? '',
    teacher: a.assessmentId?.teacherId?.name ?? '',
    marks: `${a.score ?? 0} / ${a.maxScore ?? 0}`,
    pct: `${r1(pctOf(a))}%`,
    academicGrade: academicGrade(pctOf(a)),
    engagementGrade: eng.get(String(a._id))?.grade ?? '—',
    inactivity: mins(a.counters?.inactivitySec ?? 0),
    tab: a.counters?.tabSwitches ?? 0,
    fs: a.counters?.fullscreenExits ?? 0,
    clip: a.counters?.clipboard ?? 0,
    warnings: a.counters?.warnings ?? 0,
    auto: a.status === 'AUTO_SUBMITTED' ? 'Yes' : 'No',
    feedback: a.teacherFeedback ?? '',
  }));
  const qRows = answers.map((x: any) => {
    const a = attempts.find((t) => String(t._id) === String(x.attemptId));
    return { assessment: a?.assessmentId?.title, question: `Q${x.qIndex + 1}`, marks: `${x.marksAwarded ?? 0} / ${x.maxMarks ?? a?.assessmentId?.questions?.[x.qIndex]?.marks ?? 0}`, time: mins(x.timeSpentSec ?? 0), inactivity: mins(x.inactiveSec ?? 0) };
  });
  const overallAvg = avg(pcts);
  const overallEng = avg(attempts.map((a) => eng.get(String(a._id))?.score ?? 0));
  const H: Column[] = [
    { key: 'date', label: 'Date', width: 60 }, { key: 'assessment', label: 'Assessment', width: 110 }, { key: 'subject', label: 'Subject', width: 70 }, { key: 'teacher', label: 'Teacher', width: 70 },
    { key: 'marks', label: 'Marks', align: 'right' }, { key: 'pct', label: '%', align: 'right' }, { key: 'academicGrade', label: 'Acad.' }, { key: 'engagementGrade', label: 'Engag.' },
    { key: 'inactivity', label: 'Inactivity' }, { key: 'tab', label: 'Tab', align: 'right' }, { key: 'fs', label: 'FS', align: 'right' }, { key: 'clip', label: 'Paste', align: 'right' }, { key: 'warnings', label: 'Warn', align: 'right' }, { key: 'auto', label: 'Auto-sub' }, { key: 'feedback', label: 'Teacher feedback', width: 120 },
  ];
  return {
    title: 'Consolidated Monthly Student Report',
    subtitle: `${student.name} · ${label}`,
    meta: [
      { label: 'Student', value: student.name },
      { label: 'Enrollment No.', value: student.student?.enrollmentNumber ?? '—' },
      { label: 'Roll No.', value: student.student?.rollNumber ?? '—' },
      { label: 'Course / Branch', value: [student.student?.course, student.student?.branch].filter(Boolean).join(' / ') || '—' },
      { label: 'Year / Sem / Section', value: [student.student?.academicYear, student.student?.semester ? `Sem ${student.student.semester}` : null, student.student?.section].filter(Boolean).join(' / ') || '—' },
      { label: 'Period', value: label },
      { label: 'Scope', value: opts.teacherId ? 'Assessments of this teacher only' : 'All authorised teachers and subjects' },
    ],
    summary: [
      { label: 'Assessments (eligible)', value: eligible },
      { label: 'Assessments attended', value: attempts.length },
      { label: 'Average percentage', value: overallAvg == null ? '—' : `${r1(overallAvg)}%` },
      { label: 'Highest', value: pcts.length ? `${r1(Math.max(...pcts))}%` : '—' },
      { label: 'Lowest', value: pcts.length ? `${r1(Math.min(...pcts))}%` : '—' },
      { label: 'Academic grade', value: academicGrade(overallAvg) ?? '—' },
      { label: 'Engagement grade', value: overallEng == null ? '—' : engagementGrade(overallEng) },
      { label: 'Total inactivity', value: mins(sumC('inactivitySec')) },
      { label: 'Inactivity incidents', value: sumC('inactivityIncidents') },
      { label: 'Tab switches', value: sumC('tabSwitches') },
      { label: 'Full-screen violations', value: sumC('fullscreenExits') },
      { label: 'Copy-paste attempts', value: sumC('clipboard') },
      { label: 'Reviewed flags', value: flagsReviewed },
      { label: 'Camera alerts', value: sumC('cameraAlerts') + sumC('faceMissing') + sumC('multipleFaces') },
      { label: 'Warnings', value: sumC('warnings') },
      { label: 'Auto-submitted', value: attempts.filter((a) => a.status === 'AUTO_SUBMITTED').length },
      { label: 'Top-3 finishes', value: podiums },
    ],
    charts: [
      { title: 'Subject-wise average (%)', unit: '%', data: subjectRows.map((r) => ({ label: r.subject, value: parseFloat(r.average) })) },
      { title: 'Percentage per assessment (trend)', unit: '%', data: attempts.map((a) => ({ label: a.assessmentId?.title?.slice(0, 18) ?? '', value: r1(pctOf(a)) })) },
    ],
    tables: [
      { name: 'Summary', title: 'Subject-wise performance', columns: [{ key: 'subject', label: 'Subject', width: 120 }, { key: 'teacher', label: 'Teacher', width: 110 }, { key: 'tests', label: 'Tests', align: 'right' }, { key: 'average', label: 'Avg. Marks', align: 'right' }, { key: 'academicGrade', label: 'Academic' }, { key: 'engagementGrade', label: 'Engagement' }], rows: subjectRows },
      { name: 'Assessment History', title: 'Marks per assessment', columns: H, rows: historyRows },
      { name: 'Question Time', title: 'Marks and time per question', columns: [{ key: 'assessment', label: 'Assessment', width: 160 }, { key: 'question', label: 'Question' }, { key: 'marks', label: 'Marks', align: 'right' }, { key: 'time', label: 'Time spent' }, { key: 'inactivity', label: 'Inactivity' }], rows: qRows },
    ],
  };
}

/** Assessment leaderboard report (Top 3 + full ranking). Marks only — flags never change rank. */
export async function leaderboardReport(assessmentId: string): Promise<ReportDoc> {
  const lb = await assessmentLeaderboard(assessmentId, { publishedOnly: false });
  if (!lb) throw new Error('Assessment not found');
  const as: any = await Assessment.findById(assessmentId).populate('classroomId', 'name').populate('teacherId', 'name').lean();
  return {
    title: 'Leaderboard Report',
    subtitle: lb.assessment.title,
    meta: [
      { label: 'Assessment', value: lb.assessment.title },
      { label: 'Academic group', value: as?.classroomId?.name ?? '—' },
      { label: 'Teacher', value: as?.teacherId?.name ?? '—' },
      { label: 'Tie policy', value: lb.tiePolicy },
      { label: 'Ranked on', value: 'Evaluated marks only. Monitoring flags never change rank.' },
    ],
    summary: [
      { label: 'Ranked students', value: lb.ranking.length },
      { label: 'Pending evaluations (not ranked)', value: lb.pendingEvaluations },
      { label: 'Top score', value: lb.ranking[0] ? `${lb.ranking[0].score} / ${lb.ranking[0].maxScore}` : '—' },
    ],
    charts: [{ title: 'Top 10 (percentage)', unit: '%', data: lb.ranking.slice(0, 10).map((r) => ({ label: r.name, value: r.percentage })) }],
    tables: [{ name: 'Ranking', title: 'Full ranking', columns: [{ key: 'rank', label: 'Rank', align: 'right' }, { key: 'name', label: 'Student', width: 140 }, { key: 'rollNumber', label: 'Roll No.' }, { key: 'score', label: 'Score', align: 'right' }, { key: 'maxScore', label: 'Max', align: 'right' }, { key: 'percentage', label: '%', align: 'right' }, { key: 'time', label: 'Time taken' }], rows: lb.ranking.map((r) => ({ ...r, time: r.timeTakenSec != null ? mins(r.timeTakenSec) : '—' })) }],
  };
}

/** Academic + engagement grade report for one academic group and period. */
export async function gradeReport(classroomId: string, period: string, from?: string, to?: string): Promise<ReportDoc> {
  const { start, end, label } = resolvePeriod(period, from, to);
  const c: any = await Classroom.findById(classroomId).lean();
  const students: any[] = await User.find({ _id: { $in: (await Enrollment.find({ classroomId }).select('studentId').lean()).map((e) => e.studentId) } }).select('name student').sort({ 'student.rollNumber': 1 }).lean();
  const asIds = (await Assessment.find({ classroomId }).select('_id').lean()).map((a) => a._id);
  const attempts: any[] = await Attempt.find({ assessmentId: { $in: asIds }, isPreview: false, status: { $in: DONE }, submittedAt: { $gte: start, $lte: end } }).lean();
  const eng = await engagementMap(attempts);
  const rows = students.map((s) => {
    const mine = attempts.filter((a) => String(a.studentId) === String(s._id));
    const p = avg(mine.map(pctOf));
    const e = avg(mine.map((a) => eng.get(String(a._id))?.score ?? 0));
    const trend = mine.sort((x, y) => new Date(x.submittedAt).getTime() - new Date(y.submittedAt).getTime()).map((a) => eng.get(String(a._id))?.grade ?? '—').join(' → ');
    return { name: s.name, rollNumber: s.student?.rollNumber ?? '', tests: mine.length, average: p == null ? '—' : `${r1(p)}%`, academicGrade: academicGrade(p) ?? '—', engagementScore: e == null ? '—' : Math.round(e), engagementGrade: e == null ? '—' : engagementGrade(e), trend: trend || '—' };
  });
  const dist = (key: 'academicGrade' | 'engagementGrade', grades: string[]) => grades.map((g) => ({ label: g, value: rows.filter((r) => r[key] === g).length }));
  return {
    title: 'Academic & Engagement Grade Report',
    subtitle: `${c?.name ?? ''} · ${label}`,
    meta: [
      { label: 'Academic group', value: c?.name ?? '—' },
      { label: 'Subject', value: c?.subject ?? '—' },
      { label: 'Period', value: label },
      { label: 'Note', value: 'Engagement grade is shown next to marks and never changes marks or rank. Only reviewed, confirmed violations count.' },
    ],
    summary: [
      { label: 'Eligible students', value: students.length },
      { label: 'Students with attempts', value: rows.filter((r) => r.tests > 0).length },
      { label: 'Submissions in period', value: attempts.length },
    ],
    charts: [
      { title: 'Academic grade distribution', data: dist('academicGrade', ['A+', 'A', 'B', 'C', 'D', 'F']) },
      { title: 'Engagement grade distribution', data: dist('engagementGrade', ['A+', 'A', 'B', 'C', 'Requires Review']) },
    ],
    tables: [{ name: 'Grades', title: 'Student-wise grades', columns: [{ key: 'name', label: 'Student', width: 130 }, { key: 'rollNumber', label: 'Roll No.' }, { key: 'tests', label: 'Tests', align: 'right' }, { key: 'average', label: 'Avg. Marks', align: 'right' }, { key: 'academicGrade', label: 'Academic' }, { key: 'engagementScore', label: 'Engagement score', align: 'right' }, { key: 'engagementGrade', label: 'Engagement' }, { key: 'trend', label: 'Engagement trend', width: 150 }], rows }],
  };
}
