// End-to-end test of intro/outro video clips joined in the browser (Mediabunny + WebCodecs, no FFmpeg in the app).
// Usage: start the app (npm run local), then: node scripts/e2e-clips.mjs [baseUrl] [chrome|msedge]
// FFmpeg is used here only to make the two test clips and to inspect the exported file.
import { chromium } from 'playwright';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const base = process.argv[2] || 'http://127.0.0.1:3000';
const channel = process.argv[3] || 'msedge';
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'scrollwrite-clips-'));
const fail = (msg) => {
  console.error(`FAIL: ${msg}`);
  process.exitCode = 1;
};
const ff = (args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

// Intro: 2 s of colour bars at 1280x720 with a 660 Hz tone. Outro: 1.5 s of solid green at 640x480 (another shape), silent.
const introFile = path.join(out, 'intro.mp4');
const outroFile = path.join(out, 'outro.mp4');
ff(['-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30:duration=2', '-f', 'lavfi', '-i', 'sine=frequency=660:duration=2',
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', introFile]);
ff(['-f', 'lavfi', '-i', 'color=c=0x00ff00:size=640x480:rate=30:duration=1.5', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', outroFile]);

const text = `# Clips test\n\nA short scroll between an intro clip and an outro clip.`;

const browser = await chromium.launch({ channel, headless: true });
const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1500, height: 1000 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

await page.goto(base);
// local runs show the mode picker; the hosted web-only site opens the studio directly
const native = page.getByRole('button', { name: /Native Mode/ });
if (await native.isVisible({ timeout: 8000 }).catch(() => false)) await native.click();
await page.getByRole('button', { name: 'Load Text →' }).click({ timeout: 30000 });
await page.getByPlaceholder('Paste or write your scroll text here...').fill(text);
await page.getByRole('button', { name: 'Save Text' }).click();
await page.getByRole('button', { name: 'Move to Step 2 →' }).click();
await page.getByRole('button', { name: 'Save Settings' }).click();
await page.getByRole('button', { name: 'Move to Step 3 →' }).click();

await page.getByRole('button', { name: 'Intro / Outro Clips' }).click();
const pickers = page.locator('input[type=file][accept="video/*"]');
await pickers.nth(0).setInputFiles(introFile);
await page.getByText('intro.mp4 will be joined before every export.').waitFor({ timeout: 20000 });
await pickers.nth(1).setInputFiles(outroFile);
await page.getByText('outro.mp4 will be joined after every export.').waitFor({ timeout: 20000 });
console.log('clips chosen');

await page.getByRole('button', { name: 'ScrollWrite Text to Video' }).click();
await page.locator('label', { hasText: 'Download' }).first().click();
const [download] = await Promise.all([
  page.waitForEvent('download', { timeout: 180000 }),
  page.getByRole('button', { name: 'Export Scroll Video' }).click(),
]);
const file = path.join(out, download.suggestedFilename());
await download.saveAs(file);
console.log(`exported ${download.suggestedFilename()} (${fs.statSync(file).size} bytes)`);

const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height:format=duration', '-of', 'json', file], { encoding: 'utf8' }));
const v = j.streams.find((s) => s.codec_type === 'video');
const a = j.streams.find((s) => s.codec_type === 'audio');
const dur = Number(j.format.duration);
console.log(`ffprobe: video ${v?.codec_name} ${v?.width}x${v?.height}, audio ${a?.codec_name ?? 'none'}, ${dur.toFixed(2)} s`);
if (!v || v.codec_name !== 'h264') fail('expected an H.264 video stream');
if (!a) fail('expected an audio stream (the intro clip has sound)');

// one pixel at (x, y) of the frame at time t
const pixel = (t, x, y) => {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ss', String(t), '-frames:v', '1', '-vf', `format=rgb24,crop=1:1:${x}:${y}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 20 });
  return [...raw.subarray(0, 3)];
};
const W = v.width, H = v.height;
const endT = (dur - 0.4).toFixed(2);
const mid = pixel(endT, W >> 1, H >> 1);
const top = pixel(endT, W >> 1, 20);
console.log(`end frame: centre rgb(${mid}), top rgb(${top})`);
if (!(mid[1] > 180 && mid[0] < 80 && mid[2] < 80)) fail('the outro clip (green) is not at the end');
if (!(top[0] < 30 && top[1] < 30 && top[2] < 30)) fail('the 4:3 outro should be letterboxed (black bar at the top)');

// the tone is loud in the intro and absent in the scroll (no narration or music in this test)
const vol = (ss, t) => {
  const r = spawnSync('ffmpeg', ['-v', 'info', '-ss', String(ss), '-t', String(t), '-i', file, '-af', 'volumedetect', '-vn', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = (r.stderr || '').match(/mean_volume: (-?[\d.]+) dB/);
  return m ? Number(m[1]) : -999;
};
const introVol = vol(0.3, 1.4);
const scrollVol = vol(2.6, 0.8);
console.log(`mean volume: intro ${introVol} dB, scroll ${scrollVol} dB`);
if (!(introVol > -30)) fail('the intro clip sound is missing');
if (!(scrollVol < -60)) fail('sound found where the scroll should be silent (timeline misaligned)');

if (errors.length) fail(`page errors: ${errors.join(' | ')}`);
await browser.close();
console.log(process.exitCode ? 'CLIPS TEST FAILED' : 'CLIPS TEST PASSED');
