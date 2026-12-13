/**
 * Browser end-to-end test of the complete workflow (real UI, real API, real sandbox, real Socket.IO):
 * Teacher logs in → creates classroom → adds students → question bank / on-the-spot questions with answers →
 * creates test with security settings → code generated → students join → system check → teacher starts →
 * exam in full screen → copy-paste blocked → teacher warning → full-screen exit + return → exit and auto-submit after 10 s →
 * coding question in Monaco runs in sandbox → evaluation → teacher review → publish → student result → reports download.
 */
import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import fs from 'node:fs';

const PW = 'Demo@1234';
const SHOTS = 'screenshots';
fs.mkdirSync(SHOTS, { recursive: true });
const shot = (p: Page, name: string) => p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false });
const S: Record<string, any> = {};

async function login(page: Page, id: string, pw: string) {
  await page.goto('/login');
  await page.fill('input[name=identifier]', id);
  await page.fill('input[name=password]', pw);
  await page.click('button[type=submit]');
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15000 });
}
async function newCtx(browser: any): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext();
  return { ctx, page: await ctx.newPage() };
}

test.describe.configure({ mode: 'serial' });

test('01 landing page: both logos, sections, no pricing', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Smart Assessment & Live Proctoring Portal');
  await expect(page.locator('img[alt^="Acropolis"]').first()).toBeVisible();
  await expect(page.locator('img[alt="Geeks of Gurukul"]').first()).toBeVisible();
  for (const id of ['features', 'how', 'security', 'about']) await expect(page.locator(`#${id}`)).toBeAttached();
  await expect(page.getByText('Demonstration preview')).toBeVisible();
  expect((await page.content()).toLowerCase()).not.toMatch(/pricing|subscription|payment/);
  await shot(page, '01-landing');
});

test('02 head admin creates a teacher; teacher must change temp password', async ({ browser }) => {
  const { page, ctx } = await newCtx(browser);
  await login(page, 'demo.headadmin', PW);
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByTestId('welcome-banner')).toContainText('Head Admin');
  await shot(page, '02-admin-overview');
  await page.goto('/admin/users');
  await page.getByTestId('new-user').click();
  await page.getByTestId('user-role').selectOption('TEACHER');
  await page.getByTestId('user-name').fill('Prof. E2E Verma');
  await page.getByTestId('user-login').fill('prof.e2e');
  await page.getByTestId('user-save').click();
  const cred = await page.getByTestId('temp-cred').innerText();
  S.teacherTemp = cred.match(/Password: (\S+)/)![1];
  await ctx.close();

  const t = await newCtx(browser);
  await login(t.page, 'prof.e2e', S.teacherTemp);
  await expect(t.page).toHaveURL(/change-password/);
  await t.page.fill('input[name=current]', S.teacherTemp);
  await t.page.fill('input[name=new]', 'Teacher@2026');
  await t.page.fill('input[name=confirm]', 'Teacher@2026');
  await t.page.click('button[type=submit]');
  await expect(t.page).toHaveURL(/\/teacher$/);
  await t.ctx.storageState({ path: '.teacher.json' });
  await t.ctx.close();
});

test('03 teacher: classroom, start class, add students (single + CSV upload)', async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: '.teacher.json' });
  const page = await ctx.newPage();
  await page.goto('/teacher/classrooms');
  await page.getByTestId('new-classroom').click();
  await page.getByTestId('cls-name').fill('B.Tech CSE – Sem 3 – Section B');
  await page.getByTestId('cls-subject').fill('Python Programming');
  await page.getByTestId('cls-save').click();
  await page.getByRole('link', { name: 'B.Tech CSE – Sem 3 – Section B' }).click();
  S.classUrl = page.url();
  await page.waitForLoadState('networkidle');
  await expect(async () => { // retry if the click landed before the page finished hydrating
    await page.getByTestId('start-class').click();
    await expect(page.getByTestId('class-topic')).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20000 });
  await page.getByTestId('class-topic').fill('Loops and functions');
  await page.getByTestId('class-confirm').click();
  await expect(page.getByTestId('end-class')).toBeVisible();

  await page.getByTestId('add-student').click();
  await page.getByTestId('st-name').fill('Kriti Sharma');
  await page.getByTestId('st-roll').fill('0827CS231101');
  await page.getByTestId('student-save').click();
  const row = page.getByTestId('credentials').locator('tbody tr').first();
  S.kriti = { login: (await row.locator('td').nth(2).innerText()).trim(), pw: (await row.locator('td').nth(3).innerText()).trim() };
  await page.getByRole('button', { name: 'Done' }).click();

  await page.getByTestId('bulk-students').click();
  await page.getByTestId('import-file').setInputFiles({ name: 'students.csv', mimeType: 'text/csv', buffer: Buffer.from('Full Name,Roll Number,Branch,Semester,Section\nYash Patel,0827CS231102,CSE,3,B\nNoor Ali,0827CS231103,CSE,3,B\n') });
  await page.getByTestId('import-preview').click();
  await page.getByTestId('import-confirm').click();
  const rows = page.getByTestId('credentials').locator('tbody tr');
  await expect(rows).toHaveCount(2);
  S.yash = { login: (await rows.nth(0).locator('td').nth(2).innerText()).trim(), pw: (await rows.nth(0).locator('td').nth(3).innerText()).trim() };
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByTestId('class-students').locator('tbody tr')).toHaveCount(3);
  await shot(page, '03-classroom');
  await ctx.close();
});

test('04 teacher: question bank question with answer + image', async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: '.teacher.json' });
  const page = await ctx.newPage();
  await page.goto('/teacher/questions');
  await page.getByTestId('new-question').click();
  await page.getByTestId('q-type').selectOption('INTEGER');
  await page.getByTestId('q-title').fill('How many bits are there in one byte?');
  await page.getByTestId('q-answer').fill('8');
  const png = Buffer.from('89504E470D0A1A0A0000000D49484452000000010000000108060000001F15C4890000000D49444154789C6360000002000100E221BC330000000049454E44AE426082', 'hex');
  await page.getByTestId('q-image').setInputFiles({ name: 'diagram.png', mimeType: 'image/png', buffer: png });
  await expect(page.locator('img[alt="Question"]')).toBeVisible();
  await page.getByTestId('question-save').click();
  await expect(page.getByTestId('question-table')).toContainText('How many bits are there in one byte?');
  // variable-based numerical question (different numbers per student)
  await page.getByTestId('new-question').click();
  await page.getByTestId('q-type').selectOption('NUMERICAL');
  await page.getByTestId('q-marks').fill('2');
  await page.getByRole('switch', { name: 'Different numbers for each student' }).click();
  await page.getByTestId('q-title').fill('A train goes {d} km in {t} hours. Find the speed.');
  await page.getByTestId('var-name-0').fill('d');
  await page.getByTestId('var-min-0').fill('60');
  await page.getByTestId('var-max-0').fill('300');
  await page.getByRole('button', { name: 'Add variable' }).click();
  await page.getByTestId('var-name-1').fill('t');
  await page.getByTestId('var-min-1').fill('2');
  await page.getByTestId('var-max-1').fill('5');
  await page.getByTestId('q-formula').fill('d / t');
  await page.getByRole('button', { name: 'Preview 5 students' }).click();
  await expect(page.getByTestId('dyn-preview')).toContainText('A train goes');
  await shot(page, '04-question-editor');
  await page.getByTestId('question-save').click();
  await expect(page.getByTestId('question-table')).toContainText('per-student values');
  await shot(page, '04b-question-bank');
  await ctx.close();
});

test('05 teacher: 5-step wizard with on-the-spot + bank questions → publish → code & QR', async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: '.teacher.json' });
  const page = await ctx.newPage();
  await page.goto('/teacher/assessments/new');
  await page.getByTestId('as-title').fill('E2E Weekly Test');
  await page.getByTestId('as-classroom').selectOption({ label: 'B.Tech CSE – Sem 3 – Section B' });
  await page.getByTestId('wizard-next').click();
  // on-the-spot question typed during the lecture, saved to bank
  await page.getByTestId('add-spot').click();
  await page.getByTestId('q-type').selectOption('FILL_BLANK');
  await page.getByTestId('q-title').fill('The keyword to define a function in Python is ____.');
  await page.getByTestId('q-answer').fill('def');
  await page.getByTestId('spot-add').click();
  // existing bank questions
  await page.getByTestId('add-from-bank').click();
  const picker = page.getByTestId('bank-picker');
  await picker.locator('tr', { hasText: 'How many bits' }).getByRole('button', { name: 'Add' }).click();
  await picker.locator('tr', { hasText: 'A train goes' }).getByRole('button', { name: 'Add' }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByTestId('wizard-items').locator('> div')).toHaveCount(3);
  await shot(page, '05-wizard-questions');
  await page.getByTestId('wizard-next').click();
  await page.getByTestId('as-duration').fill('15');
  await page.getByTestId('as-resultmode').selectOption('AFTER_REVIEW');
  await page.getByTestId('wizard-next').click();
  await page.getByTestId('preset-STRICT').click();
  await shot(page, '05b-wizard-security');
  await page.getByTestId('wizard-next').click();
  await page.getByTestId('publish').click();
  await expect(page.getByTestId('exam-code')).toHaveText(/^AITR\d{4,5}$/);
  S.code = (await page.getByTestId('exam-code').innerText()).trim();
  S.examUrl = page.url();
  await expect(page.locator('img[alt="QR code to join"]')).toBeVisible();
  await shot(page, '05c-assessment-code');
  await ctx.close();
});

test('06 students join, system check, teacher starts; full-screen exam with paste block, warning, FS exit/return, auto-submit', async ({ browser }) => {
  // Teacher command centre
  const tctx = await browser.newContext({ storageState: '.teacher.json' });
  const teacher = await tctx.newPage();
  const examId = S.examUrl.split('/').pop();
  await teacher.goto(`/teacher/live/${examId}`);
  await expect(teacher.getByTestId('live-code')).toHaveText(S.code);

  // Student Kriti: first login → change password → join
  const { ctx: kctx, page: kriti } = await newCtx(browser);
  await login(kriti, S.kriti.login, S.kriti.pw);
  await kriti.fill('input[name=current]', S.kriti.pw);
  await kriti.fill('input[name=new]', 'Student@2026');
  await kriti.fill('input[name=confirm]', 'Student@2026');
  await kriti.click('button[type=submit]');
  await expect(kriti).toHaveURL(/\/student$/);
  await kriti.getByTestId('join-code').fill('AITR0000');
  await kriti.getByTestId('join-btn').click();
  await expect(kriti.getByTestId('join-error')).toContainText('Invalid examination code');
  await kriti.getByTestId('join-code').fill(S.code);
  await kriti.getByTestId('join-btn').click();
  await expect(kriti).toHaveURL(/\/exam\//);
  await expect(kriti.getByTestId('wr-title')).toHaveText('E2E Weekly Test');
  await expect(kriti.getByTestId('waiting-teacher')).toBeVisible({ timeout: 30000 });
  await shot(kriti, '06-waiting-room');

  // Teacher sees her live (no refresh) and starts
  await expect(teacher.getByTestId('virtual-classroom')).toContainText('Kriti Sharma'); // her seat appears in the hall without refresh
  await teacher.getByTestId('start-exam').click();
  await teacher.getByTestId('confirm-ok').click();

  await kriti.getByTestId('start-exam-btn').click();
  await expect(kriti.getByTestId('exam-timer')).toBeVisible();
  expect(await kriti.evaluate(() => !!document.fullscreenElement)).toBe(true);
  // personal diagonal watermark with the correct student details, re-created if removed (and reported)
  const wm = kriti.getByTestId('exam-watermark');
  await expect(wm).toHaveAttribute('data-name', 'Kriti Sharma');
  await expect(wm).toHaveAttribute('data-roll', '0827CS231101');
  expect(await wm.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
  expect(await wm.evaluate((el) => getComputedStyle(el).backgroundImage)).toContain('svg');
  await kriti.evaluate(() => document.querySelector('[data-testid=exam-watermark]')?.remove());
  await expect(kriti.getByTestId('exam-watermark')).toHaveCount(1, { timeout: 5000 });
  await expect(teacher.getByTestId('live-feed')).toContainText('watermark', { timeout: 10000 });
  await shot(kriti, '06b-exam-interface');

  // Answer Q1 then try to paste — blocked + warning + teacher alert
  await kriti.getByTestId('answer-input').first().fill('8');
  await expect(kriti.getByTestId('save-state')).toHaveText('Saved ✓', { timeout: 10000 });
  await kriti.getByTestId('answer-input').first().press('Control+v');
  await expect(kriti.getByTestId('clip-warning')).toHaveText('Copying and pasting are disabled during this examination. Please enter your answer manually.');
  await kriti.getByTestId('clip-ok').click();
  await expect(teacher.getByTestId('live-feed')).toContainText('attempted to paste', { timeout: 10000 });

  // Teacher warning reaches the student instantly
  await teacher.locator('[data-roll="0827CS231101"]').click(); // click her desk → monitoring panel
  await expect(teacher.getByTestId('monitor-panel')).toBeVisible();
  await teacher.getByTestId('panel-warn').click();
  await teacher.getByTestId('warn-text').fill('Please keep your eyes on your screen.');
  await teacher.getByTestId('warn-send').click();
  await teacher.keyboard.press('Escape');
  await expect(kriti.getByTestId('announce-msg')).toContainText('keep your eyes', { timeout: 10000 });
  await kriti.getByTestId('ack-announce').click();

  // Exit full screen → overlay + countdown; teacher sees countdown; return within time
  await kriti.evaluate(() => document.exitFullscreen());
  await expect(kriti.getByTestId('fs-overlay')).toBeVisible();
  await expect(kriti.getByTestId('fs-countdown-student')).toHaveText(/00:(0\d|10)/);
  await expect(teacher.locator('[data-roll="0827CS231101"]')).toHaveAttribute('data-state', 'fullscreen', { timeout: 10000 });
  await expect(teacher.locator('[data-roll="0827CS231101"]').getByTestId('seat-tag')).toHaveText(/Back in \d+s/);
  await shot(kriti, '06c-fullscreen-warning');
  await shot(teacher, '06d-teacher-live-countdown');
  await kriti.waitForTimeout(2000);
  await kriti.getByTestId('return-fs').click();
  await expect(kriti.getByTestId('fs-overlay')).toBeHidden();
  await expect(teacher.getByTestId('live-feed')).toContainText('returned to full-screen mode', { timeout: 10000 });

  // Exit again and do not return → auto-submitted after 10 s by the server
  await kriti.evaluate(() => document.exitFullscreen());
  await expect(kriti.getByTestId('fs-overlay')).toBeVisible();
  await expect(kriti.getByTestId('auto-submitted-title')).toHaveText('Examination Automatically Submitted', { timeout: 20000 });
  await expect(kriti.getByTestId('submitted-screen')).toContainText('exceeded the permitted full-screen exit duration');
  await shot(kriti, '06e-auto-submitted');
  await expect(teacher.getByTestId('live-feed')).toContainText('auto-submitted', { timeout: 10000 });
  await expect(teacher.locator('[data-roll="0827CS231101"]')).toHaveAttribute('data-state', 'auto');
  await expect(teacher.locator('[data-roll="0827CS231101"]').getByTestId('seat-tag')).toHaveText('Auto-submitted');
  await shot(teacher, '06f-teacher-live-hall');
  await teacher.getByRole('tab', { name: /Table/ }).click();
  await shot(teacher, '06g-teacher-live-table');

  // Yash joins and submits normally
  const { ctx: yctx, page: yash } = await newCtx(browser);
  await login(yash, S.yash.login, S.yash.pw);
  await yash.fill('input[name=current]', S.yash.pw);
  await yash.fill('input[name=new]', 'Student@2026');
  await yash.fill('input[name=confirm]', 'Student@2026');
  await yash.click('button[type=submit]');
  await yash.getByTestId('join-code').fill(S.code);
  await yash.getByTestId('join-btn').click();
  await yash.getByTestId('start-exam-btn').click({ timeout: 30000 });
  await yash.getByTestId('answer-input').first().fill('def');
  await yash.getByTestId('next-q').click();
  await expect(yash.getByTestId('q-text')).toHaveText('How many bits are there in one byte?');
  await yash.getByTestId('answer-input').first().fill('8');
  await yash.getByTestId('submit-exam').click();
  await yash.getByTestId('confirm-submit').click();
  await expect(yash.getByText('Examination submitted')).toBeVisible();

  await kctx.close(); await yctx.close(); await tctx.close();
});

test('07 coding question in Monaco runs in the real sandbox (seeded live test AITR2026)', async ({ browser }) => {
  const tctx = await browser.newContext({ storageState: undefined });
  const teacher = await tctx.newPage();
  await login(teacher, 'demo.teacher', PW);
  await teacher.goto('/teacher/live');
  await teacher.getByTestId('live-link').filter({ hasText: 'Live Demo Test' }).click();
  await teacher.getByTestId('start-exam').click();
  await teacher.getByTestId('confirm-ok').click();

  const { ctx, page } = await newCtx(browser);
  await login(page, 'demo.student', PW);
  await page.getByTestId('join-code').fill('AITR2026');
  await page.getByTestId('join-btn').click();
  await page.getByTestId('start-exam-btn').click({ timeout: 30000 });
  // navigate to the coding question (Sum of N numbers)
  await page.getByRole('button', { name: 'Question 6' }).click();
  await expect(page.getByTestId('q-text')).toHaveText('Sum of N numbers');
  const editor = page.getByTestId('code-editor').locator('.monaco-editor').first();
  await editor.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Delete');
  await page.keyboard.type('n = int(input())\nprint(sum(map(int, input().split())))', { delay: 5 });
  await page.getByTestId('run-samples').click();
  await expect(page.getByTestId('run-output')).toContainText('Sample test 1: PASSED', { timeout: 60000 });
  await shot(page, '07-coding-compiler');
  // paste inside Monaco is blocked too
  await editor.click();
  await page.keyboard.press('Control+v');
  await expect(page.getByTestId('clip-warning')).toBeVisible();
  await page.getByTestId('clip-ok').click();
  await page.getByTestId('submit-exam').click();
  await page.getByTestId('confirm-submit').click();
  await expect(page.getByTestId('submitted-screen')).toBeVisible();
  await ctx.close(); await tctx.close();
});

test('08 teacher reviews, gives marks, publishes; student sees only own published result', async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: '.teacher.json' });
  const page = await ctx.newPage();
  const examId = S.examUrl.split('/').pop();
  await page.goto(`/teacher/results/${examId}`);
  await expect(page.getByTestId('results-table')).toContainText('Kriti Sharma');
  await expect(page.getByTestId('results-table')).toContainText('fullscreen violation');
  await shot(page, '08-results');
  await page.getByTestId('results-table').getByRole('link', { name: 'Yash Patel' }).click();
  await expect(page.getByTestId('marks-0')).toHaveText('1/1');
  await expect(page.getByTestId('marks-1')).toHaveText('1/1');
  await page.getByTestId('approve-attempt').click();
  await page.getByTestId('approve-confirm').click();
  await page.goto(`/teacher/results/${examId}`);
  await page.getByTestId('publish-results').click();
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByTestId('results-table')).toContainText('Published');
  await ctx.close();

  const { ctx: y, page: yash } = await newCtx(browser);
  await login(yash, S.yash.login, 'Student@2026');
  await yash.goto('/student/results');
  await yash.getByRole('link', { name: 'E2E Weekly Test' }).click();
  await expect(yash.getByTestId('result-score')).toContainText('/ 4');
  await shot(yash, '08b-student-result');
  // students cannot open teacher pages
  await yash.goto('/teacher');
  await expect(yash).toHaveURL(/\/student$/);
  await y.close();
});

test('09 reports: weekly classroom preview + PDF / Excel / CSV downloads', async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: '.teacher.json' });
  const page = await ctx.newPage();
  await page.goto('/teacher/reports');
  await page.getByTestId('report-classroom').selectOption({ label: 'B.Tech CSE – Sem 3 – Section B' });
  await page.getByTestId('report-period').selectOption('weekly');
  await page.getByTestId('report-preview').click();
  const card = page.getByTestId('report-preview-card');
  await expect(card).toContainText('Total Classes Conducted');
  await expect(card).toContainText('Automatically Submitted Exams');
  await shot(page, '09-reports');
  for (const [btn, ext] of [['report-pdf', '.pdf'], ['report-xlsx', '.xlsx'], ['report-csv', '.csv']]) {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId(btn).click()]);
    expect(dl.suggestedFilename()).toMatch(new RegExp(`\\${ext}$`));
    const p = await dl.path();
    expect(fs.statSync(p!).size).toBeGreaterThan(150);
    await dl.saveAs(`${SHOTS}/sample-weekly-report${ext}`);
  }
  await ctx.close();
});

test('10 admin: health, audit trail and analytics pages render from real data', async ({ browser }) => {
  const { ctx, page } = await newCtx(browser);
  await login(page, 'demo.admin', PW);
  await page.goto('/admin/settings');
  await expect(page.getByText('Compiler server')).toBeVisible();
  await expect(page.locator('li', { hasText: 'Database (MongoDB)' })).toContainText('Operational');
  await shot(page, '10-health');
  await page.goto('/admin/audit');
  await expect(page.getByText('ATTEMPT_WARN').first()).toBeVisible();
  await page.goto('/admin/analytics');
  await expect(page.getByText('Total Tests Conducted')).toBeVisible();
  await shot(page, '10b-analytics');
  await ctx.close();
});
