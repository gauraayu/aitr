/** One-click demo logins (development only) and the short grouped sidebar for every role. */
import { test, expect } from '@playwright/test';
const ROLES: [string, RegExp, string, string][] = [
  ['headadmin', /\/admin$/, 'Students', 'Student Management'],
  ['admin', /\/admin$/, 'Reports', 'Leaderboards'],
  ['teacher', /\/teacher$/, 'Assessments', 'Question Bank'],
  ['student', /\/student$/, 'Results & Grades', 'Performance & Grades'],
];
for (const [role, home, group, child] of ROLES)
  test(`demo login: ${role}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login');
    await expect(page.getByTestId('demo-logins')).toBeVisible();
    await page.getByTestId('demo-select').selectOption(`demo.${role}`);
    await page.getByTestId('demo-go').click();
    await expect(page).toHaveURL(home);
    const nav = page.getByRole('navigation', { name: 'Main' });
    const top = nav.locator(':scope > div > a');
    expect(await top.count()).toBeLessThanOrEqual(7); // short sidebar
    await expect(nav.getByRole('link', { name: child })).toHaveCount(0); // sub-pages hidden until the group is opened
    await nav.getByRole('link', { name: group, exact: true }).click();
    await expect(nav.getByRole('link', { name: child })).toBeVisible();
    await nav.getByRole('link', { name: child }).click();
    await expect(nav.getByRole('link', { name: child })).toHaveAttribute('aria-current', 'page');
    await page.waitForTimeout(800);
    await page.screenshot({ path: `screenshots/demo-${role}-sidebar.png` });
  });
test('login page with demo buttons', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/login');
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'screenshots/01b-login.png', fullPage: true });
});

test('dark / light theme switch is remembered and applies everywhere', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/login');
  await page.getByTestId('demo-select').selectOption('demo.teacher');
  await page.getByTestId('demo-go').click();
  await expect(page).toHaveURL(/\/teacher$/);
  const isDark = () => page.evaluate(() => document.documentElement.classList.contains('dark'));
  if (await isDark()) await page.getByTestId('theme-toggle').click();
  expect(await isDark()).toBe(false);
  await page.getByTestId('theme-toggle').click();
  expect(await isDark()).toBe(true);
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(18, 18, 18)');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'screenshots/dark-teacher-dashboard.png' });
  await page.reload();
  expect(await isDark()).toBe(true); // remembered
  await page.goto('/teacher/classrooms');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'screenshots/dark-my-classes.png' });
  await page.goto('/teacher/live');
  await page.locator('a[href^="/teacher/live/"]').first().click();
  await expect(page.getByTestId('virtual-classroom')).toBeVisible();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'screenshots/dark-live-hall.png' });
  await page.goto('/teacher/questions');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'screenshots/dark-question-bank.png' });
  await page.goto('/teacher/leaderboard');
  await page.waitForTimeout(2500);
  await page.screenshot({ path: 'screenshots/dark-leaderboard.png' });
  await page.context().clearCookies();
  await page.goto('/login');
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'screenshots/dark-login.png' });
  await page.getByTestId('demo-select').selectOption('demo.teacher');
  await page.getByTestId('demo-go').click();
  await expect(page).toHaveURL(/\/teacher$/);
  await page.getByTestId('theme-toggle').click();
  expect(await isDark()).toBe(false);
});
