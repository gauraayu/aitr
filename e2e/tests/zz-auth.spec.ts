/**
 * One-time registration (through an examination code), teacher approval with automatic class mapping,
 * admin password recovery and enrollment-conflict removal — real UI, real API.
 */
import { test, expect, type Page } from '@playwright/test';

const s = Date.now().toString().slice(-6);
const EN = `EN-E2E-${s}`;
const CODE = 'AITR2026'; // seeded demo test for B.Tech CSE Sem 3 Section A
test.describe.configure({ mode: 'serial' });

async function login(page: Page, id: string, pw: string) {
  await page.fill('input[name=identifier]', id);
  await page.fill('input[name=password]', pw);
  await page.click('button[type=submit]');
}
async function fillRegister(page: Page, o: { name: string; roll: string; email: string }) {
  await page.getByPlaceholder('Enter your full name').fill(o.name);
  await page.getByTestId('reg-enrollment').fill(EN);
  await page.getByPlaceholder('e.g. 0827CS231001').fill(o.roll);
  await page.getByPlaceholder('name@acropolis.in').fill(o.email);
  await page.locator('select').nth(0).selectOption('B.Tech');
  await page.getByPlaceholder('CSE').fill('CSE');
  await page.locator('select').nth(1).selectOption('Second Year');
  await page.locator('select').nth(2).selectOption('3');
  await page.getByPlaceholder('A', { exact: true }).fill('A');
  await page.getByPlaceholder('Create a strong password').fill('Student@2026');
  await page.getByPlaceholder('Re-enter your password').fill('Student@2026');
  await page.getByRole('checkbox').check();
}

test('auth screens + register through an exam code (code is kept), pending approval', async ({ page }) => {
  await page.goto('/login'); await page.waitForTimeout(600); await page.screenshot({ path: 'screenshots/01b-login.png' });
  await expect(page.getByTestId('contact-admin')).toBeVisible();
  await page.goto('/forgot-password');
  await expect(page.getByTestId('forgot-admin-note')).toContainText('contact your institution administrator with your enrollment number');

  // QR / joining link → login → Student Registration keeps the code
  await page.goto(`/student/join?code=${CODE}`);
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByRole('link', { name: 'Student Registration' }).click();
  await expect(page.getByTestId('code-kept')).toContainText(CODE);
  await page.screenshot({ path: 'screenshots/01c-register.png', fullPage: true });
  await fillRegister(page, { name: `Wrong Person ${s}`, roll: `E2EX${s}`, email: `wrong${s}@acropolis.in` });
  await page.getByRole('button', { name: 'Create Account' }).click();
  await expect(page.getByTestId('register-pending')).toBeVisible(); // not in the institution list → waits for approval

  // same enrollment number again → spec message + Contact Admin
  await page.goto(`/register`);
  await fillRegister(page, { name: `Real Student ${s}`, roll: `E2ER${s}`, email: `real${s}@acropolis.in` });
  await page.getByRole('button', { name: 'Create Account' }).click();
  await expect(page.getByTestId('register-error')).toContainText('This enrollment number is already registered');
  await expect(page.getByTestId('register-error').getByRole('link', { name: 'Contact Admin' })).toBeVisible();
});

test('admin: enrollment recovery — reset password, remove the incorrect registration (records kept), number released', async ({ page }) => {
  await page.goto('/login');
  await login(page, 'demo.headadmin', 'Demo@1234');
  await page.waitForURL(/\/admin$/);
  await page.goto('/admin/students');
  await page.getByTestId('student-search').fill(EN);
  await expect(page.getByTestId('student-table')).toContainText(`Wrong Person ${s}`);
  await page.screenshot({ path: 'screenshots/16-admin-student-management.png' });

  await page.goto('/admin/enrollment');
  await page.getByTestId('en-search').fill(EN);
  await page.getByTestId('en-find').click();
  await expect(page.getByTestId('en-accounts')).toContainText(`Wrong Person ${s}`);
  // password reset (admin never sees the old password)
  await page.getByTestId(`reset-${EN}`).click();
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByTestId('temp-password')).toHaveText(/\S{6,}/);
  await page.screenshot({ path: 'screenshots/17-admin-password-reset.png' });
  await page.keyboard.press('Escape');
  // remove the incorrect registration
  await page.getByTestId(`remove-${EN}`).click();
  await expect(page.getByTestId('remove-confirm')).toBeDisabled();
  await page.getByTestId('remove-reason').fill('Registered with another student enrollment number — verified with college ID');
  await page.getByTestId('remove-check').check();
  await page.screenshot({ path: 'screenshots/18-enrollment-recovery.png' });
  await page.getByTestId('remove-confirm').click();
  await expect(page.getByTestId('en-removed')).toContainText(`Wrong Person ${s}`);
});

test('genuine student registers with the released number; teacher approves → auto-mapped → code joins the waiting room', async ({ browser }) => {
  const sctx = await browser.newContext();
  const st = await sctx.newPage();
  await st.goto(`/register?next=${encodeURIComponent(`/student/join?code=${CODE}`)}`);
  await fillRegister(st, { name: `Real Student ${s}`, roll: `E2ER${s}`, email: `real${s}@acropolis.in` });
  await st.getByRole('button', { name: 'Create Account' }).click();
  await expect(st.getByTestId('register-pending')).toBeVisible();

  const tctx = await browser.newContext();
  const t = await tctx.newPage();
  await t.goto('/login');
  await login(t, 'demo.teacher', 'Demo@1234');
  await t.waitForURL(/\/teacher$/);
  await t.goto('/teacher/students');
  await t.getByTestId(`approve-${EN}`).click();
  await expect(t.getByText(/Approved — added to [1-9]\d* class/)).toBeVisible();

  // sign in with the enrollment number; the kept code joins straight into the waiting room
  await st.goto(`/login?next=${encodeURIComponent(`/student/join?code=${CODE}`)}`);
  await login(st, EN, 'Student@2026');
  await expect(st).toHaveURL(/\/exam\//, { timeout: 15000 });
  await expect(st.getByTestId('wr-title')).toBeVisible();
  await sctx.close();
  await tctx.close();
});
