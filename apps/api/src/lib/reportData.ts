import mongoose from 'mongoose';
import { Classroom, ClassSession, Assessment, Attempt, Answer, ProctorEvent, User, Enrollment, Department } from '../models/index.js';
import { renderTemplate } from './variables.js';

export interface Column { key: string; label: string; width?: number; align?: 'left' | 'right' }
export interface Table { name: string; title?: string; columns: Column[]; rows: Record<string, any>[] }
export interface ReportDoc {
  title: string;
  subtitle?: string;
  meta: { label: string; value: string }[];
  summary: { label: string; value: string | number }[];
  charts: { title: string; data: { label: string; value: number }[]; unit?: string }[];
  tables: Table[];
  demo?: boolean;
}

const DONE = ['SUBMITTED', 'AUTO_SUBMITTED'];
const fmtDate = (d?: Date | string | null) => (d ? new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const fmtDay = (d: Date) => d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' });
const mins = (s: number) => (s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`);
const pctOf = (a: any) => (a.maxScore ? (a.score / a.maxScore) * 100 : 0);
const r1 = (x: number) => Math.round(x * 10) / 10;

export function resolvePeriod(period: string, from?: string, to?: string) {
  const end = to ? new Date(to) : new Date();
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) end.setHours(23, 59, 59, 999);
  let start: Date;
  const base = from ? new Date(from) : new Date(end);
  switch (period) {
    case 'daily':
      start = new Date(base); start.setHours(0, 0, 0, 0);
      return { start, end: new Date(start.getTime() + 86400000 - 1), label: `Daily — ${fmtDay(start)}` };
    case 'weekly':
      start = from ? new Date(from) : new Date(end.getTime() - 7 * 86400000 + 1);
      start.setHours(0, 0, 0, 0);
      return { start, end: from ? new Date(start.getTime() + 7 * 86400000 - 1) : end, label: `Weekly — ${fmtDay(start)} to ${fmtDay(from ? new Date(start.getTime() + 7 * 86400000 - 1) : end)}` };
    case 'monthly':
      start = from ? new Date(from) : new Date(end.getFullYear(), end.getMonth(), 1);
      start.setHours(0, 0, 0, 0);
      { const e = from ? new Date(start.getFullYear(), start.getMonth() + 1, 0, 23, 59, 59) : end; return { start, end: e, label: `Monthly — ${start.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}` }; }
    case 'semester':
      start = from ? new Date(from) : new Date(end.getTime() - 183 * 86400000);
      return { start, end, label: `Semester — ${fmtDay(start)} to ${fmtDay(end)}` };
    default:
      start = from ? new Date(from) : new Date(end.getTime() - 30 * 86400000);
      return { start, end, label: `${fmtDay(start)} to ${fmtDay(end)}` };
  }
}

function studentRows(students: any[], attempts: any[], assessmentsAssigned: number, warningsBy: Map<string, number>) {
  return students.map((s: any) => {
    const mine = attempts.filter((a) => String(a.studentId) === String(s._id));
    const done = mine.filter((a) => DONE.includes(a.status));
    const sum = (k: string) => mine.reduce((t, a) => t + (a.counters?.[k] ?? 0), 0);
    return {
      name: s.name,
      rollNumber: s.student?.rollNumber ?? '',
      testsAssigned: assessmentsAssigned,
      testsAttended: done.length,
      averageMarks: done.length ? `${r1(done.reduce((t, a) => t + pctOf(a), 0) / done.length)}%` : '—',
      totalInactivity: mins(sum('inactivitySec')),
      inactivitySec: sum('inactivitySec'),
      inactivityIncidents: sum('inactivityIncidents'),
      tabSwitches: sum('tabSwitches'),
      fullscreenExits: sum('fullscreenExits'),
      headMovement: sum('headMovement'),
      lookingAwaySec: sum('lookingAwaySec'),
      cameraAlerts: sum('cameraAlerts') + sum('faceMissing') + sum('multipleFaces'),
      clipboard: sum('clipboard'),
      flags: sum('flags'),
      warnings: warningsBy.get(String(s._id)) ?? 0,
      autoSubmissions: done.filter((a) => a.status === 'AUTO_SUBMITTED').length,
    };
  });
}

const STUDENT_COLS: Column[] = [
  { key: 'name', label: 'Student Name', width: 110 },
  { key: 'rollNumber', label: 'Roll No.', width: 75 },
  { key: 'testsAssigned', label: 'Assigned', align: 'right' },
  { key: 'testsAttended', label: 'Attended', align: 'right' },
  { key: 'averageMarks', label: 'Avg Marks', align: 'right' },
  { key: 'totalInactivity', label: 'Inactivity', width: 60 },
  { key: 'tabSwitches', label: 'Tab Sw.', align: 'right' },
  { key: 'fullscreenExits', label: 'FS Exits', align: 'right' },
  { key: 'headMovement', label: 'Head Mv.', align: 'right' },
  { key: 'lookingAwaySec', label: 'Look-away s', align: 'right' },
  { key: 'cameraAlerts', label: 'Camera', align: 'right' },
  { key: 'clipboard', label: 'Copy/Paste', align: 'right' },
  { key: 'flags', label: 'Flags', align: 'right' },
  { key: 'warnings', label: 'Warnings', align: 'right' },
  { key: 'autoSubmissions', label: 'Auto-Sub.', align: 'right' },
];

const EVENT_COLS: Column[] = [
  { key: 'at', label: 'Time', width: 95 },
  { key: 'student', label: 'Student', width: 100 },
  { key: 'roll', label: 'Roll No.', width: 70 },
  { key: 'assessment', label: 'Assessment', width: 100 },
  { key: 'type', label: 'Type', width: 80 },
  { key: 'message', label: 'Details', width: 170 },
  { key: 'duration', label: 'Duration' },
  { key: 'severity', label: 'Severity' },
  { key: 'review', label: 'Review' },
];

function eventRows(events: any[]) {
  return events.map((e) => ({
    at: fmtDate(e.at),
    student: e.studentId?.name ?? '',
    roll: e.studentId?.student?.rollNumber ?? '',
    assessment: e.assessmentId?.title ?? '',
    type: e.type,
    message: e.message,
    duration: e.durationSec != null ? `${e.durationSec} s` : '',
    severity: e.severity,
    review: e.reviewStatus ?? '',
  }));
}

/* ------------------------------------------------------------------ */
/* Classroom report: daily / weekly / monthly / semester / custom      */
/* ------------------------------------------------------------------ */
export async function classroomReport(classroomId: string, period: string, from?: string, to?: string, focus?: string): Promise<ReportDoc> {
  const cls: any = await Classroom.findById(classroomId).populate('teacherId', 'name').populate('departmentId', 'name').lean();
  const { start, end, label } = resolvePeriod(period, from, to);
  const [sessions, assessments, enr] = await Promise.all([
    ClassSession.find({ classroomId: cls._id, startedAt: { $gte: start, $lte: end } }).sort({ startedAt: 1 }).lean(),
    Assessment.find({ classroomId: cls._id, isTemplate: false, status: { $nin: ['DRAFT', 'CANCELLED'] }, $or: [{ startedAt: { $gte: start, $lte: end } }, { publishedAt: { $gte: start, $lte: end } }] }).sort({ startedAt: 1 }).lean(),
    Enrollment.find({ classroomId: cls._id }).populate('studentId', 'name student').lean(),
  ]);
  const students = enr.map((e: any) => e.studentId).filter(Boolean).sort((a: any, b: any) => String(a.student?.rollNumber).localeCompare(String(b.student?.rollNumber)));
  const asIds = assessments.map((a) => a._id);
  const [attempts, events, prev] = await Promise.all([
    Attempt.find({ assessmentId: { $in: asIds }, isPreview: false }).lean(),
    ProctorEvent.find({ assessmentId: { $in: asIds } }).sort({ at: 1 }).populate('studentId', 'name student').populate('assessmentId', 'title').lean(),
    // previous equal-length window for comparison
    Attempt.aggregate([
      { $match: { classroomId: cls._id, isPreview: false, status: { $in: DONE }, submittedAt: { $gte: new Date(start.getTime() - (end.getTime() - start.getTime())), $lt: start } } },
      { $group: { _id: null, n: { $sum: 1 }, avg: { $avg: { $cond: [{ $gt: ['$maxScore', 0] }, { $multiply: [{ $divide: ['$score', '$maxScore'] }, 100] }, null] } } } },
    ]),
  ]);
  const done = attempts.filter((a: any) => DONE.includes(a.status));
  const flags = events.filter((e: any) => e.isFlag);
  const warningsBy = new Map<string, number>();
  events.filter((e: any) => e.type === 'TEACHER_WARNING').forEach((e: any) => warningsBy.set(String(e.studentId?._id), (warningsBy.get(String(e.studentId?._id)) ?? 0) + 1));
  const sRows = studentRows(students, attempts, assessments.length, warningsBy);
  const pcts = done.filter((a: any) => a.maxScore).map(pctOf);
  const participation = assessments.length && students.length ? (done.length / (assessments.length * students.length)) * 100 : 0;
  const countType = (t: string | string[]) => events.filter((e: any) => (Array.isArray(t) ? t.includes(e.type) : e.type === t) && (e.isFlag || ['TAB_SWITCH', 'CLIPBOARD', 'FULLSCREEN_EXIT', 'HEAD_MOVEMENT', 'GAZE', 'FACE_MISSING', 'MULTIPLE_FACES', 'AUDIO'].includes(e.type))).length;
  const sumC = (k: string) => attempts.reduce((t, a: any) => t + (a.counters?.[k] ?? 0), 0);
  const sessionsWithAssessment = sessions.filter((s: any) => (s.assessmentIds ?? []).length > 0).length;

  // Topic-wise learning gaps
  const answers = await Answer.find({ assessmentId: { $in: asIds }, attemptId: { $in: done.map((a) => a._id) } }).select('assessmentId qIndex marksAwarded maxMarks isCorrect timeSpentSec').lean();
  const topic = new Map<string, { got: number; max: number; n: number }>();
  for (const x of answers as any[]) {
    const as: any = assessments.find((a) => String(a._id) === String(x.assessmentId));
    const t = as?.questions?.[x.qIndex]?.topic || as?.topic || 'General';
    const o = topic.get(t) ?? { got: 0, max: 0, n: 0 };
    o.got += x.marksAwarded ?? 0;
    o.max += x.maxMarks ?? as?.questions?.[x.qIndex]?.marks ?? 0;
    o.n++;
    topic.set(t, o);
  }
  const topicRows = [...topic.entries()].map(([t, o]) => ({ topic: t, answers: o.n, scorePct: o.max ? r1((o.got / o.max) * 100) : 0, status: o.max && o.got / o.max < 0.5 ? 'Learning gap' : 'OK' })).sort((a, b) => a.scorePct - b.scorePct);

  const reviewed = flags.filter((f: any) => f.reviewStatus && f.reviewStatus !== 'PENDING_REVIEW').length;
  const doc: ReportDoc = {
    title: focus ? `${focus} Report` : `${label.split(' —')[0]} Classroom Report`,
    subtitle: label,
    meta: [
      { label: 'Classroom', value: cls.name },
      { label: 'Subject', value: cls.subject },
      { label: 'Teacher', value: cls.teacherId?.name ?? '' },
      { label: 'Department', value: cls.departmentId?.name ?? '—' },
      { label: 'Reporting period', value: `${fmtDay(start)} – ${fmtDay(end)}` },
    ],
    summary: [
      { label: 'Total Classes Conducted', value: sessions.length },
      { label: 'Classes With Assessments', value: sessionsWithAssessment },
      { label: 'Total Assessments', value: assessments.length },
      { label: 'Registered Students', value: students.length },
      { label: 'Average Participation', value: `${r1(participation)}%` },
      { label: 'Average Marks', value: pcts.length ? `${r1(pcts.reduce((a, b) => a + b, 0) / pcts.length)}%` : '—' },
      { label: 'Highest Score', value: pcts.length ? `${r1(Math.max(...pcts))}%` : '—' },
      { label: 'Lowest Score', value: pcts.length ? `${r1(Math.min(...pcts))}%` : '—' },
      { label: 'Total Proctoring Flags', value: flags.length },
      { label: 'Students Flagged', value: new Set(flags.map((f: any) => String(f.studentId?._id))).size },
      { label: 'Inactivity Alerts', value: events.filter((e: any) => e.type === 'INACTIVITY').length },
      { label: 'Total Inactivity Duration', value: mins(sumC('inactivitySec')) },
      { label: 'Tab Switches', value: sumC('tabSwitches') },
      { label: 'Full-Screen Exits', value: sumC('fullscreenExits') },
      { label: 'Copy-Paste Attempts', value: sumC('clipboard') },
      { label: 'Head Movement Alerts', value: sumC('headMovement') },
      { label: 'Face Missing Alerts', value: sumC('faceMissing') },
      { label: 'Teacher Warnings', value: events.filter((e: any) => e.type === 'TEACHER_WARNING').length },
      { label: 'Automatically Submitted Exams', value: done.filter((a: any) => a.status === 'AUTO_SUBMITTED').length },
      { label: 'Flags Reviewed / Unresolved', value: `${reviewed} / ${flags.length - reviewed}` },
      { label: 'Previous Period Avg Marks', value: prev[0]?.avg != null ? `${r1(prev[0].avg)}%` : '—' },
    ],
    charts: [
      { title: 'Average marks per assessment (%)', unit: '%', data: assessments.map((a: any) => { const d = done.filter((x: any) => String(x.assessmentId) === String(a._id)); return { label: a.title.slice(0, 18), value: d.length ? r1(d.reduce((t, x) => t + pctOf(x), 0) / d.length) : 0 }; }) },
      { title: 'Proctoring incident breakdown', data: [
        { label: 'Tab switch', value: sumC('tabSwitches') },
        { label: 'Full-screen', value: sumC('fullscreenExits') },
        { label: 'Copy/paste', value: sumC('clipboard') },
        { label: 'Inactivity', value: sumC('inactivityIncidents') },
        { label: 'Head/gaze', value: sumC('headMovement') + sumC('lookingAway') },
        { label: 'Face missing', value: sumC('faceMissing') },
      ] },
    ],
    tables: [
      { name: 'Student Performance', columns: STUDENT_COLS, rows: sRows },
      { name: 'Class Sessions', columns: [{ key: 'date', label: 'Date / Start', width: 100 }, { key: 'end', label: 'End', width: 100 }, { key: 'duration', label: 'Duration (min)', align: 'right' }, { key: 'topic', label: 'Topic', width: 150 }, { key: 'assessments', label: 'Assessments', align: 'right' }, { key: 'participants', label: 'Participants', align: 'right' }, { key: 'remarks', label: 'Remarks', width: 150 }],
        rows: sessions.map((s: any) => ({ date: fmtDate(s.startedAt), end: fmtDate(s.endedAt), duration: s.durationMin ?? '', topic: s.topic ?? '', assessments: (s.assessmentIds ?? []).length, participants: s.participantCount ?? '—', remarks: s.remarks ?? '' })) },
      { name: 'Assessment History', columns: [{ key: 'title', label: 'Assessment', width: 150 }, { key: 'kind', label: 'Type' }, { key: 'date', label: 'Conducted', width: 100 }, { key: 'questions', label: 'Questions', align: 'right' }, { key: 'marks', label: 'Total Marks', align: 'right' }, { key: 'submissions', label: 'Submissions', align: 'right' }, { key: 'avg', label: 'Avg %', align: 'right' }, { key: 'auto', label: 'Auto-Sub.', align: 'right' }],
        rows: assessments.map((a: any) => { const d = done.filter((x: any) => String(x.assessmentId) === String(a._id)); return { title: a.title, kind: a.kind, date: fmtDate(a.startedAt ?? a.publishedAt), questions: a.questions.length, marks: a.totalMarks, submissions: d.length, avg: d.length ? r1(d.reduce((t, x) => t + pctOf(x), 0) / d.length) : '—', auto: d.filter((x: any) => x.status === 'AUTO_SUBMITTED').length }; }) },
      { name: 'Topic Learning Gaps', columns: [{ key: 'topic', label: 'Topic', width: 160 }, { key: 'answers', label: 'Answers', align: 'right' }, { key: 'scorePct', label: 'Score %', align: 'right' }, { key: 'status', label: 'Status' }], rows: topicRows },
      { name: 'Proctoring Flags', columns: EVENT_COLS, rows: eventRows(flags) },
      { name: 'Inactivity', columns: [{ key: 'name', label: 'Student', width: 120 }, { key: 'rollNumber', label: 'Roll No.' }, { key: 'inactivityIncidents', label: 'Incidents', align: 'right' }, { key: 'totalInactivity', label: 'Total Inactive Time' }], rows: sRows.filter((r) => r.inactivitySec > 0).sort((a, b) => b.inactivitySec - a.inactivitySec) },
      { name: 'Camera Alerts', columns: EVENT_COLS, rows: eventRows(events.filter((e: any) => ['HEAD_MOVEMENT', 'GAZE', 'FACE_MISSING', 'MULTIPLE_FACES', 'CAMERA', 'AUDIO'].includes(e.type))) },
      { name: 'Warnings', columns: EVENT_COLS, rows: eventRows(events.filter((e: any) => e.type === 'TEACHER_WARNING')) },
      { name: 'Automatic Submissions', columns: EVENT_COLS, rows: eventRows(events.filter((e: any) => e.type === 'AUTO_SUBMIT')) },
      { name: 'Detailed Activity Logs', columns: EVENT_COLS, rows: eventRows(events.filter((e: any) => !['ANSWER_SAVED', 'QUESTION_OPENED'].includes(e.type))) },
    ],
  };
  if (focus) return focusOn(doc, focus, events);
  void countType;
  return doc;
}

const FOCUS: Record<string, string[]> = {
  Inactivity: ['INACTIVITY', 'ACTIVITY_RESUMED'],
  'Head Movement': ['HEAD_MOVEMENT', 'GAZE'],
  'Camera Proctoring': ['HEAD_MOVEMENT', 'GAZE', 'FACE_MISSING', 'MULTIPLE_FACES', 'CAMERA'],
  'Full-Screen Violation': ['FULLSCREEN_EXIT', 'FULLSCREEN_RESTORED'],
  'Copy-Paste Violation': ['CLIPBOARD'],
  'Automatic Submission': ['AUTO_SUBMIT'],
  'Flags and Warnings': ['*FLAG', 'TEACHER_WARNING'],
  'Student Activity': ['*ALL'],
};

function focusOn(doc: ReportDoc, focus: string, events: any[]): ReportDoc {
  const types = FOCUS[focus] ?? ['*ALL'];
  const evs = events.filter((e: any) => types.includes('*ALL') || types.includes(e.type) || (types.includes('*FLAG') && e.isFlag));
  return { ...doc, charts: doc.charts.slice(1), tables: [doc.tables[0], { name: `${focus} Events`, columns: EVENT_COLS, rows: eventRows(evs) }] };
}

/* ------------------------------------------------------------------ */
/* Assessment report — includes time per question per student         */
/* ------------------------------------------------------------------ */
export async function assessmentReport(assessmentId: string): Promise<ReportDoc> {
  const as: any = await Assessment.findById(assessmentId).populate('classroomId', 'name subject').populate('teacherId', 'name').lean();
  const attempts: any[] = await Attempt.find({ assessmentId: as._id, isPreview: false }).populate('studentId', 'name student').lean();
  attempts.sort((a, b) => String(a.studentId?.student?.rollNumber).localeCompare(String(b.studentId?.student?.rollNumber)));
  const answers: any[] = await Answer.find({ assessmentId: as._id }).lean();
  const events: any[] = await ProctorEvent.find({ assessmentId: as._id }).sort({ at: 1 }).populate('studentId', 'name student').populate('assessmentId', 'title').lean();
  const done = attempts.filter((a) => DONE.includes(a.status));
  const pcts = done.filter((a) => a.maxScore).map(pctOf);
  const ans = (att: any, i: number) => answers.find((x) => String(x.attemptId) === String(att._id) && x.qIndex === i);
  const qCols: Column[] = as.questions.map((_: any, i: number) => ({ key: `q${i + 1}`, label: `Q${i + 1}`, align: 'right' as const }));
  const timeRows = attempts.map((a) => {
    const row: any = { name: a.studentId?.name, rollNumber: a.studentId?.student?.rollNumber };
    let total = 0;
    as.questions.forEach((_: any, i: number) => { const t = ans(a, i)?.timeSpentSec ?? 0; total += t; row[`q${i + 1}`] = t ? mins(t) : '—'; });
    row.total = mins(total);
    return row;
  });
  const marksRows = attempts.map((a) => {
    const row: any = { name: a.studentId?.name, rollNumber: a.studentId?.student?.rollNumber, status: a.status === 'AUTO_SUBMITTED' ? `AUTO (${a.submitReason})` : a.status, score: a.score ?? '—', pct: a.maxScore ? `${r1(pctOf(a))}%` : '—', flags: a.counters?.flags ?? 0, inactivity: mins(a.counters?.inactivitySec ?? 0), tab: a.counters?.tabSwitches ?? 0, fs: a.counters?.fullscreenExits ?? 0, clip: a.counters?.clipboard ?? 0, warnings: a.counters?.warnings ?? 0 };
    as.questions.forEach((_: any, i: number) => (row[`q${i + 1}`] = ans(a, i)?.marksAwarded ?? 0));
    return row;
  });
  const qRows = as.questions.map((q: any, i: number) => {
    const qa = done.map((a) => ans(a, i)).filter(Boolean);
    const attempted = qa.filter((x: any) => x.value !== undefined && x.value !== null && x.value !== '').length;
    const correct = qa.filter((x: any) => x.isCorrect).length;
    const tc = qa.filter((x: any) => x.evalDetail?.total);
    return { q: `Q${i + 1}`, title: renderTemplate(q.title, {}).slice(0, 80), type: q.type, topic: q.topic ?? '', difficulty: q.difficulty, marks: q.marks, attempted, correctPct: done.length ? `${r1((correct / done.length) * 100)}%` : '—', skipped: done.length - attempted, avgTime: qa.length ? mins(Math.round(qa.reduce((t: number, x: any) => t + (x.timeSpentSec ?? 0), 0) / qa.length)) : '—', testPass: tc.length ? `${r1((tc.reduce((t: number, x: any) => t + x.evalDetail.passed, 0) / tc.reduce((t: number, x: any) => t + x.evalDetail.total, 0)) * 100)}%` : '' };
  });
  return {
    title: 'Assessment Report',
    subtitle: as.title,
    meta: [
      { label: 'Assessment', value: as.title },
      { label: 'Classroom', value: as.classroomId?.name ?? '' },
      { label: 'Subject', value: as.subject ?? as.classroomId?.subject ?? '' },
      { label: 'Teacher', value: as.teacherId?.name ?? '' },
      { label: 'Conducted', value: fmtDate(as.startedAt ?? as.publishedAt) },
      { label: 'Duration', value: `${as.durationMin} min` },
    ],
    summary: [
      { label: 'Questions', value: as.questions.length },
      { label: 'Total Marks', value: as.totalMarks ?? 0 },
      { label: 'Joined', value: attempts.length },
      { label: 'Submitted', value: done.length },
      { label: 'Automatically Submitted', value: done.filter((a) => a.status === 'AUTO_SUBMITTED').length },
      { label: 'Average', value: pcts.length ? `${r1(pcts.reduce((a, b) => a + b, 0) / pcts.length)}%` : '—' },
      { label: 'Highest', value: pcts.length ? `${r1(Math.max(...pcts))}%` : '—' },
      { label: 'Lowest', value: pcts.length ? `${r1(Math.min(...pcts))}%` : '—' },
      { label: 'Pass %', value: as.passMarks != null && done.length ? `${r1((done.filter((a) => (a.score ?? 0) >= as.passMarks).length / done.length) * 100)}%` : '—' },
      { label: 'Total Flags', value: events.filter((e) => e.isFlag).length },
    ],
    charts: [{ title: 'Correct answers per question (%)', unit: '%', data: qRows.map((q: any) => ({ label: q.q, value: parseFloat(q.correctPct) || 0 })) }],
    tables: [
      { name: 'Student Marks', columns: [{ key: 'name', label: 'Student', width: 110 }, { key: 'rollNumber', label: 'Roll No.', width: 75 }, ...qCols, { key: 'score', label: 'Score', align: 'right' }, { key: 'pct', label: '%', align: 'right' }, { key: 'status', label: 'Status', width: 90 }], rows: marksRows },
      { name: 'Time Per Question', columns: [{ key: 'name', label: 'Student', width: 110 }, { key: 'rollNumber', label: 'Roll No.', width: 75 }, ...qCols, { key: 'total', label: 'Total' }], rows: timeRows },
      { name: 'Question-Wise Analysis', columns: [{ key: 'q', label: 'Q' }, { key: 'title', label: 'Question', width: 160 }, { key: 'type', label: 'Type' }, { key: 'topic', label: 'Topic' }, { key: 'difficulty', label: 'Level' }, { key: 'marks', label: 'Marks', align: 'right' }, { key: 'attempted', label: 'Attempted', align: 'right' }, { key: 'correctPct', label: 'Correct', align: 'right' }, { key: 'skipped', label: 'Skipped', align: 'right' }, { key: 'avgTime', label: 'Avg Time' }, { key: 'testPass', label: 'Test Pass' }], rows: qRows },
      { name: 'Proctoring Summary', columns: [{ key: 'name', label: 'Student', width: 110 }, { key: 'rollNumber', label: 'Roll No.' }, { key: 'inactivity', label: 'Inactivity' }, { key: 'tab', label: 'Tab Sw.', align: 'right' }, { key: 'fs', label: 'FS Exits', align: 'right' }, { key: 'clip', label: 'Copy/Paste', align: 'right' }, { key: 'warnings', label: 'Warnings', align: 'right' }, { key: 'flags', label: 'Flags', align: 'right' }, { key: 'status', label: 'Status', width: 90 }], rows: marksRows },
      { name: 'Proctoring Flags', columns: EVENT_COLS, rows: eventRows(events.filter((e) => e.isFlag)) },
      { name: 'Detailed Activity Logs', columns: EVENT_COLS, rows: eventRows(events) },
    ],
  };
}

/* ------------------------------------------------------------------ */
/* Individual student report                                           */
/* ------------------------------------------------------------------ */
export async function studentReport(studentId: string, classroomIds: mongoose.Types.ObjectId[], period: string, from?: string, to?: string): Promise<ReportDoc> {
  const s: any = await User.findById(studentId).lean();
  const { start, end, label } = resolvePeriod(period, from, to);
  const attempts: any[] = await Attempt.find({ studentId: s._id, isPreview: false, classroomId: { $in: classroomIds }, createdAt: { $gte: start, $lte: end } }).populate('assessmentId', 'title subject topic totalMarks startedAt questions.topic questions.type').sort({ createdAt: 1 }).lean();
  const assigned = await Assessment.countDocuments({ classroomId: { $in: classroomIds }, isTemplate: false, status: { $nin: ['DRAFT', 'CANCELLED'] }, $or: [{ startedAt: { $gte: start, $lte: end } }, { publishedAt: { $gte: start, $lte: end } }] });
  const done = attempts.filter((a) => DONE.includes(a.status));
  const events: any[] = await ProctorEvent.find({ studentId: s._id, attemptId: { $in: attempts.map((a) => a._id) } }).sort({ at: 1 }).populate('assessmentId', 'title').populate('studentId', 'name student').lean();
  const answers: any[] = await Answer.find({ attemptId: { $in: done.map((a) => a._id) } }).lean();
  const pcts = done.filter((a) => a.maxScore).map(pctOf);
  const sum = (k: string) => attempts.reduce((t, a) => t + (a.counters?.[k] ?? 0), 0);
  const subj = new Map<string, number[]>();
  done.forEach((a) => { const k = a.assessmentId?.subject ?? 'Other'; subj.set(k, [...(subj.get(k) ?? []), pctOf(a)]); });
  const topic = new Map<string, { g: number; m: number }>();
  answers.forEach((x) => { const a = done.find((y) => String(y._id) === String(x.attemptId)); const t = a?.assessmentId?.questions?.[x.qIndex]?.topic || a?.assessmentId?.topic || 'General'; const o = topic.get(t) ?? { g: 0, m: 0 }; o.g += x.marksAwarded ?? 0; o.m += x.maxMarks ?? 0; topic.set(t, o); });
  const coding = answers.filter((x) => x.evalDetail?.total);
  const reviewed = events.filter((e) => e.isFlag && e.reviewStatus && e.reviewStatus !== 'PENDING_REVIEW').length;
  return {
    title: 'Individual Student Report',
    subtitle: label,
    meta: [
      { label: 'Student', value: s.name },
      { label: 'Roll Number', value: s.student?.rollNumber ?? '' },
      { label: 'Enrollment No.', value: s.student?.enrollmentNumber ?? '—' },
      { label: 'Branch / Sem / Sec', value: [s.student?.branch, s.student?.semester, s.student?.section].filter(Boolean).join(' / ') || '—' },
      { label: 'Reporting period', value: `${fmtDay(start)} – ${fmtDay(end)}` },
    ],
    summary: [
      { label: 'Tests Assigned', value: assigned },
      { label: 'Tests Attended', value: attempts.length },
      { label: 'Tests Completed', value: done.length },
      { label: 'Average Marks', value: pcts.length ? `${r1(pcts.reduce((a, b) => a + b, 0) / pcts.length)}%` : '—' },
      { label: 'Highest Marks', value: pcts.length ? `${r1(Math.max(...pcts))}%` : '—' },
      { label: 'Lowest Marks', value: pcts.length ? `${r1(Math.min(...pcts))}%` : '—' },
      { label: 'Coding Test-Case Success', value: coding.length ? `${r1((coding.reduce((t, x) => t + x.evalDetail.passed, 0) / coding.reduce((t, x) => t + x.evalDetail.total, 0)) * 100)}%` : '—' },
      { label: '— Proctoring (separate from marks) —', value: '' },
      { label: 'Total Inactivity', value: mins(sum('inactivitySec')) },
      { label: 'Inactivity Incidents', value: sum('inactivityIncidents') },
      { label: 'Tab Switches', value: sum('tabSwitches') },
      { label: 'Full-Screen Exits', value: sum('fullscreenExits') },
      { label: 'Clipboard Attempts', value: sum('clipboard') },
      { label: 'Head Movement Alerts', value: sum('headMovement') },
      { label: 'Looking-Away Count / Duration', value: `${sum('lookingAway')} / ${mins(sum('lookingAwaySec'))}` },
      { label: 'Face Missing', value: sum('faceMissing') },
      { label: 'Total Flags', value: sum('flags') },
      { label: 'Teacher Warnings', value: sum('warnings') },
      { label: 'Automatic Submissions', value: done.filter((a) => a.status === 'AUTO_SUBMITTED').length },
      { label: 'Reviewed Incidents', value: reviewed },
    ],
    charts: [{ title: 'Marks trend (%)', unit: '%', data: done.map((a) => ({ label: (a.assessmentId?.title ?? '').slice(0, 14), value: r1(pctOf(a)) })) }],
    tables: [
      { name: 'Assessment History', columns: [{ key: 'title', label: 'Assessment', width: 150 }, { key: 'subject', label: 'Subject' }, { key: 'date', label: 'Date', width: 100 }, { key: 'score', label: 'Score', align: 'right' }, { key: 'pct', label: '%', align: 'right' }, { key: 'status', label: 'Status' }, { key: 'flags', label: 'Flags', align: 'right' }, { key: 'feedback', label: 'Teacher Feedback', width: 150 }],
        rows: attempts.map((a) => ({ title: a.assessmentId?.title, subject: a.assessmentId?.subject ?? '', date: fmtDate(a.submittedAt ?? a.createdAt), score: a.score != null ? `${a.score}/${a.maxScore}` : '—', pct: a.maxScore ? r1(pctOf(a)) : '—', status: a.status, flags: a.counters?.flags ?? 0, feedback: a.teacherFeedback ?? '' })) },
      { name: 'Subject-Wise Performance', columns: [{ key: 'subject', label: 'Subject', width: 160 }, { key: 'tests', label: 'Tests', align: 'right' }, { key: 'avg', label: 'Average %', align: 'right' }], rows: [...subj.entries()].map(([k, v]) => ({ subject: k, tests: v.length, avg: r1(v.reduce((a, b) => a + b, 0) / v.length) })) },
      { name: 'Topic-Wise Performance', columns: [{ key: 'topic', label: 'Topic', width: 160 }, { key: 'pct', label: 'Score %', align: 'right' }, { key: 'status', label: 'Status' }], rows: [...topic.entries()].map(([k, o]) => ({ topic: k, pct: o.m ? r1((o.g / o.m) * 100) : 0, status: o.m && o.g / o.m < 0.5 ? 'Needs practice' : 'Strong' })) },
      { name: 'Proctoring Flags', columns: EVENT_COLS, rows: eventRows(events.filter((e) => e.isFlag || e.type === 'TEACHER_WARNING')) },
    ],
  };
}

/* ------------------------------------------------------------------ */
/* Teacher-wise & institutional report                                 */
/* ------------------------------------------------------------------ */
export async function institutionReport(institutionId: string, period: string, from?: string, to?: string, teacherId?: string): Promise<ReportDoc> {
  const { start, end, label } = resolvePeriod(period, from, to);
  const inst = new mongoose.Types.ObjectId(institutionId);
  const tf: any = { institutionId: inst, role: 'TEACHER' };
  if (teacherId) tf._id = new mongoose.Types.ObjectId(teacherId);
  const teachers: any[] = await User.find(tf).populate('departmentId', 'name code').lean();
  const rows: any[] = [];
  for (const t of teachers) {
    const classes = await Classroom.find({ teacherId: t._id }).select('_id name').lean();
    const sessions = await ClassSession.find({ teacherId: t._id, startedAt: { $gte: start, $lte: end } }).lean();
    const exams = await Assessment.find({ teacherId: t._id, isTemplate: false, startedAt: { $gte: start, $lte: end } }).select('_id').lean();
    const atts: any[] = await Attempt.find({ assessmentId: { $in: exams.map((e) => e._id) }, isPreview: false }).lean();
    const done = atts.filter((a) => DONE.includes(a.status));
    const enrolled = await Enrollment.countDocuments({ classroomId: { $in: classes.map((c) => c._id) } });
    rows.push({
      teacher: t.name,
      department: t.departmentId?.code ?? '',
      classrooms: classes.length,
      classes: sessions.length,
      teachingHours: r1(sessions.reduce((s, x: any) => s + (x.durationMin ?? 0), 0) / 60),
      assessments: exams.length,
      participation: exams.length && enrolled ? `${r1((done.length / (exams.length * Math.max(1, enrolled / Math.max(1, classes.length)))) * 100)}%` : '—',
      avgMarks: done.length ? `${r1(done.reduce((s, a) => s + pctOf(a), 0) / done.length)}%` : '—',
      flags: atts.reduce((s, a) => s + (a.counters?.flags ?? 0), 0),
      autoSubmissions: done.filter((a) => a.status === 'AUTO_SUBMITTED').length,
    });
  }
  const depts = await Department.find({ institutionId: inst }).lean();
  return {
    title: teacherId ? 'Teacher-Wise Report' : 'Institutional Academic Report',
    subtitle: label,
    meta: [{ label: 'Reporting period', value: `${fmtDay(start)} – ${fmtDay(end)}` }, { label: 'Departments', value: String(depts.length) }, { label: 'Teachers', value: String(teachers.length) }],
    summary: [
      { label: 'Classes Conducted', value: rows.reduce((s, r) => s + r.classes, 0) },
      { label: 'Assessments Conducted', value: rows.reduce((s, r) => s + r.assessments, 0) },
      { label: 'Total Flags', value: rows.reduce((s, r) => s + r.flags, 0) },
      { label: 'Automatic Submissions', value: rows.reduce((s, r) => s + r.autoSubmissions, 0) },
    ],
    charts: [{ title: 'Classes conducted per teacher', data: rows.map((r) => ({ label: r.teacher.split(' ').slice(-1)[0], value: r.classes })) }],
    tables: [{ name: 'Teacher-Wise', columns: [{ key: 'teacher', label: 'Teacher', width: 120 }, { key: 'department', label: 'Dept' }, { key: 'classrooms', label: 'Classrooms', align: 'right' }, { key: 'classes', label: 'Classes', align: 'right' }, { key: 'teachingHours', label: 'Hours', align: 'right' }, { key: 'assessments', label: 'Assessments', align: 'right' }, { key: 'participation', label: 'Participation', align: 'right' }, { key: 'avgMarks', label: 'Avg Marks', align: 'right' }, { key: 'flags', label: 'Flags', align: 'right' }, { key: 'autoSubmissions', label: 'Auto-Sub.', align: 'right' }], rows }],
  };
}
