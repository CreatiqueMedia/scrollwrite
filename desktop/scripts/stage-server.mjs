// Builds the self-contained Next.js server the desktop app runs, and stages it for electron-builder:
//   SCROLLWRITE_DESKTOP=1 npm run build  ->  .next/standalone (+ .next/static, public)  ->  desktop/.stage/server
// Set SCROLLWRITE_STAGE_DIR to stage somewhere else (for example on a drive with more space).
// Pass --skip-build to restage the last build.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const desktopDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.resolve(desktopDir, '..');
const stage = path.resolve(process.env.SCROLLWRITE_STAGE_DIR || path.join(desktopDir, '.stage', 'server'));

if (!process.argv.includes('--skip-build')) {
  console.log('stage-server: building the standalone Next.js server (SCROLLWRITE_DESKTOP=1)');
  const r = spawnSync('npm run build', { cwd: root, stdio: 'inherit', shell: true, env: { ...process.env, SCROLLWRITE_DESKTOP: '1' } });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

const standalone = path.join(root, '.next', 'standalone');
if (!fs.existsSync(path.join(standalone, 'server.js'))) {
  console.error(`stage-server: ${standalone}${path.sep}server.js not found. Was the build run with SCROLLWRITE_DESKTOP=1?`);
  process.exit(1);
}

fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(path.dirname(stage), { recursive: true });
fs.cpSync(standalone, stage, { recursive: true });
// The standalone server does not include static assets or public/; it serves them once they are copied in.
fs.cpSync(path.join(root, '.next', 'static'), path.join(stage, '.next', 'static'), { recursive: true });
fs.cpSync(path.join(root, 'public'), path.join(stage, 'public'), { recursive: true });

let bytes = 0;
let files = 0;
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else {
      bytes += fs.statSync(p).size;
      files++;
    }
  }
};
walk(stage);
console.log(`stage-server: staged ${files} files, ${(bytes / 1024 / 1024).toFixed(1)} MB at ${stage}`);
