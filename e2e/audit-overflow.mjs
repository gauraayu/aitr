// Responsive audit: visits every important route for every role at 7 laptop/tablet widths and reports page-level
// horizontal overflow (document.documentElement.scrollWidth > innerWidth) plus the elements that stick out.
// Usage: node audit-overflow.mjs [--shots] [--only=/teacher/live]
import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const WIDTHS = [768, 1024, 1280, 1366, 1440, 1536, 1920];
const HEIGHT = { 768: 1024, 1024: 768, 1280: 720, 1366: 768, 1440: 900, 1536: 864, 1920: 1080 };
const SHOTS = process.argv.includes('--shots');
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) ?? '').slice(7);
const H = { 'x-requested-with': 'aitr-portal', 'content-type': 'application/json' };

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome' });

async function ctxFor(user) {
  const ctx = await browser.newContext();
  const r = await ctx.request.post(`${BASE}/api/auth/login`, { headers: H, data: { identifier: user, password: 'Demo@1234' } });
  if (!r.ok()) throw new Error(`login ${user}: ${r.status()}`);
  return ctx;
}
const get = async (ctx, p) => { const r = await ctx.request.get(`${BASE}/api${p}`, { headers: H }); const j = await r.json().catch(() => ({})); return j.data ?? j; };

const teacher = await ctxFor('demo.teacher');
const admin = await ctxFor('demo.admin');
const student = await ctxFor('demo.student');

const list = (d) => (Array.isArray(d) ? d : d?.items ?? []);
const assessments = list(await get(teacher, '/assessments?limit=50'));
const aId = assessments[0]?._id;
const liveA = assessments.find((a) => a.status === 'LIVE') ?? assessments[0];
const classes = list(await get(teacher, '/classrooms'));
const cId = classes[0]?._id;
const studs = list(await get(teacher, '/students?limit=5'));
const sId = studs[0]?._id;
const res = list(await get(student, '/my/results'));
const rId = res[0]?.attemptId ?? res[0]?._id ?? res[0]?.assessmentId;

const routes = {
  public: ['/', '/login', '/register', '/forgot-password', '/contact-admin', '/privacy'],
  teacher: ['/teacher', '/teacher/classrooms', cId && `/teacher/classrooms/${cId}`, '/teacher/students', sId && `/teacher/students/${sId}`, '/teacher/assessments', '/teacher/assessments/new', aId && `/teacher/assessments/${aId}`, '/teacher/questions', '/teacher/live', liveA && `/teacher/live/${liveA._id}`, '/teacher/results', aId && `/teacher/results/${aId}`, '/teacher/leaderboard', '/teacher/analytics', '/teacher/reports', '/teacher/settings', '/change-password'],
  admin: ['/admin', '/admin/students', '/admin/enrollment', '/admin/users', '/admin/departments', '/admin/classrooms', '/admin/institutions', '/admin/live', '/admin/reports', '/admin/analytics', '/admin/leaderboard', '/admin/audit', '/admin/settings'],
  student: ['/student', '/student/join', '/student/upcoming', '/student/history', '/student/results', rId && `/student/results/${rId}`, '/student/performance', '/student/leaderboard', '/student/reports', '/student/profile'],
};
const ctxs = { public: await browser.newContext(), teacher, admin, student };

const findings = [];
fs.mkdirSync('screenshots/audit', { recursive: true });
for (const [role, rs] of Object.entries(routes)) {
  const page = await ctxs[role].newPage();
  for (const route of rs.filter(Boolean)) {
    if (ONLY && !route.startsWith(ONLY)) continue;
    for (const w of WIDTHS) {
      await page.setViewportSize({ width: w, height: HEIGHT[w] });
      await page.goto(BASE + route, { waitUntil: 'networkidle' }).catch(() => null);
      await page.waitForTimeout(700);
      const r = await page.evaluate(() => {
        const iw = window.innerWidth;
        const sw = document.documentElement.scrollWidth;
        const out = [];
        if (sw > iw) {
          const scrollable = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if (/(auto|scroll|hidden|clip)/.test(s.overflowX) && p !== document.body && p !== document.documentElement) return true; } return false; };
          for (const el of document.body.querySelectorAll('*')) {
            const b = el.getBoundingClientRect();
            if (b.width && b.right > iw + 1 && !scrollable(el)) {
              const parentOver = el.parentElement && el.parentElement.getBoundingClientRect().right > iw + 1;
              if (!parentOver || el.parentElement === document.body) out.push(`${el.tagName.toLowerCase()}.${String(el.className?.baseVal ?? el.className).slice(0, 90)} → right ${Math.round(b.right)} w ${Math.round(b.width)}`);
            }
          }
        }
        return { iw, sw, out: out.slice(0, 6) };
      });
      if (r.sw > r.iw) findings.push({ role, route, w, over: r.sw - r.iw, els: r.out });
      if (SHOTS && (w === 1366 || w === 1920 || w === 768)) await page.screenshot({ path: `screenshots/audit/${role}${route.replace(/\//g, '_')}-${w}.png` });
    }
    process.stdout.write('.');
  }
  await page.close();
}
console.log(`\n${findings.length} overflow findings`);
for (const f of findings) console.log(`${f.role} ${f.route} @${f.w}: +${f.over}px\n   ${f.els.join('\n   ')}`);
fs.writeFileSync('screenshots/audit/findings.json', JSON.stringify(findings, null, 1));
await browser.close();
