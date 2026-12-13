/**
 * Development seed — fictional, clearly-labelled demo data.
 * Usage: npm run seed            (adds demo data if missing)
 *        npm run seed -- --reset (wipes the database first — development only)
 * Demo accounts are disabled automatically when NODE_ENV=production or ENABLE_DEMO_ACCOUNTS!=true.
 */
import { EXTRA_QUESTIONS } from './seedQuestions.js';
import mongoose from 'mongoose';
import crypto from 'node:crypto';
import { config } from './config.js';
import { Institution, Department, Subject, User, Classroom, Enrollment, ClassSession, Question, QuestionVersion, Assessment, Attempt, Answer, ProctorEvent } from './models/index.js';
import { hashPassword } from './lib/auth.js';
import { buildVariant } from './lib/variables.js';

const DEMO_PW = process.env.DEMO_PASSWORD ?? 'Demo@1234';

async function main() {
  if (config.isProd) throw new Error('Refusing to seed demo data in production');
  await mongoose.connect(config.mongoUri);
  if (process.argv.includes('--reset')) {
    await mongoose.connection.db!.dropDatabase();
    console.log('Database reset.');
  }
  await mongoose.connection.syncIndexes();
  if (await User.exists({ loginId: 'demo.teacher' })) {
    console.log('Demo data already present. Use --reset to recreate.');
    return printCreds();
  }
  const pw = await hashPassword(DEMO_PW);
  const inst = await Institution.create({ name: 'Acropolis Institute of Technology and Research', code: 'AITR', isDefault: true });
  const [cse, it] = await Department.create([
    { institutionId: inst._id, name: 'Computer Science & Engineering', code: 'CSE', branches: ['CSE', 'CSE-AIML'] },
    { institutionId: inst._id, name: 'Information Technology', code: 'IT', branches: ['IT'] },
    { institutionId: inst._id, name: 'Electronics & Communication', code: 'ECE', branches: ['ECE'] },
  ]);
  await Subject.create([{ institutionId: inst._id, departmentId: cse._id, name: 'Python Programming', code: 'CS305' }, { institutionId: inst._id, departmentId: cse._id, name: 'Database Management Systems', code: 'CS306' }, { institutionId: inst._id, departmentId: it._id, name: 'Engineering Physics', code: 'BT101' }]);

  const base = { institutionId: inst._id, passwordHash: pw, isDemo: true, mustChangePassword: false };
  await User.create({ ...base, role: 'HEAD_ADMIN', name: 'Demo Head Admin', loginId: 'demo.headadmin', email: 'headadmin@demo.local' });
  await User.create({ ...base, role: 'ADMIN', name: 'Demo Admin', loginId: 'demo.admin', email: 'admin@demo.local', departmentId: cse._id });
  const teacher = await User.create({ ...base, role: 'TEACHER', name: 'Prof. Demo Teacher', loginId: 'demo.teacher', email: 'teacher@demo.local', departmentId: cse._id, designation: 'Assistant Professor' });
  const t2 = await User.create({ ...base, role: 'TEACHER', name: 'Prof. Sample Faculty', loginId: 'demo.teacher2', email: 'teacher2@demo.local', departmentId: it._id });
  const student = await User.create({ ...base, role: 'STUDENT', name: 'Demo Student', loginId: 'demo.student', email: 'student@demo.local', student: { rollNumber: '0827CS231000', enrollmentNumber: 'DEMO-EN-1000', course: 'B.Tech', branch: 'CSE', academicYear: 'Second Year', semester: 3, section: 'A' } });
  const names = ['Aarav Mehta', 'Diya Patel', 'Kabir Singh', 'Ananya Rao', 'Vihaan Joshi', 'Ishita Verma', 'Arjun Nair', 'Meera Iyer', 'Rohan Gupta', 'Sara Khan', 'Dev Malhotra', 'Riya Chouhan'];
  const others = await User.create(names.map((n, i) => ({ ...base, role: 'STUDENT', name: `${n} (demo)`, loginId: `demo.s${String(i + 1).padStart(2, '0')}`, student: { rollNumber: `0827CS2310${String(i + 1).padStart(2, '0')}`, branch: 'CSE', semester: 3, section: 'A' } })));
  const allStudents = [student, ...others];

  const cls = await Classroom.create({ institutionId: inst._id, departmentId: cse._id, name: 'B.Tech CSE – Sem 3 – Section A', course: 'B.Tech', branch: 'CSE', semester: 3, section: 'A', subject: 'Python Programming', academicYear: 'Second Year', academicSession: '2026-27', room: 'Lab 02', teacherId: teacher._id, capacity: 70 });
  const cls2 = await Classroom.create({ institutionId: inst._id, departmentId: cse._id, name: 'B.Tech CSE – Sem 3 – Section A (DBMS)', course: 'B.Tech', branch: 'CSE', semester: 3, section: 'A', subject: 'Database Management Systems', academicYear: 'Second Year', academicSession: '2026-27', teacherId: teacher._id, capacity: 70 });
  await Classroom.create({ institutionId: inst._id, departmentId: it._id, name: 'B.Tech IT – Sem 1 – Section B', branch: 'IT', semester: 1, section: 'B', subject: 'Engineering Physics', teacherId: t2._id });
  await Enrollment.insertMany(allStudents.flatMap((s) => [{ institutionId: inst._id, classroomId: cls._id, studentId: s._id }, { institutionId: inst._id, classroomId: cls2._id, studentId: s._id }]));

  /* ---------- Question bank (all supported types, no MCQ) ---------- */
  const q = (o: any) => ({ institutionId: inst._id, ownerId: teacher._id, bank: 'Python Programming', subject: 'Python Programming', source: 'BANK', savedToBank: true, ...o });
  const questions = await Question.create([
    q({ type: 'INTEGER', title: 'What is the output of len([3, 1, 4, 1, 5, 9])?', unit: 'Unit 2', topic: 'Lists', difficulty: 'EASY', marks: 1, answer: { value: '6', explanation: 'The list has six elements.' } }),
    q({ type: 'NUMERICAL', title: 'A train covers {d} km in {t} hours. Find its average speed in km/h.', body: 'Give the answer correct to 2 decimal places.', subject: 'Engineering Physics', bank: 'Physics', unit: 'Unit 1', topic: 'Motion', difficulty: 'EASY', marks: 2, answer: { tolerance: 0.01, precision: 2, explanation: 'speed = distance ÷ time' }, dynamic: { enabled: true, variables: [{ name: 'd', mode: 'range', min: 60, max: 300, step: 10, decimals: 0 }, { name: 't', mode: 'list', values: [2, 3, 4, 5] }], formula: 'd / t', sameForAll: false } }),
    q({ type: 'DECIMAL', title: 'Evaluate round(22/7, 3) in Python.', topic: 'Operators', unit: 'Unit 1', difficulty: 'EASY', marks: 1, answer: { value: '3.143', precision: 3 } }),
    q({ type: 'FILL_BLANK', title: 'The keyword used to define a function in Python is ____.', topic: 'Functions', unit: 'Unit 3', difficulty: 'EASY', marks: 1, answer: { value: 'def', caseSensitive: true } }),
    q({ type: 'MULTI_BLANK', title: 'A ____ follows LIFO order while a ____ follows FIFO order.', topic: 'Data Structures', unit: 'Unit 4', difficulty: 'MEDIUM', marks: 2, answer: { blanks: [{ accepted: ['stack'] }, { accepted: ['queue'] }], partialMarks: true } }),
    q({ type: 'OUTPUT_PREDICTION', title: 'Predict the output', body: 'for i in range(3):\n    print(i * 2, end=" ")', topic: 'Loops', unit: 'Unit 2', difficulty: 'MEDIUM', marks: 2, answer: { value: '0 2 4', caseSensitive: true } }),
    q({ type: 'CODING', title: 'Sum of N numbers', body: 'Read an integer N followed by N integers on the next line. Print their sum.', topic: 'Loops', unit: 'Unit 2', difficulty: 'EASY', marks: 5, coding: { languages: ['python', 'c', 'cpp', 'java', 'javascript'], inputFormat: 'Line 1: N\nLine 2: N space-separated integers', outputFormat: 'Single integer — the sum', constraints: '1 ≤ N ≤ 10^5', timeLimitMs: 2000, memoryMb: 128, starterCode: { python: 'n = int(input())\nnums = list(map(int, input().split()))\n# print the sum\n' }, referenceSolution: { language: 'python', source: 'n = int(input())\nprint(sum(map(int, input().split())))' }, testCases: [{ input: '3\n1 2 3', expectedOutput: '6', hidden: false }, { input: '5\n10 20 30 40 50', expectedOutput: '150', hidden: true }, { input: '1\n-7', expectedOutput: '-7', hidden: true }] } }),
    q({ type: 'DEBUGGING', title: 'Fix the factorial function', body: 'The program should print the factorial of N. Fix the bug.', topic: 'Functions', unit: 'Unit 3', difficulty: 'MEDIUM', marks: 4, coding: { languages: ['python'], starterCode: { python: 'def fact(n):\n    result = 0\n    for i in range(1, n + 1):\n        result *= i\n    return result\n\nprint(fact(int(input())))\n' }, referenceSolution: { language: 'python', source: 'def fact(n):\n    result = 1\n    for i in range(1, n + 1):\n        result *= i\n    return result\n\nprint(fact(int(input())))' }, testCases: [{ input: '5', expectedOutput: '120', hidden: false }, { input: '0', expectedOutput: '1', hidden: true }, { input: '10', expectedOutput: '3628800', hidden: true }] } }),
    q({ type: 'SQL', title: 'Students scoring above 75', body: 'Write a query returning name of students with marks > 75 from table students(name, marks).', subject: 'Database Management Systems', bank: 'DBMS', topic: 'SELECT', unit: 'Unit 2', difficulty: 'EASY', marks: 3, answer: { sqlSetup: "CREATE TABLE students(name TEXT, marks INTEGER);\nINSERT INTO students VALUES ('Asha', 82), ('Ravi', 64), ('Neha', 91), ('Om', 75);", referenceQuery: 'SELECT name FROM students WHERE marks > 75;' } }),
    q({ type: 'SHORT_ANSWER', title: 'Explain the difference between a list and a tuple in Python.', topic: 'Data Types', unit: 'Unit 1', difficulty: 'MEDIUM', marks: 3, answer: { modelAnswer: 'Lists are mutable and use []; tuples are immutable and use (). Tuples can be dictionary keys.', rubric: '1 mark mutability, 1 mark syntax, 1 mark use-case' } }),
    q({ type: 'FORMULA', title: 'Find the kinetic energy (J) of a {m} kg body moving at {v} m/s.', subject: 'Engineering Physics', bank: 'Physics', topic: 'Energy', unit: 'Unit 2', difficulty: 'MEDIUM', marks: 2, answer: { tolerance: 0.5, precision: 1 }, dynamic: { enabled: true, variables: [{ name: 'm', mode: 'range', min: 2, max: 20, step: 1 }, { name: 'v', mode: 'range', min: 3, max: 15, step: 1 }], formula: '0.5 * m * v^2', sameForAll: false } }),
    q({ type: 'INTEGER', title: 'How many times does the loop `for i in range(2, 20, 3)` execute?', topic: 'Loops', unit: 'Unit 2', difficulty: 'MEDIUM', marks: 1, answer: { value: '6' } }),
  ]);
  // more questions: 12 coding / debugging / code-completion problems with public + hidden test cases and model answers, plus SQL / DSA questions
  const extra = await Question.create(EXTRA_QUESTIONS.map((x) => q(x)));
  await QuestionVersion.insertMany([...questions, ...extra].map((x) => ({ questionId: x._id, version: 1, snapshot: x.toObject(), editedBy: teacher._id })));
  const byTitle = (t: string) => extra.find((x: any) => x.title === t)!;

  /* ---------- Historical (completed) demo assessments for reports ---------- */
  const snap = (x: any) => {
    const { _id, ownerId, institutionId, sharedWith, bank, source, savedToBank, archived, version, timesUsed, createdAt, updatedAt, __v, ...content } = x.toObject();
    return { ...content, questionId: _id, questionVersion: version };
  };
  const now = Date.now();
  const rnd = (seed: string) => crypto.createHash('md5').update(seed).digest().readUInt32BE(0) / 2 ** 32;
  for (let w = 3; w >= 1; w--) {
    const startedAt = new Date(now - w * 7 * 86400000 + 3600000);
    const sess = await ClassSession.create({ institutionId: inst._id, classroomId: cls._id, teacherId: teacher._id, subject: 'Python Programming', topic: ['Loops', 'Functions', 'Data Structures'][3 - w], startedAt: new Date(startedAt.getTime() - 15 * 60000), endedAt: new Date(startedAt.getTime() + 45 * 60000), durationMin: 60, remarks: 'Demo class record' });
    await ClassSession.create({ institutionId: inst._id, classroomId: cls._id, teacherId: teacher._id, subject: 'Python Programming', topic: 'Revision (no assessment)', startedAt: new Date(startedAt.getTime() + 86400000), endedAt: new Date(startedAt.getTime() + 86400000 + 50 * 60000), durationMin: 50 });
    const picked = [questions[0], questions[3], questions[4], questions[5], questions[11], questions[2]];
    const as = await Assessment.create({
      institutionId: inst._id, teacherId: teacher._id, classroomId: cls._id, classSessionId: sess._id, title: `Weekly Test ${4 - w} — Python (demo)`, subject: 'Python Programming', topic: sess.topic, kind: 'WEEKLY', status: 'ENDED', durationMin: 20, questions: picked.map(snap), totalMarks: picked.reduce((t, x: any) => t + x.marks, 0), passMarks: 3, resultMode: 'AFTER_REVIEW', startedAt, endedAt: new Date(startedAt.getTime() + 25 * 60000), publishedAt: startedAt, code: { value: `DEMO${w}00`, enabled: false },
      security: { preset: 'STRICT', fullscreenRequired: true, fullscreenExitDetection: true, autoSubmitOnFullscreenViolation: true, blockClipboard: true, tabSwitchDetection: true, inactivityDetection: true, focusMonitoring: true },
    });
    (sess as any).assessmentIds = [as._id];
    sess.participantCount = allStudents.length - 1;
    await sess.save();
    for (const [si, s] of allStudents.entries()) {
      if (si === w + 2) continue; // one absentee per week
      const r = (k: string) => rnd(`${w}:${si}:${k}`);
      const auto = r('auto') < 0.08;
      const counters = { tabSwitches: Math.floor(r('tab') * 3), focusLoss: Math.floor(r('f') * 2), fullscreenExits: auto ? 1 : Math.floor(r('fs') * 1.6), clipboard: Math.floor(r('c') * 1.5), inactivityIncidents: Math.floor(r('i') * 3), inactivitySec: Math.floor(r('i') * 3) * 75, longestInactivitySec: 90, headMovement: 0, lookingAway: 0, lookingAwaySec: 0, faceMissing: 0, multipleFaces: 0, cameraAlerts: 0, audio: 0, warnings: r('w') < 0.15 ? 1 : 0, flags: 0, disconnects: 0 };
      counters.flags = counters.tabSwitches + counters.fullscreenExits + counters.clipboard;
      const sub = new Date(startedAt.getTime() + (12 + Math.floor(r('t') * 8)) * 60000);
      const at = await Attempt.create({ institutionId: inst._id, assessmentId: as._id, classroomId: cls._id, studentId: s._id, status: auto ? 'AUTO_SUBMITTED' : 'SUBMITTED', submitReason: auto ? 'FULLSCREEN_VIOLATION' : 'STUDENT', startedAt, deadlineAt: new Date(startedAt.getTime() + 20 * 60000), submittedAt: sub, order: [0, 1, 2, 3, 4, 5], counters, evalStatus: 'REVIEWED', resultPublished: true, publishedAt: sub, systemCheck: { passed: true }, connection: 'OFFLINE' });
      let score = 0;
      const ans = picked.map((qq: any, i) => {
        const correct = r(`q${i}`) < 0.55 + si * 0.02;
        const m = correct ? qq.marks : 0;
        score += m;
        return { attemptId: at._id, assessmentId: as._id, studentId: s._id, qIndex: i, value: correct ? (qq.answer?.value ?? 'answer') : 'x', savedAt: sub, marksAwarded: m, maxMarks: qq.marks, isCorrect: correct, autoEvaluated: true, timeSpentSec: 60 + Math.floor(r(`tq${i}`) * 180), visits: 1 };
      });
      await Answer.insertMany(ans);
      at.score = score;
      at.maxScore = as.totalMarks;
      await at.save();
      const ev = (type: string, message: string, extra: any = {}) => ({ institutionId: inst._id, assessmentId: as._id, attemptId: at._id, studentId: s._id, classroomId: cls._id, teacherId: teacher._id, type, message: `${message} (demo data)`, at: new Date(startedAt.getTime() + Math.floor(r(type) * 15) * 60000), ...extra });
      const evs: any[] = [ev('JOINED', `${s.name} joined`), ev('STARTED', 'Examination started')];
      for (let k = 0; k < counters.tabSwitches; k++) evs.push(ev('TAB_SWITCH', `${s.name} switched tab`, { severity: 'MEDIUM', isFlag: true, durationSec: 4 + k, reviewStatus: k ? 'PENDING_REVIEW' : 'REVIEWED' }));
      for (let k = 0; k < counters.fullscreenExits; k++) evs.push(ev('FULLSCREEN_EXIT', `${s.name} exited full-screen mode`, { severity: 'HIGH', isFlag: true, durationSec: auto ? 10 : 5, autoAction: auto ? 'AUTO_SUBMITTED' : 'RESTORED_WITHIN_GRACE', reviewStatus: 'PENDING_REVIEW' }));
      for (let k = 0; k < counters.clipboard; k++) evs.push(ev('CLIPBOARD', `${s.name} attempted to paste (blocked)`, { severity: 'MEDIUM', isFlag: true, autoAction: 'BLOCKED', reviewStatus: 'PENDING_REVIEW' }));
      for (let k = 0; k < counters.inactivityIncidents; k++) evs.push(ev('INACTIVITY', `${s.name} inactive for 120 seconds`, { severity: 'MEDIUM', durationSec: 75 }));
      if (counters.warnings) evs.push(ev('TEACHER_WARNING', `Teacher warning to ${s.name}: keep your eyes on the screen`, { severity: 'MEDIUM' }));
      if (auto) evs.push(ev('AUTO_SUBMIT', `${s.name}: examination auto-submitted — did not return to full-screen in time`, { severity: 'CRITICAL', isFlag: true, autoAction: 'AUTO_SUBMITTED', reviewStatus: 'PENDING_REVIEW' }));
      evs.push(ev(auto ? 'AUTO_SUBMIT' : 'SUBMITTED', auto ? 'Auto-submitted' : `${s.name} submitted`));
      await ProctorEvent.insertMany(evs);
    }
  }

  /* ---------- Ready-to-run assessments for live testing ---------- */
  await Assessment.create({
    institutionId: inst._id, teacherId: teacher._id, classroomId: cls._id, title: 'Live Demo Test — Python Basics', description: 'Published demo test. Start it from Live Proctoring, then join as demo.student with the code.', subject: 'Python Programming', topic: 'Basics', kind: 'QUICK', status: 'PUBLISHED', durationMin: 30, questions: [questions[0], questions[1], questions[3], questions[4], questions[5], questions[6], questions[9]].map(snap), resultMode: 'INSTANT', publishedAt: new Date(), code: { value: 'AITR2026', enabled: true },
    totalMarks: [questions[0], questions[1], questions[3], questions[4], questions[5], questions[6], questions[9]].reduce((t, x: any) => t + x.marks, 0),
    security: { preset: 'STRICT', fullscreenRequired: true, fullscreenExitDetection: true, fullscreenGraceSeconds: 10, autoSubmitOnFullscreenViolation: true, blockClipboard: true, tabSwitchDetection: true, focusMonitoring: true, inactivityDetection: true },
    instructions: 'Stay in full-screen mode. Copy/paste is disabled. Your answers save automatically.',
  });
  const coding = ['Reverse a String', 'Count the Vowels', 'Second Largest Distinct Number', 'Fix: Maximum of a List'].map(byTitle);
  await Assessment.create({
    institutionId: inst._id, teacherId: teacher._id, classroomId: cls._id, title: 'Coding Lab Test — Strings & Lists', description: 'Published coding test with sample and hidden test cases. Join as demo.student with the code.', subject: 'Python Programming', topic: 'Strings & Lists', kind: 'CODING', mode: 'ASSESSMENT', status: 'PUBLISHED', durationMin: 45, expectedStudents: 60,
    questions: coding.map(snap), totalMarks: coding.reduce((t, x: any) => t + x.marks, 0), resultMode: 'INSTANT', publishedAt: new Date(), code: { value: 'AITR2027', enabled: true }, allowedLanguages: ['python', 'c', 'cpp', 'java', 'javascript'],
    security: { preset: 'STRICT', fullscreenRequired: true, fullscreenExitDetection: true, fullscreenGraceSeconds: 10, autoSubmitOnFullscreenViolation: true, blockClipboard: true, tabSwitchDetection: true, focusMonitoring: true, inactivityDetection: true },
    instructions: 'Run your code on the sample tests before submitting. Hidden tests run when you submit.',
  });
  void buildVariant;
  console.log('Demo data created (all demo records are fictional and marked "(demo)").');
  printCreds();
}

function printCreds() {
  console.log(`\nDevelopment-only demo accounts (password: ${DEMO_PW}):`);
  for (const r of ['demo.headadmin  (Head Admin)', 'demo.admin      (Admin)', 'demo.teacher    (Professor/Teacher)', 'demo.student    (Student)']) console.log('  ' + r);
  console.log('Live demo exam code: AITR2026\n');
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
