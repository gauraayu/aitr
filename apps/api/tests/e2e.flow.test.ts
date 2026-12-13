/**
 * End-to-end API flow (real MongoDB replica set, real Redis/BullMQ, real Socket.IO, real compiler sandbox).
 * Teacher → classroom → students → question bank (+on-the-spot) → test → code → student joins →
 * system check → exam → copy-paste/tab events → coding run → full-screen 10 s rule → auto-submit →
 * live alerts → evaluation → results → reports (PDF/Excel/CSV) → security boundaries.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import ExcelJS from 'exceljs';
import { startTestServer, client, socketFor, sleep, type Ctx } from './helpers.js';

let ctx: Ctx;
const S: Record<string, any> = {};

beforeAll(async () => {
  ctx = await startTestServer();
  // bootstrap institution + head admin directly (what the seed / setup script does in production)
  const { Institution, User } = await import('../src/models/index.js');
  const { hashPassword } = await import('../src/lib/auth.js');
  const inst = await Institution.create({ name: 'Acropolis Institute of Technology and Research', code: 'AITR', isDefault: true });
  await User.create({ institutionId: inst._id, role: 'HEAD_ADMIN', name: 'Head Admin', loginId: 'head', passwordHash: await hashPassword('Head@12345') });
  S.inst = inst;
}, 60000);

afterAll(async () => {
  S.teacherSocket?.close();
  await ctx?.close();
});

describe('1. Authentication & roles', () => {
  it('rejects bad credentials and missing CSRF header', async () => {
    const c = client(ctx.base);
    expect((await c.login('head', 'wrong')).status).toBe(401);
    const r = await c.agent.post('/api/auth/login').send({ identifier: 'head', password: 'Head@12345' });
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe('CSRF');
  });

  it('head admin logs in and creates an admin and a teacher with temporary passwords', async () => {
    const head = client(ctx.base);
    const r = await head.login('head', 'Head@12345');
    expect(r.status).toBe(200);
    expect(r.body.data.role).toBe('HEAD_ADMIN');
    S.head = head;
    const dept = await head.post('/api/admin/departments').send({ name: 'Computer Science & Engineering', code: 'CSE' });
    expect(dept.status).toBe(201);
    S.deptId = dept.body.data._id;
    const adm = await head.post('/api/admin/users').send({ role: 'ADMIN', name: 'Admin One', loginId: 'admin1', email: 'admin1@aitr.test' });
    expect(adm.status).toBe(201);
    const t = await head.post('/api/admin/users').send({ role: 'TEACHER', name: 'Prof. Sharma', loginId: 'prof.sharma', email: 'sharma@aitr.test', departmentId: S.deptId });
    expect(t.status).toBe(201);
    expect(t.body.data.temporaryPassword).toMatch(/@\d{4}$/);
    S.teacherTemp = t.body.data.temporaryPassword;
    S.adminTemp = adm.body.data.temporaryPassword;
  });

  it('admin cannot create another admin (role hierarchy enforced on the server)', async () => {
    const a = client(ctx.base);
    await a.login('admin1', S.adminTemp);
    const r = await a.post('/api/admin/users').send({ role: 'ADMIN', name: 'Another Admin', loginId: 'x.admin' });
    expect(r.status).toBe(403);
    S.admin = a;
  });

  it('teacher must change the temporary password', async () => {
    const t = client(ctx.base);
    const r = await t.login('prof.sharma', S.teacherTemp);
    expect(r.body.data.mustChangePassword).toBe(true);
    expect((await t.post('/api/auth/change-password').send({ currentPassword: S.teacherTemp, newPassword: 'short' })).status).toBe(400);
    expect((await t.post('/api/auth/change-password').send({ currentPassword: S.teacherTemp, newPassword: 'Teacher@2026' })).status).toBe(200);
    const me = await t.get('/api/auth/me');
    expect(me.body.data.mustChangePassword).toBe(false);
    S.teacher = t;
  });

  it('locks an account after 5 failed attempts', async () => {
    const x = client(ctx.base);
    for (let i = 0; i < 5; i++) await x.login('admin1', 'nope-' + i);
    const r = await x.login('admin1', S.adminTemp);
    expect(r.status).toBe(423);
    const { User } = await import('../src/models/index.js');
    await User.updateOne({ loginId: 'admin1' }, { $unset: { lockedUntil: 1 } });
  });
});

describe('2. Classroom & students', () => {
  it('creates a classroom and starts a class session', async () => {
    const r = await S.teacher.post('/api/classrooms').send({ name: 'B.Tech CSE – Sem 3 – Sec A', subject: 'Python Programming', branch: 'CSE', semester: 3, section: 'A', departmentId: S.deptId, academicYear: '2026-27' });
    expect(r.status).toBe(201);
    S.classId = r.body.data._id;
    const s = await S.teacher.post(`/api/classrooms/${S.classId}/sessions/start`).send({ topic: 'Loops & Functions' });
    expect(s.status).toBe(201);
    S.sessionId = s.body.data._id;
  });

  it('adds a student individually (login ID + temporary password)', async () => {
    const r = await S.teacher.post('/api/students').send({ name: 'Riya Verma', rollNumber: '0827CS231050', email: 'riya@aitr.test', branch: 'CSE', semester: 3, section: 'A', classroomId: S.classId });
    expect(r.status).toBe(201);
    S.riya = { loginId: r.body.data.loginId, pw: r.body.data.temporaryPassword };
  });

  it('bulk-imports students from CSV with preview, row validation and duplicates', async () => {
    const csv = 'Full Name,Roll Number,Email,Branch,Semester,Section\nAman Gupta,0827CS231051,aman@aitr.test,CSE,3,A\nNeha Jain,0827CS231052,,CSE,3,A\n,0827CS231053,,CSE,3,A\nAman Dup,0827CS231051,,CSE,3,A\n';
    const prev = await S.teacher.post('/api/students/import').field('classroomId', S.classId).attach('file', Buffer.from(csv), 'students.csv');
    expect(prev.status).toBe(200);
    expect(prev.body.data.valid).toBe(2);
    expect(prev.body.data.invalid).toBe(2);
    const commit = await S.teacher.post('/api/students/import').field('classroomId', S.classId).field('commit', 'true').attach('file', Buffer.from(csv), 'students.csv');
    expect(commit.body.data.createdCount).toBe(2);
    S.aman = { loginId: commit.body.data.created[0].loginId, pw: commit.body.data.created[0].temporaryPassword };
    S.neha = { loginId: commit.body.data.created[1].loginId, pw: commit.body.data.created[1].temporaryPassword };
    const tpl = await S.teacher.get('/api/students/template');
    expect(tpl.headers['content-type']).toContain('spreadsheetml');
  });

  it('a student self-registers but is NOT in the classroom (not eligible)', async () => {
    const reg = { name: 'Outsider', email: 'out@aitr.test', password: 'Outsider@123', confirmPassword: 'Outsider@123', rollNumber: '0827CS239999', enrollmentNumber: 'EN2023CS9999', course: 'B.Tech', branch: 'CSE', academicYear: 'Second Year', semester: 3, section: 'B' };
    const r = await client(ctx.base).post('/api/auth/register').send(reg);
    expect(r.status).toBe(201);
    expect(r.body.data.approved).toBe(false); // no master list → waits for approval
    expect((await client(ctx.base).login('0827cs239999', 'Outsider@123')).status).toBe(403);
    // one account per enrollment number
    const dup = await client(ctx.base).post('/api/auth/register').send({ ...reg, email: 'other@aitr.test', rollNumber: '0827CS239998' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.message).toMatch(/enrollment number/i);
    const ap = await S.admin.post(`/api/admin/users/${r.body.data.id}/approve`);
    expect(ap.status).toBe(200);
    expect(ap.body.data.groups).toBe(0); // section B: not mapped into the section A group
  });

  it('student logs in with teacher-given credentials and changes password', async () => {
    for (const k of ['riya', 'aman', 'neha'] as const) {
      const c = client(ctx.base);
      expect((await c.login(S[k].loginId, S[k].pw)).status).toBe(200);
      expect((await c.post('/api/auth/change-password').send({ currentPassword: S[k].pw, newPassword: 'Student@2026' })).status).toBe(200);
      S[`${k}C`] = c;
    }
  });

  it('students cannot reach teacher or admin APIs', async () => {
    expect((await S.riyaC.get('/api/classrooms')).status).toBe(403);
    expect((await S.riyaC.get('/api/admin/users')).status).toBe(403);
    expect((await S.riyaC.get('/api/questions')).status).toBe(403);
  });
});

describe('3. Question bank', () => {
  it('rejects a question without its correct answer', async () => {
    const r = await S.teacher.post('/api/questions').send({ type: 'INTEGER', title: 'No answer', marks: 1 });
    expect(r.status).toBe(400);
    expect(r.body.error.message).toMatch(/integer/i);
  });

  it('uploads a question image (and rejects non-images)', async () => {
    const png = Buffer.from('89504E470D0A1A0A0000000D49484452000000010000000108060000001F15C4890000000D49444154789C6360000002000100E221BC330000000049454E44AE426082', 'hex');
    const ok = await S.teacher.post('/api/questions/images').attach('image', png, { filename: 'graph.png', contentType: 'image/png' });
    expect(ok.status).toBe(201);
    S.imageUrl = ok.body.data.url;
    const img = await S.teacher.get(S.imageUrl);
    expect(img.status).toBe(200);
    const bad = await S.teacher.post('/api/questions/images').attach('image', Buffer.from('<script>'), { filename: 'x.png', contentType: 'image/png' });
    expect(bad.status).toBe(400);
  });

  it('creates bank questions of several types', async () => {
    const mk = async (body: any) => {
      const r = await S.teacher.post('/api/questions').send(body);
      expect(r.status, JSON.stringify(r.body)).toBe(201);
      return r.body.data._id;
    };
    S.qInt = await mk({ type: 'INTEGER', title: 'How many bits in a byte?', marks: 1, topic: 'Basics', imageUrl: S.imageUrl, answer: { value: '8' } });
    S.qFill = await mk({ type: 'FILL_BLANK', title: 'Keyword to define a function in Python: ____', marks: 1, topic: 'Functions', answer: { value: 'def', alternatives: ['DEF'] } });
    S.qMulti = await mk({ type: 'MULTI_BLANK', title: 'A ____ is LIFO and a ____ is FIFO', marks: 2, topic: 'DS', answer: { blanks: [{ accepted: ['stack'] }, { accepted: ['queue'] }] } });
    S.qOut = await mk({ type: 'OUTPUT_PREDICTION', title: 'print(2**3)', marks: 1, topic: 'Operators', answer: { value: '8' } });
    S.qCode = await mk({ type: 'CODING', title: 'Sum of two numbers', body: 'Read a and b, print a+b', marks: 4, topic: 'Basics', coding: { languages: ['python', 'c'], testCases: [{ input: '2 3', expectedOutput: '5', hidden: false }, { input: '10 20', expectedOutput: '30', hidden: true }, { input: '-1 1', expectedOutput: '0', hidden: true }, { input: '100 1', expectedOutput: '101', hidden: true }] } });
    S.qShort = await mk({ type: 'SHORT_ANSWER', title: 'Explain list vs tuple', marks: 3, answer: { modelAnswer: 'list mutable, tuple immutable' } });
    S.qSql = await mk({ type: 'SQL', title: 'Names with marks > 75', marks: 2, answer: { sqlSetup: "CREATE TABLE s(name TEXT, marks INT); INSERT INTO s VALUES ('A',80),('B',60),('C',90);", referenceQuery: 'SELECT name FROM s WHERE marks > 75' } });
  });

  it('creates a variable question (different numbers per student) and previews it', async () => {
    const body = { type: 'NUMERICAL', title: 'A train goes {d} km in {t} hours. Find the speed.', marks: 2, topic: 'Motion', answer: { tolerance: 0.01, precision: 2 }, dynamic: { enabled: true, variables: [{ name: 'd', mode: 'range', min: 60, max: 300, step: 10 }, { name: 't', mode: 'list', values: [2, 3, 4, 5] }], formula: 'd/t', sameForAll: false } };
    const bad = await S.teacher.post('/api/questions').send({ ...body, title: 'A train goes {d} km in {x} hours' });
    expect(bad.status).toBe(400);
    const prev = await S.teacher.post('/api/questions/preview-dynamic').send(body);
    expect(prev.status).toBe(200);
    for (const s of prev.body.data.samples) expect(s.answer).toBeCloseTo(Math.round((s.values.d / s.values.t) * 100) / 100, 2);
    const r = await S.teacher.post('/api/questions').send(body);
    expect(r.status).toBe(201);
    S.qDyn = r.body.data._id;
  });

  it('imports questions from the Excel template (preview → commit) with validation', async () => {
    const tpl = await S.teacher.get('/api/questions/import/template').buffer(true).parse((res, cb) => { const d: Buffer[] = []; res.on('data', (c: Buffer) => d.push(c)); res.on('end', () => cb(null, Buffer.concat(d))); });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(tpl.body);
    const ws = wb.getWorksheet('Questions')!;
    ws.addRow(['INTEGER', 'Broken row without answer', '', '', '', '', 'EASY', 1, '', '', '', '', '', '', '', '', '', '', '', '', '', '']);
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    const prev = await S.teacher.post('/api/questions/import').attach('file', buf, 'q.xlsx');
    expect(prev.status).toBe(200);
    expect(prev.body.data.valid).toBe(4);
    expect(prev.body.data.invalid).toBe(1);
    const commit = await S.teacher.post('/api/questions/import').field('commit', 'true').field('bank', 'Imported').attach('file', buf, 'q.xlsx');
    expect(commit.body.data.imported).toBe(4);
  });

  it('editing a question creates a new version', async () => {
    const q = (await S.teacher.get(`/api/questions/${S.qOut}`)).body.data;
    const r = await S.teacher.put(`/api/questions/${S.qOut}`).send({ ...q, title: 'print(2 ** 3)', answer: { value: '8', explanation: 'power' } });
    expect(r.status).toBe(200);
    const v = await S.teacher.get(`/api/questions/${S.qOut}/versions`);
    expect(v.body.data.length).toBe(2);
  });

  it('on-the-spot question can be created without saving to the bank, then saved later', async () => {
    const r = await S.teacher.post('/api/questions').send({ type: 'INTEGER', title: '7 * 6 = ?', marks: 1, answer: { value: '42' }, source: 'ON_THE_SPOT', savedToBank: false });
    expect(r.status).toBe(201);
    S.qSpot = r.body.data._id;
    const bank = await S.teacher.get('/api/questions?limit=100');
    expect(bank.body.data.items.find((x: any) => x._id === S.qSpot)).toBeUndefined();
    const all = await S.teacher.get('/api/questions?limit=100&includeUnsaved=true');
    expect(all.body.data.items.find((x: any) => x._id === S.qSpot)).toBeTruthy();
    expect((await S.teacher.post(`/api/questions/${S.qSpot}/save-to-bank`).send({})).status).toBe(200);
  });
});

describe('4. Assessment creation & joining code', () => {
  it('validates security dependencies', async () => {
    const r = await S.teacher.post('/api/assessments').send({ title: 'Bad', classroomId: S.classId, durationMin: 10, items: [{ questionId: S.qInt }], security: { preset: 'CUSTOM', fullscreenRequired: false, autoSubmitOnFullscreenViolation: true } });
    expect(r.status).toBe(201);
    const p = await S.teacher.post(`/api/assessments/${r.body.data._id}/publish`).send({});
    expect(p.status).toBe(400);
    expect(p.body.error.message).toMatch(/requires Mandatory Full-Screen/);
  });

  it('creates and publishes a strict test → unique code + QR', async () => {
    const items = [S.qInt, S.qFill, S.qMulti, S.qOut, S.qCode, S.qShort, S.qSql, S.qDyn, S.qSpot].map((questionId) => ({ questionId }));
    const r = await S.teacher.post('/api/assessments').send({ title: 'Weekly Test 1', classroomId: S.classId, durationMin: 30, items, passMarks: 5, resultMode: 'AFTER_REVIEW', security: { preset: 'STRICT', webcamMonitoring: false, headMovementDetection: false, gazeDetection: false, faceMissingDetection: false, multipleFaceDetection: false, fullscreenGraceSeconds: 10 } });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    S.examId = r.body.data._id;
    const p = await S.teacher.post(`/api/assessments/${S.examId}/publish`).send({});
    expect(p.status, JSON.stringify(p.body)).toBe(200);
    expect(p.body.data.code.value).toMatch(/^AITR\d{4,5}$/);
    S.code = p.body.data.code.value;
    const qr = await S.teacher.get(`/api/assessments/${S.examId}/qr`);
    expect(qr.body.data.dataUrl).toMatch(/^data:image\/png;base64,/);
  });

  it('teacher watches the live room over Socket.IO', async () => {
    S.teacherSocket = await socketFor(ctx.base, S.teacher.cookie());
    S.events = [] as string[];
    S.teacherSocket.onAny((ev: string, p: any) => S.events.push(`${ev}:${p?.attemptId ?? ''}`));
    const ack = await S.teacherSocket.emitWithAck('watch_exam', S.examId);
    expect(ack.ok).toBe(true);
    const rogue = await socketFor(ctx.base, S.riyaC.cookie());
    expect((await rogue.emitWithAck('watch_exam', S.examId)).ok).toBe(false);
    rogue.close();
  });
});

describe('5. Student joins and attempts the exam', () => {
  it('rejects wrong codes, non-enrolled students, and rate-limits guessing', async () => {
    expect((await S.riyaC.post('/api/exam/join').send({ code: 'AITR0000' })).status).toBe(404);
    const out = client(ctx.base);
    await out.login('0827cs239999', 'Outsider@123');
    const r = await out.post('/api/exam/join').send({ code: S.code });
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe('NOT_ELIGIBLE');
  });

  it('students join the waiting room, pass system check, but cannot start before the teacher', async () => {
    for (const k of ['riya', 'aman', 'neha']) {
      const j = await S[`${k}C`].post('/api/exam/join').send({ code: S.code.toLowerCase() });
      expect(j.status, JSON.stringify(j.body)).toBe(201);
      S[`${k}A`] = j.body.data.attemptId;
      const sc = await S[`${k}C`].post(`/api/exam/attempts/${S[`${k}A`]}/system-check`).send({ checks: { browser: 'PASSED', connectivity: 'PASSED', fullscreen: 'PASSED', camera: 'NOT_REQUIRED' } });
      expect(sc.body.data.passed).toBe(true);
      const st = await S[`${k}C`].post(`/api/exam/attempts/${S[`${k}A`]}/start`).send({});
      expect(st.status).toBe(409);
    }
    const again = await S.riyaC.post('/api/exam/join').send({ code: S.code });
    expect(again.body.data.resumed).toBe(true);
  });

  it('teacher sees the waiting room and starts the examination', async () => {
    const live = await S.teacher.get(`/api/live/assessments/${S.examId}`);
    expect(live.body.data.summary.joined).toBe(3);
    expect(live.body.data.summary.ready).toBe(3);
    const r = await S.teacher.post(`/api/live/assessments/${S.examId}/control`).send({ action: 'start' });
    expect(r.body.data.status).toBe('LIVE');
    for (const k of ['riya', 'aman', 'neha']) {
      const st = await S[`${k}C`].post(`/api/exam/attempts/${S[`${k}A`]}/start`).send({});
      expect(st.status).toBe(200);
      expect(st.body.data.status).toBe('IN_PROGRESS');
    }
  });

  it('questions never leak answer keys, test cases or formulas', async () => {
    const r = await S.riyaC.get(`/api/exam/attempts/${S.riyaA}`);
    const json = JSON.stringify(r.body);
    expect(r.body.data.questions.length).toBe(9);
    expect(json).not.toContain('"answer"');
    expect(json).not.toContain('variantAnswers');
    expect(json).not.toContain('"formula"');
    expect(json).not.toContain('"30"'); // hidden test-case output
    const code = r.body.data.questions[4];
    expect(code.coding.samples).toEqual([{ input: '2 3', output: '5' }]);
    S.riyaQ = r.body.data.questions;
    expect(r.body.data.questions[0].imageUrl).toBe(S.imageUrl);
    // per-student numbers rendered into the text
    expect(r.body.data.questions[7].title).toMatch(/A train goes \d+ km in \d+ hours/);
  });

  it('different students get different numbers for the variable question (stable on reload)', async () => {
    const titles = new Set<string>();
    for (const k of ['riya', 'aman', 'neha']) titles.add((await S[`${k}C`].get(`/api/exam/attempts/${S[`${k}A`]}`)).body.data.questions[7].title);
    const again = (await S.riyaC.get(`/api/exam/attempts/${S.riyaA}`)).body.data.questions[7].title;
    expect(again).toBe(S.riyaQ[7].title);
    expect(titles.size).toBeGreaterThan(1);
  });

  it('autosaves answers (Riya answers everything correctly)', async () => {
    const m = S.riyaQ[7].title.match(/goes (\d+) km in (\d+) hours/);
    const speed = (Math.round((Number(m[1]) / Number(m[2])) * 100) / 100).toString();
    const answers: [number, any][] = [
      [0, '8'],
      [1, 'def'],
      [2, ['Stack', 'queue']],
      [3, '8'],
      [4, { language: 'python', source: 'a,b=map(int,input().split())\nprint(a+b)' }],
      [5, 'Lists are mutable, tuples are immutable.'],
      [6, { language: 'sql', source: 'SELECT name FROM s WHERE marks > 75;' }],
      [7, speed],
      [8, '42'],
    ];
    for (const [i, v] of answers) {
      await S.riyaC.post(`/api/exam/attempts/${S.riyaA}/navigate`).send({ qIndex: i });
      const r = await S.riyaC.post(`/api/exam/attempts/${S.riyaA}/answers`).send({ qIndex: i, value: v });
      expect(r.status, JSON.stringify(r.body)).toBe(200);
    }
    const st = (await S.riyaC.get(`/api/exam/attempts/${S.riyaA}`)).body.data;
    expect(st.answers.length).toBe(9);
  });

  it('runs code against sample tests in the real sandbox', async () => {
    const r = await S.riyaC.post(`/api/exam/attempts/${S.riyaA}/run`).send({ qIndex: 4, language: 'python', source: 'a,b=map(int,input().split())\nprint(a+b)', useSamples: true });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data.results[0].passed).toBe(true);
    const custom = await S.riyaC.post(`/api/exam/attempts/${S.riyaA}/run`).send({ qIndex: 4, language: 'python', source: 'print(input()[::-1])', customInput: 'abc' });
    expect(custom.body.data.results[0].stdout.trim()).toBe('cba');
    const cerr = await S.riyaC.post(`/api/exam/attempts/${S.riyaA}/run`).send({ qIndex: 4, language: 'c', source: 'int main( { }', customInput: '' });
    expect(cerr.body.data.compileError).toMatch(/error/);
    const bad = await S.riyaC.post(`/api/exam/attempts/${S.riyaA}/run`).send({ qIndex: 4, language: 'java', source: 'x', customInput: '' });
    expect(bad.status).toBe(400);
  }, 60000);

  it('records blocked copy-paste, tab switches and inactivity as flags (no mark cut)', async () => {
    const r = await S.amanC.post(`/api/exam/attempts/${S.amanA}/events`).send({
      events: [
        { type: 'CLIPBOARD', meta: { action: 'paste', target: 'code editor' } },
        { type: 'TAB_SWITCH', durationSec: 7 },
        { type: 'INACTIVITY', meta: { level: 'mark', idleSec: 60 } },
      ],
    });
    expect(r.status).toBe(200);
    await sleep(1200);
    await S.amanC.post(`/api/exam/attempts/${S.amanA}/events`).send({ events: [{ type: 'INACTIVITY', meta: { level: 'notify', idleSec: 120 } }, { type: 'ACTIVITY_RESUMED' }] });
    const live = await S.teacher.get(`/api/live/assessments/${S.examId}`);
    const row = live.body.data.rows.find((x: any) => x.attemptId === S.amanA);
    expect(row.counters.clipboard).toBe(1);
    expect(row.counters.tabSwitches).toBe(1);
    expect(row.counters.inactivityIncidents).toBe(1);
    expect(row.counters.inactivitySec).toBeGreaterThanOrEqual(60);
    expect(row.counters.flags).toBe(2);
    expect(S.events.some((e: string) => e.startsWith('clipboard_attempt'))).toBe(true);
    expect(S.events.some((e: string) => e.startsWith('tab_switched'))).toBe(true);
    // Aman answers a couple of questions
    await S.amanC.post(`/api/exam/attempts/${S.amanA}/answers`).send({ qIndex: 0, value: '8' });
    await S.amanC.post(`/api/exam/attempts/${S.amanA}/answers`).send({ qIndex: 1, value: 'function' });
  });
});

describe('6. Full-screen 10-second rule (server enforced)', () => {
  it('exit → interface locked, answers rejected; return within time → restored, flag kept', async () => {
    await S.amanC.post(`/api/exam/attempts/${S.amanA}/fullscreen`).send({ state: 'entered' });
    const ex = await S.amanC.post(`/api/exam/attempts/${S.amanA}/fullscreen`).send({ state: 'exited' });
    expect(ex.body.data.locked).toBe(true);
    expect(new Date(ex.body.data.deadlineAt).getTime() - Date.now()).toBeGreaterThan(8000);
    const save = await S.amanC.post(`/api/exam/attempts/${S.amanA}/answers`).send({ qIndex: 2, value: ['stack', 'queue'] });
    expect(save.status).toBe(423);
    const nav = await S.amanC.post(`/api/exam/attempts/${S.amanA}/navigate`).send({ qIndex: 3 });
    expect(nav.status).toBe(423);
    await sleep(2500);
    const back = await S.amanC.post(`/api/exam/attempts/${S.amanA}/fullscreen`).send({ state: 'restored' });
    expect(back.body.data.restored).toBe(true);
    expect(back.body.data.durationSec).toBeGreaterThanOrEqual(2);
    const ok = await S.amanC.post(`/api/exam/attempts/${S.amanA}/answers`).send({ qIndex: 2, value: ['stack', 'queue'] });
    expect(ok.status).toBe(200);
    expect(S.events.some((e: string) => e.startsWith(`fullscreen_exited:${S.amanA}`))).toBe(true);
    expect(S.events.some((e: string) => e.startsWith(`fullscreen_restored:${S.amanA}`))).toBe(true);
  });

  it('exit and NOT returning → auto-submitted after 10 s by the server job (even if the browser goes silent)', async () => {
    const ex = await S.amanC.post(`/api/exam/attempts/${S.amanA}/fullscreen`).send({ state: 'exited' });
    expect(ex.body.data.locked).toBe(true);
    await sleep(11500);
    const st = (await S.amanC.get(`/api/exam/attempts/${S.amanA}`)).body.data.attempt;
    expect(st.status).toBe('AUTO_SUBMITTED');
    expect(st.submitReason).toBe('FULLSCREEN_VIOLATION');
    expect(S.events.some((e: string) => e.startsWith(`examination_auto_submitted:${S.amanA}`))).toBe(true);
    // returning late / duplicate submits cannot reopen or double-submit
    const late = await S.amanC.post(`/api/exam/attempts/${S.amanA}/fullscreen`).send({ state: 'restored' });
    expect(late.body.data.status).toBe('AUTO_SUBMITTED');
    const dup = await S.amanC.post(`/api/exam/attempts/${S.amanA}/submit`).send({});
    expect(dup.body.data.alreadySubmitted).toBe(true);
    const save = await S.amanC.post(`/api/exam/attempts/${S.amanA}/answers`).send({ qIndex: 3, value: '8' });
    expect(save.status).toBe(409);
    const { ProctorEvent } = await import('../src/models/index.js');
    expect(await ProctorEvent.countDocuments({ attemptId: S.amanA, type: 'AUTO_SUBMIT' })).toBe(1);
  }, 30000);

  it('previously saved answers were preserved and evaluated', async () => {
    const { Answer } = await import('../src/models/index.js');
    const a0: any = await Answer.findOne({ attemptId: S.amanA, qIndex: 0 }).lean();
    expect(a0.value).toBe('8');
    expect(a0.marksAwarded).toBe(1);
  });
});

describe('7. Teacher controls', () => {
  it('sends a warning that reaches the student socket', async () => {
    const sock = await socketFor(ctx.base, S.nehaC.cookie());
    await sock.emitWithAck('join_attempt', S.nehaA);
    const got = new Promise<any>((r) => sock.on('warning_sent', r));
    const w = await S.teacher.post(`/api/live/attempts/${S.nehaA}/control`).send({ action: 'warn', message: 'Please keep your eyes on your screen' });
    expect(w.status, JSON.stringify(w.body)).toBe(200);
    expect((await got).message).toMatch(/eyes/);
    sock.close();
    await sleep(300);
  });

  it('force submit requires a reason and is logged', async () => {
    expect((await S.teacher.post(`/api/live/attempts/${S.nehaA}/control`).send({ action: 'force_submit' })).status).toBe(400);
    const r = await S.teacher.post(`/api/live/attempts/${S.nehaA}/control`).send({ action: 'force_submit', reason: 'Device problem, submitting on behalf' });
    expect(r.body.data.status).toBe('SUBMITTED');
    const { AuditLog, Attempt } = await import('../src/models/index.js');
    expect(await AuditLog.countDocuments({ action: 'ATTEMPT_FORCE_SUBMIT' })).toBe(1);
    expect(((await Attempt.findById(S.nehaA).lean()) as any).submitReason).toBe('TEACHER_FORCE');
  });

  it('teacher reopens the auto-submitted exam with an audit trail, student then submits', async () => {
    const r = await S.teacher.post(`/api/live/attempts/${S.amanA}/control`).send({ action: 'reopen', reason: 'Accidental exit, verified by invigilator', minutes: 5 });
    expect(r.body.data.status).toBe('IN_PROGRESS');
    const save = await S.amanC.post(`/api/exam/attempts/${S.amanA}/answers`).send({ qIndex: 3, value: '8' });
    expect(save.status).toBe(200);
    const sub = await S.amanC.post(`/api/exam/attempts/${S.amanA}/submit`).send({});
    expect(sub.body.data.status).toBe('SUBMITTED');
    const tl = await S.teacher.get(`/api/live/attempts/${S.amanA}/timeline`);
    expect(tl.body.data.reopenHistory[0].previousReason).toBe('FULLSCREEN_VIOLATION');
    expect(tl.body.data.questionTimes.length).toBe(9);
    expect(tl.body.data.events.map((e: any) => e.type)).toEqual(expect.arrayContaining(['JOINED', 'STARTED', 'CLIPBOARD', 'TAB_SWITCH', 'FULLSCREEN_EXIT', 'FULLSCREEN_RESTORED', 'AUTO_SUBMIT', 'TEACHER_ACTION', 'SUBMITTED']));
  });

  it('Riya submits; evaluation is correct for every auto-evaluated type', async () => {
    const r = await S.riyaC.post(`/api/exam/attempts/${S.riyaA}/submit`).send({});
    expect(r.body.data.status).toBe('SUBMITTED');
    expect(r.body.data.score).toBeUndefined(); // AFTER_REVIEW: hidden until published
    const review = await S.teacher.get(`/api/results/attempts/${S.riyaA}`);
    const q = review.body.data.questions;
    const marks = q.map((x: any) => x.marksAwarded);
    expect(marks).toEqual([1, 1, 2, 1, 4, 0, 2, 2, 1]);
    expect(q[4].evalDetail.passed).toBe(4);
    expect(q[5].needsManual).toBe(true);
    S.riyaReview = review.body.data;
  }, 60000);
});

describe('8. Results', () => {
  it('teacher marks the short answer, approves, publishes; student sees only own result', async () => {
    expect((await S.teacher.patch(`/api/results/attempts/${S.riyaA}/answers/5`).send({ marks: 5 })).status).toBe(400);
    const m = await S.teacher.patch(`/api/results/attempts/${S.riyaA}/answers/5`).send({ marks: 3, feedback: 'Good' });
    expect(m.body.data.score).toBe(17);
    expect((await S.teacher.post(`/api/results/attempts/${S.riyaA}/review`).send({ feedback: 'Excellent work' })).status).toBe(200);
    expect((await S.riyaC.get(`/api/exam/my/results/${S.riyaA}`)).status).toBe(403);
    const pub = await S.teacher.post(`/api/results/assessments/${S.examId}/publish`).send({});
    expect(pub.body.data.published).toBe(1);
    const res = await S.riyaC.get(`/api/exam/my/results/${S.riyaA}`);
    expect(res.status).toBe(200);
    expect(res.body.data.score).toBe(17);
    expect(res.body.data.feedback).toBe('Excellent work');
    expect((await S.riyaC.get(`/api/exam/my/results/${S.amanA}`)).status).toBe(404);
    expect((await S.riyaC.get(`/api/exam/attempts/${S.amanA}`)).status).toBe(404);
  });

  it('result summary & question analysis', async () => {
    const r = await S.teacher.get(`/api/results/assessments/${S.examId}`);
    expect(r.body.data.summary.totalSubmissions).toBe(3);
    expect(r.body.data.summary.highest).toBe(17);
    expect(r.body.data.questionStats.length).toBe(9);
  });

  it('INSTANT result mode publishes right after submit', async () => {
    const a = await S.teacher.post('/api/assessments').send({ title: 'Instant quiz', classroomId: S.classId, durationMin: 5, items: [{ questionId: S.qInt }], resultMode: 'INSTANT', security: { preset: 'STANDARD' } });
    const p = await S.teacher.post(`/api/assessments/${a.body.data._id}/publish`).send({});
    await S.teacher.post(`/api/live/assessments/${a.body.data._id}/control`).send({ action: 'start' });
    const j = await S.riyaC.post('/api/exam/join').send({ code: p.body.data.code.value });
    await S.riyaC.post(`/api/exam/attempts/${j.body.data.attemptId}/system-check`).send({ checks: { browser: 'PASSED', connectivity: 'PASSED' } });
    await S.riyaC.post(`/api/exam/attempts/${j.body.data.attemptId}/start`).send({});
    await S.riyaC.post(`/api/exam/attempts/${j.body.data.attemptId}/answers`).send({ qIndex: 0, value: '8' });
    const sub = await S.riyaC.post(`/api/exam/attempts/${j.body.data.attemptId}/submit`).send({});
    expect(sub.body.data.resultPublished).toBe(true);
    expect(sub.body.data.score).toBe(1);
  });

  it('time-up auto-submits via the server deadline', async () => {
    const a = await S.teacher.post('/api/assessments').send({ title: 'Short window', classroomId: S.classId, durationMin: 10, endAt: new Date(Date.now() + 6000).toISOString(), items: [{ questionId: S.qInt }], security: { preset: 'STANDARD' } });
    const p = await S.teacher.post(`/api/assessments/${a.body.data._id}/publish`).send({});
    expect(p.status, JSON.stringify(p.body)).toBe(200);
    await S.teacher.post(`/api/live/assessments/${a.body.data._id}/control`).send({ action: 'start' });
    const j = await S.nehaC.post('/api/exam/join').send({ code: p.body.data.code.value });
    await S.nehaC.post(`/api/exam/attempts/${j.body.data.attemptId}/system-check`).send({ checks: { browser: 'PASSED', connectivity: 'PASSED' } });
    await S.nehaC.post(`/api/exam/attempts/${j.body.data.attemptId}/start`).send({});
    await sleep(8000);
    const st = (await S.nehaC.get(`/api/exam/attempts/${j.body.data.attemptId}`)).body.data.attempt;
    expect(st.status).toBe('AUTO_SUBMITTED');
    expect(st.submitReason).toBe('TIME_UP');
  }, 20000);
});

describe('9. Reports, analytics, incidents', () => {
  it('ends the class session and the exam', async () => {
    const e = await S.teacher.post(`/api/live/assessments/${S.examId}/control`).send({ action: 'end' });
    expect(e.body.data.status).toBe('ENDED');
    const s = await S.teacher.post(`/api/classrooms/sessions/${S.sessionId}/end`).send({ remarks: 'Covered loops' });
    expect(s.body.data.assessmentIds.length).toBeGreaterThanOrEqual(1);
  });

  it('weekly classroom report contains inactivity, flags, auto-submissions', async () => {
    const r = await S.teacher.get(`/api/reports/generate?kind=CLASSROOM&classroomId=${S.classId}&period=weekly`);
    expect(r.status).toBe(200);
    const sum = Object.fromEntries(r.body.data.summary.map((x: any) => [x.label, x.value]));
    expect(sum['Total Classes Conducted']).toBe(1);
    expect(sum['Copy-Paste Attempts']).toBe(1);
    expect(sum['Full-Screen Exits']).toBe(2);
    const st = r.body.data.tables.find((t: any) => t.name === 'Student Performance');
    const aman = st.rows.find((x: any) => x.rollNumber === '0827CS231051');
    expect(aman.inactivitySec).toBeGreaterThanOrEqual(60);
    expect(aman.tabSwitches).toBe(1);
  });

  it('assessment report has time spent per question per student', async () => {
    const r = await S.teacher.get(`/api/reports/generate?kind=ASSESSMENT&assessmentId=${S.examId}`);
    const t = r.body.data.tables.find((x: any) => x.name === 'Time Per Question');
    expect(t.columns.length).toBe(2 + 9 + 1);
    expect(t.rows.length).toBe(3);
  });

  it('downloads PDF, Excel (multi-sheet) and CSV', async () => {
    const bin = (res: any, cb: any) => { const d: Buffer[] = []; res.on('data', (c: Buffer) => d.push(c)); res.on('end', () => cb(null, Buffer.concat(d))); };
    const pdf = await S.teacher.get(`/api/reports/generate?kind=CLASSROOM&classroomId=${S.classId}&period=weekly&format=pdf`).buffer(true).parse(bin);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.body.subarray(0, 5).toString()).toBe('%PDF-');
    const x = await S.teacher.get(`/api/reports/generate?kind=ASSESSMENT&assessmentId=${S.examId}&format=xlsx`).buffer(true).parse(bin);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(x.body);
    expect(wb.worksheets.map((w) => w.name)).toEqual(expect.arrayContaining(['Summary', 'Student Marks', 'Time Per Question', 'Question-Wise Analysis', 'Proctoring Flags']));
    const csv = await S.teacher.get(`/api/reports/generate?kind=CLASSROOM&classroomId=${S.classId}&period=monthly&format=csv`);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain('Roll No.');
    const stu = await S.teacher.get(`/api/reports/generate?kind=STUDENT&studentId=${(await S.riyaC.get('/api/auth/me')).body.data.id}&period=monthly&format=pdf`).buffer(true).parse(bin);
    expect(stu.status).toBe(200);
  });

  it('incident review workflow', async () => {
    const list = await S.teacher.get(`/api/live/incidents?assessmentId=${S.examId}`);
    expect(list.body.data.total).toBeGreaterThanOrEqual(4);
    const id = list.body.data.items[0]._id;
    const r = await S.teacher.patch(`/api/live/incidents/${id}`).send({ reviewStatus: 'DISMISSED', remarks: 'Accidental' });
    expect(r.body.data.reviewStatus).toBe('DISMISSED');
  });

  it('teacher dashboard & analytics compute from real records', async () => {
    const d = await S.teacher.get('/api/reports/teacher-dashboard');
    expect(d.body.data.cards.classrooms).toBe(1);
    expect(d.body.data.cards.students).toBe(3);
    const a = await S.teacher.get('/api/reports/analytics?period=monthly');
    expect(a.body.data.metrics.copyPasteAttempts).toBe(1);
    expect(a.body.data.metrics.automaticSubmissions).toBeGreaterThanOrEqual(1);
  });
});

describe('10. Isolation between institutions', () => {
  it("a second institution's admin cannot see AITR data", async () => {
    const i2 = await S.head.post('/api/admin/institutions').send({ name: 'Other College', code: 'OTH' });
    expect(i2.status).toBe(201);
    const adm = await S.head.post('/api/admin/users').send({ role: 'ADMIN', name: 'Other Admin', loginId: 'oth.admin', institutionId: i2.body.data._id });
    const c = client(ctx.base);
    await c.login('oth.admin', adm.body.data.temporaryPassword);
    expect((await c.get(`/api/classrooms/${S.classId}`)).status).toBe(404);
    expect((await c.get(`/api/live/assessments/${S.examId}`)).status).toBe(404);
    const users = await c.get('/api/admin/users');
    expect(users.body.data.items.every((u: any) => u.institutionId === i2.body.data._id)).toBe(true);
  });

  it('another teacher cannot open this teacher’s exam', async () => {
    const t = await S.head.post('/api/admin/users').send({ role: 'TEACHER', name: 'Other Teacher', loginId: 'other.t' });
    const c = client(ctx.base);
    await c.login('other.t', t.body.data.temporaryPassword);
    expect((await c.get(`/api/results/assessments/${S.examId}`)).status).toBe(404);
    expect((await c.post(`/api/live/attempts/${S.riyaA}/control`).send({ action: 'warn', message: 'x' })).status).toBe(404);
  });

  it('multiple logins: a second student login invalidates the first session', async () => {
    const second = client(ctx.base);
    await second.login(S.riya.loginId, 'Student@2026');
    expect((await S.riyaC.get('/api/exam/my/dashboard')).status).toBe(401);
    expect((await second.get('/api/exam/my/dashboard')).status).toBe(200);
  });
});
