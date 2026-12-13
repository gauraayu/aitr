/**
 * Animated Virtual Examination Hall — browser end-to-end test with real joining.
 * 60 students self-register (verified against an uploaded institution list → auto-mapped into the saved academic group),
 * join with the real code, and the teacher's hall fills seat by seat over Socket.IO. Statuses come from real API events.
 * Screenshots: 0/60, 18/60, 58/60, student monitoring panel. All names are clearly test data.
 */
import { test, expect, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import fs from 'node:fs';

const BASE = process.env.WEB_URL ?? 'http://localhost:3000';
const H = { 'x-requested-with': 'aitr-portal' };
const SHOTS = 'screenshots';
fs.mkdirSync(SHOTS, { recursive: true });
const S: Record<string, any> = { students: [] as any[] };
const FIRST = ['Aarav', 'Diya', 'Kabir', 'Isha', 'Rohan', 'Ananya', 'Vihaan', 'Saanvi', 'Arjun', 'Meera', 'Kavya', 'Tushar', 'Riya', 'Aditya', 'Neha', 'Pranav', 'Sneha', 'Yash', 'Tanvi', 'Karan'];
const LAST = ['Sharma', 'Verma', 'Patel', 'Iyer', 'Gupta', 'Reddy', 'Singh', 'Mehta', 'Joshi', 'Nair', 'Goyal', 'Shah'];
const stamp = Date.now().toString().slice(-5);
const roll = (i: number) => `TST${stamp}${String(i).padStart(3, '0')}`;
const enr = (i: number) => `EN-TEST-${stamp}-${String(i).padStart(3, '0')}`;

async function api(req: APIRequestContext, method: 'get' | 'post' | 'patch', path: string, data?: any) {
  const r = await req[method](`${BASE}/api${path}`, { headers: H, data });
  const body = await r.json().catch(() => ({}));
  return { status: r.status(), body };
}
async function loginReq(browser: Browser, id: string, pw: string) {
  const ctx = await browser.newContext();
  const r = await api(ctx.request, 'post', '/auth/login', { identifier: id, password: pw });
  expect(r.status, `login ${id}: ${JSON.stringify(r.body)}`).toBe(200);
  return ctx;
}
const shot = (p: Page, name: string) => p.screenshot({ path: `${SHOTS}/${name}.png` });

test.describe.configure({ mode: 'serial' });
test.setTimeout(240_000);

test('setup: institution list, saved academic group, 60 one-time registrations (auto-mapped)', async ({ browser }) => {
  const admin = await loginReq(browser, 'demo.headadmin', 'Demo@1234');
  const csv = ['Enrollment Number,Roll Number,Full Name,Course,Branch,Academic Year,Semester,Section', ...Array.from({ length: 60 }, (_, i) => `${enr(i + 1)},${roll(i + 1)},Test Student ${i + 1},B.Tech,CSE,Third Year,5,T${stamp}`)].join('\n');
  const up = await admin.request.post(`${BASE}/api/students/master-list`, { headers: H, multipart: { file: { name: 'master.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) } } });
  expect(up.status()).toBe(200);
  expect((await up.json()).data.saved).toBe(60);

  S.teacher = await loginReq(browser, 'demo.teacher', 'Demo@1234');
  const g = await api(S.teacher.request, 'post', '/classrooms', { name: `B.Tech CSE — Third Year — Section T${stamp}`, course: 'B.Tech', branch: 'CSE', academicYear: 'Third Year', semester: 5, section: `T${stamp}`, subject: 'Python Programming', room: 'Lab 02', capacity: 120 });
  expect(g.status).toBe(201);
  S.groupId = g.body.data._id;

  for (let i = 1; i <= 60; i++) {
    const ctx = await browser.newContext();
    const name = `${FIRST[i % FIRST.length]} ${LAST[(i * 7) % LAST.length]} (Test ${i})`;
    const reg = await api(ctx.request, 'post', '/auth/register', { name, email: `t${stamp}.${i}@test.local`, password: 'Student@2026', confirmPassword: 'Student@2026', enrollmentNumber: enr(i), rollNumber: roll(i), course: 'B.Tech', branch: 'CSE', academicYear: 'Third Year', semester: 5, section: `T${stamp}` });
    expect(reg.status, JSON.stringify(reg.body)).toBe(201);
    expect(reg.body.data.approved).toBe(true); // verified against the institution list
    expect(reg.body.data.groups).toBe(1); // mapped into the saved group automatically
    expect((await api(ctx.request, 'post', '/auth/login', { identifier: enr(i), password: 'Student@2026' })).status).toBe(200); // login with enrollment number
    S.students.push({ ctx, name, roll: roll(i) });
  }
  const dup = await api(S.students[0].ctx.request, 'post', '/auth/register', { name: 'Someone Else', email: `dup${stamp}@test.local`, password: 'Student@2026', enrollmentNumber: enr(1), rollNumber: `X${stamp}`, course: 'B.Tech', branch: 'CSE', academicYear: 'Third Year', semester: 5, section: 'A' });
  expect(dup.status).toBe(409);
  expect(dup.body.error.message).toMatch(/already registered|already exists/i);

  const qs = await api(S.teacher.request, 'get', '/questions?limit=50');
  const list = (qs.body.data.items ?? qs.body.data) as any[];
  const items = list.filter((q) => ['INTEGER', 'NUMERICAL', 'FILL_BLANK', 'OUTPUT_PREDICTION'].includes(q.type)).slice(0, 4).map((q) => ({ questionId: q._id }));
  expect(items.length).toBeGreaterThan(0);
  const a = await api(S.teacher.request, 'post', '/assessments', { title: 'Python Programming — Lab Test 05', classroomId: S.groupId, kind: 'PRACTICAL', mode: 'ASSESSMENT', durationMin: 40, expectedStudents: 60, items, resultMode: 'INSTANT', security: { preset: 'STRICT', webcamMonitoring: true, gazeDetection: true } });
  expect(a.status, JSON.stringify(a.body)).toBe(201);
  expect(a.body.data.security.webcamMonitoring).toBe(false); // camera is always off in Assessment mode
  S.examId = a.body.data._id;
  const p = await api(S.teacher.request, 'post', `/assessments/${S.examId}/publish`, {});
  expect(p.status, JSON.stringify(p.body)).toBe(200);
  S.code = p.body.data.code?.value ?? p.body.data.code;
  expect(S.code).toMatch(/^[A-Z0-9]{6,}$/);
});

async function join(i: number) {
  const s = S.students[i];
  const j = await api(s.ctx.request, 'post', '/exam/join', { code: S.code });
  expect([200, 201]).toContain(j.status);
  s.attemptId = j.body.data.attemptId;
  await api(s.ctx.request, 'post', `/exam/attempts/${s.attemptId}/system-check`, { checks: { browser: 'PASSED', connectivity: 'PASSED', fullscreen: 'PASSED', camera: 'NOT_REQUIRED' } });
  return j;
}

test('live hall fills seat by seat: 0/60 → 18/60 → 58/60 with real statuses', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1680, height: 1050 }, storageState: await S.teacher.storageState() });
  const page = await ctx.newPage();
  S.page = page;
  await page.goto(`/teacher/live/${S.examId}`);
  await expect(page.getByTestId('virtual-classroom')).toBeVisible();
  await expect(page.getByTestId('classroom-board')).toContainText(S.code);
  await expect(page.getByTestId('classroom-board')).toContainText('40 Minutes');
  await expect(page.getByTestId('teacher-desk')).toBeVisible();
  await expect(page.getByTestId('joined-count')).toHaveText('0');
  await expect(page.getByTestId('joined-counter')).toContainText('/60');
  await expect(page.locator('[data-state=empty]')).toHaveCount(60);
  await page.waitForTimeout(600);
  await shot(page, 'hall-01-empty-0of60');

  for (let i = 0; i < 18; i++) {
    await join(i);
    if (i < 3) await expect(page.getByTestId('joined-count')).toHaveText(String(i + 1)); // counter rises one by one, no refresh
  }
  await expect(page.getByTestId('joined-count')).toHaveText('18');
  await expect(page.getByTestId('seat-1')).toHaveAttribute('data-roll', S.students[0].roll);
  await expect(page.getByTestId('seat-18')).toHaveAttribute('data-roll', S.students[17].roll);
  await expect(page.getByTestId('seat-18').getByTestId('seat-tag')).toHaveText(/Just joined/);
  await expect(page.getByTestId('live-feed')).toContainText(`${S.students[17].name} (${S.students[17].roll}) joined`);
  await expect(page.locator('[data-state=empty]')).toHaveCount(42);
  await page.waitForTimeout(700);
  await shot(page, 'hall-02-arriving-18of60');

  // reconnect keeps the same seat
  const again = await join(2);
  expect(again.body.data.resumed).toBe(true);
  await page.waitForTimeout(400);
  await expect(page.getByTestId('joined-count')).toHaveText('18');
  await expect(page.getByTestId('seat-3')).toHaveAttribute('data-roll', S.students[2].roll);

  for (let i = 18; i < 58; i++) await join(i);
  await expect(page.getByTestId('joined-count')).toHaveText('58');

  // teacher starts; students begin writing
  await page.getByTestId('start-exam').click();
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByTestId('live-badge')).toBeVisible();
  for (let i = 0; i < 58; i++) await api(S.students[i].ctx.request, 'post', `/exam/attempts/${S.students[i].attemptId}/start`, {});

  // real events → desk colours
  const ev = (i: number, events: any[]) => api(S.students[i].ctx.request, 'post', `/exam/attempts/${S.students[i].attemptId}/events`, { events });
  await ev(4, [{ type: 'TAB_SWITCH', durationSec: 6 }]); // orange
  await ev(22, [{ type: 'TAB_SWITCH', durationSec: 4 }]);
  await ev(8, [{ type: 'INACTIVITY', meta: { level: 'mark', idleSec: 120 } }]); // yellow
  await ev(31, [{ type: 'INACTIVITY', meta: { level: 'mark', idleSec: 75 } }]);
  await ev(15, [{ type: 'CLIPBOARD', meta: { action: 'paste', target: 'answer' } }]);
  for (const i of [11, 27, 40]) {
    await api(S.students[i].ctx.request, 'post', `/exam/attempts/${S.students[i].attemptId}/answers`, { qIndex: 0, value: '1' });
    await api(S.students[i].ctx.request, 'post', `/exam/attempts/${S.students[i].attemptId}/submit`, {}); // blue, laptop closed
  }
  // a real browser tab for one student connects to Socket.IO and closes → grey (offline · saved)
  const off = await browser.newContext({ storageState: await S.students[35].ctx.storageState() });
  const offPage = await off.newPage();
  await offPage.goto(`/exam/${S.students[35].attemptId}`);
  await offPage.waitForTimeout(2500);
  await off.close();
  // full-screen exit → red with countdown
  await api(S.students[12].ctx.request, 'post', `/exam/attempts/${S.students[12].attemptId}/fullscreen`, { state: 'exited' });

  await expect(page.getByTestId('seat-13')).toHaveAttribute('data-state', 'fullscreen');
  await expect(page.getByTestId('seat-13').getByTestId('seat-tag')).toHaveText(/Back in \d+s/);
  await expect(page.getByTestId('seat-5')).toHaveAttribute('data-state', 'tab');
  await expect(page.getByTestId('seat-9')).toHaveAttribute('data-state', 'inactive');
  await expect(page.getByTestId('seat-9').getByTestId('seat-tag')).toHaveText(/Idle 2m/);
  await expect(page.getByTestId('seat-12')).toHaveAttribute('data-state', 'submitted');
  await expect(page.getByTestId('seat-36')).toHaveAttribute('data-state', 'offline', { timeout: 10_000 });
  await expect(page.getByTestId('seat-1')).toHaveAttribute('data-state', 'active');
  await expect(page.locator('[data-state=empty]')).toHaveCount(2);
  await expect(page.getByTestId('pill-count-submitted')).toHaveText('3');
  await expect(page.getByTestId('seat-16').getByTestId('seat-flags')).toHaveText('1');
  await shot(page, 'hall-03-running-58of60');

  // the 10-second rule is enforced by the server: the red desk turns purple (auto-submitted)
  await expect(page.getByTestId('seat-13')).toHaveAttribute('data-state', 'auto', { timeout: 20_000 });

  // status pill acts as a filter
  await page.getByTestId('pill-tab').click();
  await expect(page.getByTestId('pill-tab')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('pill-tab').click();
});

test('click a desk → two-column monitoring panel, live timeline, warning reaches the student', async () => {
  const page: Page = S.page;
  await page.getByTestId('seat-16').click({ timeout: 10_000 });
  const panel = page.getByTestId('monitor-panel');
  await expect(panel).toBeVisible();
  await expect(page.getByTestId('monitor-name')).toHaveText(S.students[15].name);
  await expect(page.getByTestId('monitor-roll')).toHaveText(S.students[15].roll);
  await expect(page.getByTestId('monitor-metrics')).toContainText('Copy-paste attempts');
  await expect(page.getByTestId('monitor-metrics')).toContainText('Off for this test'); // camera off in Assessment mode
  await expect(page.getByTestId('timeline')).toContainText('Paste blocked');
  await page.waitForTimeout(500);
  await shot(page, 'hall-04-student-panel');

  // live update without refresh: a new tab switch appears in the open panel
  await api(S.students[15].ctx.request, 'post', `/exam/attempts/${S.students[15].attemptId}/events`, { events: [{ type: 'TAB_SWITCH', durationSec: 3 }] });
  await expect(page.getByTestId('timeline')).toContainText('Browser tab switched');

  await page.getByTestId('panel-warn').click();
  await page.getByTestId('warn-text').fill('Please stay on the examination page.');
  await page.getByTestId('warn-send').click();
  await expect(panel).toContainText('Teacher warning');
  await expect(page.getByTestId('monitor-metrics')).toContainText(/Warnings\s*1/);
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
});

test('end examination → leaderboard podium for the published instant results', async () => {
  const page: Page = S.page;
  await page.getByTestId('end-exam').click();
  await page.getByTestId('confirm-ok').click();
  await expect(page.locator('[data-state=submitted], [data-state=auto]')).toHaveCount(58, { timeout: 20_000 });
  const lb = await api(S.teacher.request, 'get', `/leaderboard/assessment/${S.examId}`);
  expect(lb.status).toBe(200);
  expect(lb.body.data.ranking.length).toBeGreaterThan(0);
  // equal marks share a rank (1, 1, 3 policy)
  const ranks = lb.body.data.ranking.map((r: any) => r.rank);
  expect(ranks[0]).toBe(1);
  for (let i = 1; i < ranks.length; i++) expect(ranks[i] === ranks[i - 1] || ranks[i] === i + 1).toBe(true);
});
