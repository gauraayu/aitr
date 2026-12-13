// Installs the packages of every part of the portal (api, web, compiler, media) after the root `npm install`.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
for (const app of ['api', 'compiler', 'media', 'web']) {
  const dir = path.join(root, 'apps', app);
  if (!existsSync(path.join(dir, 'package.json'))) continue;
  console.log(`\n▶ Installing apps/${app} …`);
  const r = process.platform === 'win32'
    ? spawnSync('npm install --no-audit --no-fund', { cwd: dir, stdio: 'inherit', shell: true })
    : spawnSync('npm', ['install', '--no-audit', '--no-fund'], { cwd: dir, stdio: 'inherit' });
  if (r.status !== 0) { console.error(`✖ npm install failed in apps/${app}`); process.exit(r.status ?? 1); }
}
console.log('\n✔ All parts installed. Now run:  npm run dev\n');
