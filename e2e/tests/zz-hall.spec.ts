import { test } from '@playwright/test';
test('hall look', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto('/login');
  await page.fill('input[name=identifier]', 'demo.teacher'); await page.fill('input[name=password]', 'Demo@1234'); await page.click('button[type=submit]');
  await page.waitForURL(/\/teacher$/);
  await page.goto('/teacher/live');
  await page.waitForTimeout(1200);
  const link = page.locator('a[href^="/teacher/live/"]').first();
  await link.click();
  await page.waitForSelector('[data-testid=virtual-classroom]');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'screenshots/hall-check.png' });
});
