/** Extra screenshots required by the spec (real pages, development data). */
import { test, expect, type Page } from '@playwright/test';
test.describe.configure({ mode: 'serial' });
const login = async (page: Page, id: string) => {
  await page.goto('/login');
  await page.fill('input[name=identifier]', id); await page.fill('input[name=password]', 'Demo@1234'); await page.click('button[type=submit]');
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
};
test('teacher: saved academic groups, wizard, leaderboard podium, analytics', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page, 'demo.teacher');
  await page.goto('/teacher/classrooms');
  await expect(page.getByTestId('group-cards')).toBeVisible();
  await page.waitForTimeout(800); await page.screenshot({ path: 'screenshots/05-saved-academic-groups.png' });
  await page.goto('/teacher/assessments/new');
  await page.getByTestId('as-title').fill('UI/UX Design — Weekly Test 06');
  await page.getByTestId('mode-EXAMINATION').click();
  await page.waitForTimeout(500); await page.screenshot({ path: 'screenshots/06-assessment-wizard.png' });
  await page.goto('/teacher/leaderboard');
  await expect(page.getByTestId('podium').first()).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(2600); await page.screenshot({ path: 'screenshots/13-top-three-leaderboard.png' });
  await page.goto('/teacher/analytics');
  await page.waitForTimeout(1800); await page.screenshot({ path: 'screenshots/15-monthly-class-analytics.png' });
});
test('student: performance & grades, landing page hall preview', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page, 'demo.student');
  await page.goto('/student/performance');
  await expect(page.getByTestId('achievements')).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(800); await page.screenshot({ path: 'screenshots/14b-student-performance-grades.png' });
  await page.goto('/student/leaderboard');
  await page.waitForTimeout(2600); await page.screenshot({ path: 'screenshots/13b-student-leaderboard.png' });
});
test('landing page with the animated hall preview (logged out)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.waitForTimeout(15500); await page.screenshot({ path: 'screenshots/01-landing.png' });
});
