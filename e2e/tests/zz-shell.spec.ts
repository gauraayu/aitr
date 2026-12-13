import { test } from '@playwright/test';
const shots: [string, string, string[]][] = [
  ['demo.headadmin', 'admin', ['/admin', '/admin/users']],
  ['demo.teacher', 'teacher', ['/teacher', '/teacher/assessments']],
  ['demo.student', 'student', ['/student', '/student/results']],
];
for (const [user, role, pages] of shots)
  test(`shell ${role}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login');
    await page.fill('input[name=identifier]', user); await page.fill('input[name=password]', 'Demo@1234'); await page.click('button[type=submit]');
    await page.waitForURL(new RegExp(`/${role}$`));
    for (const p of pages) { await page.goto(p); await page.waitForTimeout(1500); await page.screenshot({ path: `screenshots/shell-${p.replace(/\//g, '_')}.png` }); }
  });
