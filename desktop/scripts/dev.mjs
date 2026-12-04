// Desktop development: runs `next dev` on a free 127.0.0.1 port with the bundled FFmpeg, then opens Electron on it.
// Closing the window stops the dev server.
import { spawn, spawnSync } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const desktopDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.resolve(desktopDir, '..');
const require = createRequire(path.join(desktopDir, 'package.json'));
const electron = require('electron');
const { ffmpegEnv } = require('./lib/ffmpeg.cjs');

const port = await new Promise((resolve, reject) => {
  const s = net.createServer();
  s.once('error', reject);
  s.listen(0, '127.0.0.1', () => {
    const p = s.address().port;
    s.close(() => resolve(p));
  });
});
const url = `http://127.0.0.1:${port}`;
const env = { ...process.env, ...ffmpegEnv(), SCROLLWRITE_DESKTOP: '1' };

const next = spawn(`npm run dev -- -p ${port}`, { cwd: root, env, stdio: 'inherit', shell: true });

function stopNext() {
  if (next.exitCode !== null || !next.pid) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(next.pid), '/T', '/F'], { stdio: 'ignore' });
  else next.kill('SIGTERM');
}
process.on('SIGINT', () => {
  stopNext();
  process.exit(130);
});

const ok = await (async () => {
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    const status = await new Promise((resolve) => {
      http.get(`${url}/api/ffmpeg/status`, (res) => {
        res.resume();
        resolve(res.statusCode);
      }).on('error', () => resolve(0));
    });
    if (status === 200) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
})();
if (!ok) {
  console.error(`desktop:dev: next dev did not answer at ${url}`);
  stopNext();
  process.exit(1);
}

const app = spawn(electron, [desktopDir], { env: { ...env, SCROLLWRITE_DEV_URL: url }, stdio: 'inherit' });
app.on('exit', (code) => {
  stopNext();
  process.exit(code ?? 0);
});
