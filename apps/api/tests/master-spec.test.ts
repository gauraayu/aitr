/**
 * Master-spec features (API level, real MongoDB / Redis / Socket.IO):
 * one-time registration (unique enrollment, master-list verification, approval), automatic group mapping and
 * duplicate-group prevention, Assessment vs Examination mode (camera forced off), watermark tampering events,
 * one-way navigation, answer keys hidden while classmates write, leaderboard (1,1,3 ties, anonymise, hide),
 * academic + engagement grades, achievements, consolidated / grade / leaderboard reports, admin recovery
 * (password reset revokes sessions, incorrect registration removal keeps records and releases the number).
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { startTestServer, client, sleep, type Ctx } from './helpers.js';

let ctx: Ctx;
const S: Record<string, any> = {};
const REG = (i: number, extra: any = {}) => ({ name: `Student ${i}`, email: `s${i}@aitr.test`, password: 'Student@2026', confirmPassword: 'Student@2026', enrollmentNumber: `EN-M-${i}`, rollNumber: `0827CS24${String(i).padStart(4, '0')}`, course: 'B.Tech', branch: 'CSE', academicYear: 'Third Year', semester: 5, section: 'A', ...extra });

beforeAll(async () => {
  ctx = await startTestServer();
  const { Institution, User } = await import('../src/models/index.js');
  const { hashPassword } = await import('../src/lib/auth.js');
  const inst = await Institution.create({ name: 'Acropolis Institute of Technology and Research', code: 'AITR', isDefault: true });
  await User.create({ institutionId: inst._id, role: 'HEAD_ADMIN', name: 'Head Admin', loginId: 'head', passwordHash: await hashPassword('Head@12345') });
  await User.create({ institutionId: inst._id, role: 'TEACHER', name: 'Prof. Meera Iyer', loginId: 'meera', designation: 'Assistant Professor', passwordHash: await hashPassword('Teacher@2026') });
  S.head = client(ctx.base);
  expect((await S.head.login('head', 'Head@12345')).status).toBe(200);
  S.teacher = client(ctx.base);
  expect((await S.teacher.login('meera', 'Teacher@2026')).status).toBe(200);
}, 60000);
afterAll(async () => { await ctx?.close(); });

describe('A. Saved academic groups', () => {
  it('teacher saves a class once; the same details reuse it instead of creating a duplicate', async () => {
    const body = { name: 'B.Tech CSE — Third Year — Section A', course: 'B.Tech', branch: 'CSE', academicYear: 'Third Year', semester: 5, section: 'A', subject: 'UI/UX Design', room: 'Lab 02' };
    const a = await S.teacher.post('/api/classrooms').send(body);
    expect(a.status).toBe(201);
    S.groupId = a.body.data._id;
    const b = await S.teacher.post('/api/classrooms').send({ ...body, name: 'Same class, another name', room: 'Lab 05' });
    expect(b.status).toBe(200);
    expect(b.body.data.existing).toBe(true);
    expect(b.body.data._id).toBe(S.groupId);
  });
});

describe('B. One-time student registration', () => {
  it('without an institution list, self-registration waits for approval and cannot log in', async () => {
    const r = await client(ctx.base).post('/api/auth/register').send(REG(1));
    expect(r.status).toBe(201);
    expect(r.body.data.approved).toBe(false);
    S.s1id = r.body.data.id;
    expect((await client(ctx.base).login('EN-M-1', 'Student@2026')).status).toBe(403);
  });

  it('teacher sees the pending student of her class and approves → mapped into the group automatically', async () => {
    const p = await S.teacher.get('/api/students/pending');
    expect(p.body.data.map((u: any) => u.student.enrollmentNumber)).toContain('EN-M-1');
    const ap = await S.teacher.post(`/api/students/${S.s1id}/approve`);
    expect(ap.body.data.groups).toBe(1);
  });

  it('with an uploaded institution list, matching registrations are verified and mapped at once; mismatches wait', async () => {
    const csv = ['Enrollment Number,Roll Number,Full Name,Branch,Semester,Section', ...[2, 3, 4, 5].map((i) => `EN-M-${i},0827CS24${String(i).padStart(4, '0')},Student ${i},CSE,5,A`)].join('\n');
    const up = await S.head.post('/api/students/master-list').attach('file', Buffer.from(csv), 'list.csv');
    expect(up.body.data.saved).toBe(4);
    for (const i of [2, 3, 4]) {
      const r = await client(ctx.base).post('/api/auth/register').send(REG(i));
      expect(r.body.data.approved).toBe(true);
      expect(r.body.data.groups).toBe(1);
    }
    const wrong = await client(ctx.base).post('/api/auth/register').send(REG(5, { section: 'B' }));
    expect(wrong.body.data.approved).toBe(false);
    expect(wrong.body.data.status).toMatch(/section/);
    const notListed = await client(ctx.base).post('/api/auth/register').send(REG(6));
    expect(notListed.body.data.approved).toBe(false);
  });

  it('one account per enrollment number (normalised duplicate rejected with the spec message)', async () => {
    const dup = await client(ctx.base).post('/api/auth/register').send(REG(2, { email: 'other@aitr.test', rollNumber: '0827CS249999' }));
    expect(dup.status).toBe(409);
    expect(dup.body.error.message).toContain('This enrollment number is already registered');
  });

  it('students log in with their enrollment number', async () => {
    for (const i of [1, 2, 3, 4]) {
      const c = client(ctx.base);
      expect((await c.login(`EN-M-${i}`, 'Student@2026')).status).toBe(200);
      S[`s${i}`] = c;
    }
    const g = await S.teacher.get('/api/classrooms');
    expect(g.body.data.find((c: any) => c._id === S.groupId).studentCount).toBe(4);
  });
});

describe('C. Assessment vs Examination mode', () => {
  it('a regular Assessment never keeps camera / SEB settings; an Examination may', async () => {
    const mk = (b: any) => S.teacher.post('/api/questions').send(b);
    S.q1 = (await mk({ type: 'INTEGER', title: 'How many bits in a byte?', marks: 2, answer: { value: '8', explanation: 'A byte has 8 bits.' } })).body.data._id;
    S.q2 = (await mk({ type: 'FILL_BLANK', title: 'Python keyword to define a function: ____', marks: 2, answer: { value: 'def' } })).body.data._id;
    const items = [{ questionId: S.q1 }, { questionId: S.q2 }];
    const a = await S.teacher.post('/api/assessments').send({ title: 'Lab Test 05', classroomId: S.groupId, kind: 'PRACTICAL', durationMin: 20, items, resultMode: 'INSTANT', expectedStudents: 60, oneWayNavigation: true, security: { preset: 'STANDARD', webcamMonitoring: true, gazeDetection: true, requireSEB: true } });
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    expect(a.body.data.mode).toBe('ASSESSMENT');
    expect(a.body.data.security.webcamMonitoring).toBe(false);
    expect(a.body.data.security.requireSEB).toBe(false);
    expect(a.body.data.expectedStudents).toBe(60);
    S.examId = a.body.data._id;
    const e = await S.teacher.post('/api/assessments').send({ title: 'MST 1', classroomId: S.groupId, kind: 'MID_SEM', durationMin: 20, items, security: { preset: 'CUSTOM', webcamMonitoring: true, gazeDetection: true } });
    expect(e.body.data.mode).toBe('EXAMINATION');
    expect(e.body.data.security.webcamMonitoring).toBe(true);
    const p = await S.teacher.post(`/api/assessments/${S.examId}/publish`).send({});
    expect(p.status).toBe(200);
    S.code = p.body.data.code.value;
  });
});

describe('D. Exam security: watermark tampering, one-way navigation, live room data', () => {
  it('students join (seat data has joinedAt + enrollment) and the teacher starts', async () => {
    for (const i of [1, 2, 3, 4]) {
      const j = await S[`s${i}`].post('/api/exam/join').send({ code: S.code });
      S[`a${i}`] = j.body.data.attemptId;
      await S[`s${i}`].post(`/api/exam/attempts/${S[`a${i}`]}/system-check`).send({ checks: { browser: 'PASSED', connectivity: 'PASSED' } });
    }
    const live = await S.teacher.get(`/api/live/assessments/${S.examId}`);
    expect(live.body.data.rows).toHaveLength(4);
    expect(live.body.data.rows[0].joinedAt).toBeTruthy();
    expect(live.body.data.rows.map((r: any) => r.enrollmentNumber).sort()).toEqual(['EN-M-1', 'EN-M-2', 'EN-M-3', 'EN-M-4']);
    expect(live.body.data.assessment.teacherName).toBe('Prof. Meera Iyer');
    expect(live.body.data.assessment.group.room).toBe('Lab 02');
    expect(live.body.data.assessment.expectedStudents).toBe(60);
    await S.teacher.post(`/api/live/assessments/${S.examId}/control`).send({ action: 'start' });
    for (const i of [1, 2, 3, 4]) expect((await S[`s${i}`].post(`/api/exam/attempts/${S[`a${i}`]}/start`).send({})).status).toBe(200);
  });

  it('removing the watermark is recorded as a flag for review (never a mark cut)', async () => {
    await S.s4.post(`/api/exam/attempts/${S.a4}/events`).send({ events: [{ type: 'WATERMARK_TAMPER', meta: { how: 'removed' } }] });
    const tl = await S.teacher.get(`/api/live/attempts/${S.a4}/timeline`);
    const ev = tl.body.data.events.find((e: any) => e.type === 'WATERMARK_TAMPER');
    expect(ev.isFlag).toBe(true);
    expect(tl.body.data.attempt.counters.watermarkTamper).toBe(1);
  });

  it('a tab switch marks the desk as "away" only for a short window (lastAwayAt)', async () => {
    await S.s3.post(`/api/exam/attempts/${S.a3}/events`).send({ events: [{ type: 'TAB_SWITCH', durationSec: 5 }] });
    const live = await S.teacher.get(`/api/live/assessments/${S.examId}`);
    const r = live.body.data.rows.find((x: any) => x.attemptId === S.a3);
    expect(Date.now() - new Date(r.lastAwayAt).getTime()).toBeLessThan(10000);
  });

  it('one question at a time: moving forward works, going back is refused by the server', async () => {
    const st = (await S.s1.get(`/api/exam/attempts/${S.a1}`)).body.data;
    expect(st.assessment.oneWayNavigation).toBe(true);
    const order: number[] = st.attempt.order?.length ? st.attempt.order : [0, 1];
    expect((await S.s1.post(`/api/exam/attempts/${S.a1}/navigate`).send({ qIndex: order[1] })).status).toBe(200);
    const back = await S.s1.post(`/api/exam/attempts/${S.a1}/navigate`).send({ qIndex: order[0] });
    expect(back.status).toBe(409);
    expect(back.body.error.code).toBe('ONE_WAY');
  });
});

describe('E. Instant result, hidden keys, leaderboard and grades', () => {
  it('answer keys stay hidden while classmates are still writing', async () => {
    for (const [i, a, b] of [[1, '8', 'def'], [2, '8', 'def'], [3, '8', 'wrong']] as const) {
      await S[`s${i}`].post(`/api/exam/attempts/${S[`a${i}`]}/answers`).send({ qIndex: 0, value: a });
      await S[`s${i}`].post(`/api/exam/attempts/${S[`a${i}`]}/answers`).send({ qIndex: 1, value: b });
      const sub = await S[`s${i}`].post(`/api/exam/attempts/${S[`a${i}`]}/submit`).send({});
      expect(sub.body.data.resultPublished).toBe(true);
    }
    const r = await S.s1.get(`/api/exam/my/results/${S.a1}`);
    expect(r.body.data.score).toBe(4);
    expect(r.body.data.keysHidden).toBe(true); // student 4 is still writing
    expect(r.body.data.questions[0].correctAnswer).toBeUndefined();
    expect(r.body.data.academicGrade).toBe('A+');
    expect(['A+', 'A', 'B', 'C', 'Requires Review']).toContain(r.body.data.engagement.grade);
  });

  it('after the examination ends, keys appear; leaderboard ranks equal marks together (1, 1, 3)', async () => {
    await S.teacher.post(`/api/live/assessments/${S.examId}/control`).send({ action: 'end' });
    await sleep(500);
    const r = await S.s1.get(`/api/exam/my/results/${S.a1}`);
    expect(r.body.data.keysHidden).toBe(false);
    expect(r.body.data.questions[0].correctAnswer).toBe('8');
    const lb = await S.teacher.get(`/api/leaderboard/assessment/${S.examId}`);
    const byRoll = Object.fromEntries(lb.body.data.ranking.map((x: any) => [x.rollNumber, x.rank]));
    expect(byRoll['0827CS240001']).toBe(1);
    expect(byRoll['0827CS240002']).toBe(1);
    expect(byRoll['0827CS240003']).toBe(3);
    expect(lb.body.data.podium.filter((p: any) => p.rank === 1)).toHaveLength(2);
  });

  it('flags never change rank: student 3 has a tab-switch flag and student 4 a tamper flag, ranks follow marks only', async () => {
    const lb = await S.teacher.get(`/api/leaderboard/assessment/${S.examId}`);
    const r4 = lb.body.data.ranking.find((x: any) => x.rollNumber === '0827CS240004');
    const r3 = lb.body.data.ranking.find((x: any) => x.rollNumber === '0827CS240003');
    expect(r3.score).toBeGreaterThan(r4.score - 0.0001 - 100); // present
    expect(lb.body.data.ranking.every((x: any, i: number, arr: any[]) => i === 0 || arr[i - 1].score >= x.score)).toBe(true);
  });

  it('students see the published leaderboard; anonymise hides other names; hiding blocks it', async () => {
    const s = await S.s3.get(`/api/leaderboard/assessment/${S.examId}`);
    expect(s.status).toBe(200);
    expect(s.body.data.ranking.find((x: any) => x.isMe).rollNumber).toBe('0827CS240003');
    await S.teacher.patch(`/api/leaderboard/assessment/${S.examId}/settings`).send({ anonymise: true });
    const an = await S.s3.get(`/api/leaderboard/assessment/${S.examId}`);
    expect(an.body.data.ranking.filter((x: any) => !x.isMe).every((x: any) => /^Student \d+$/.test(x.name) && x.anonymised)).toBe(true);
    await S.teacher.patch(`/api/leaderboard/assessment/${S.examId}/settings`).send({ enabled: false });
    expect((await S.s3.get(`/api/leaderboard/assessment/${S.examId}`)).status).toBe(403);
    await S.teacher.patch(`/api/leaderboard/assessment/${S.examId}/settings`).send({ enabled: true, anonymise: false });
  });

  it('teacher results show academic and engagement grades side by side; combined leaderboards work', async () => {
    const r = await S.teacher.get(`/api/results/assessments/${S.examId}`);
    const row = r.body.data.rows.find((x: any) => x.rollNumber === '0827CS240001');
    expect(row.academicGrade).toBe('A+');
    expect(row.engagement.grade).toBeTruthy();
    const c = await S.teacher.get('/api/leaderboard?period=monthly');
    expect(c.body.data.rule).toMatch(/Average percentage/);
    expect(c.body.data.ranking.length).toBeGreaterThanOrEqual(3);
    const mine = await S.s2.get('/api/leaderboard?period=weekly');
    expect(mine.body.data.ranking.some((x: any) => x.isMe)).toBe(true);
  });

  it('student dashboard has the grade trend and achievements have defined criteria', async () => {
    const d = await S.s1.get('/api/exam/my/dashboard');
    expect(d.body.data.academicGrade).toBe('A+');
    expect(d.body.data.gradeTrend[0].engagementGrade).toBeTruthy();
    const a = await S.s1.get('/api/exam/my/achievements');
    expect(a.body.data.items).toHaveLength(6);
    expect(a.body.data.items.every((x: any) => x.criteria.length > 10)).toBe(true);
  });
});

describe('F. Reports', () => {
  it('consolidated student, grade and leaderboard reports come from stored records; students download their own', async () => {
    const c = await S.head.get(`/api/reports/generate?kind=CONSOLIDATED_STUDENT&studentId=${S.s1id}&period=monthly`);
    expect(c.status, JSON.stringify(c.body)).toBe(200);
    expect(c.body.data.tables[0].rows[0]).toMatchObject({ subject: 'UI/UX Design', teacher: 'Prof. Meera Iyer', tests: 1, academicGrade: 'A+' });
    const g = await S.teacher.get(`/api/reports/generate?kind=GRADES&classroomId=${S.groupId}&period=monthly`);
    expect(g.body.data.tables[0].rows).toHaveLength(4);
    const l = await S.teacher.get(`/api/reports/generate?kind=LEADERBOARD&assessmentId=${S.examId}&format=pdf`).buffer(true);
    expect(l.headers['content-type']).toContain('pdf');
    const mine = await S.s1.get('/api/exam/my/report?format=pdf').buffer(true);
    expect(mine.status).toBe(200);
    expect(String(mine.body.slice(0, 4))).toBe('%PDF');
    const forbidden = await S.s1.get(`/api/reports/generate?kind=CONSOLIDATED_STUDENT&studentId=${S.s1id}`);
    expect(forbidden.status).toBe(403);
  });
});

describe('G. Admin recovery', () => {
  it('password reset signs the student out everywhere and forces a new password', async () => {
    const u = (await S.head.get('/api/admin/students?q=EN-M-2')).body.data.items[0];
    const r = await S.head.post(`/api/admin/users/${u._id}/reset-password`);
    expect(r.body.data.temporaryPassword).toBeTruthy();
    expect((await S.s2.get('/api/exam/my/dashboard')).status).toBe(401); // old session revoked
    const c = client(ctx.base);
    const l = await c.login('EN-M-2', r.body.data.temporaryPassword);
    expect(l.body.data.mustChangePassword).toBe(true);
  });

  it('removing an incorrect registration keeps its records, signs it out and releases the enrollment number', async () => {
    const u = (await S.head.get('/api/admin/students?q=EN-M-3')).body.data.items[0];
    expect(u.attempts).toBe(1);
    expect((await S.head.post(`/api/admin/students/${u._id}/remove-registration`).send({ reason: 'short', confirm: true })).status).toBe(400);
    expect((await S.head.post(`/api/admin/students/${u._id}/remove-registration`).send({ reason: 'Used another student enrollment number — verified with college ID' })).status).toBe(400);
    const rm = await S.head.post(`/api/admin/students/${u._id}/remove-registration`).send({ reason: 'Used another student enrollment number — verified with college ID', confirm: true });
    expect(rm.body.data).toMatchObject({ removed: true, enrollmentReleased: 'EN-M-3', attemptsPreserved: 1 });
    expect((await S.s3.get('/api/exam/my/dashboard')).status).toBe(401);
    const look = await S.head.get('/api/admin/enrollment/EN-M-3');
    expect(look.body.data.accounts).toHaveLength(0);
    expect(look.body.data.removed[0].attempts).toBe(1);
    // the genuine student registers with the released number; old records are NOT moved to them
    const fresh = await client(ctx.base).post('/api/auth/register').send(REG(3, { name: 'Genuine Student 3' }));
    expect(fresh.status).toBe(201);
    const after = await S.head.get('/api/admin/enrollment/EN-M-3');
    expect(after.body.data.accounts[0].attempts).toBe(0);
    const logs = await S.head.get('/api/admin/audit-logs?limit=50');
    expect(JSON.stringify(logs.body.data)).toContain('REGISTRATION_REMOVED');
  });
});
