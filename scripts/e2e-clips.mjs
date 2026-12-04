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

// Intro: 5 s of colour bars with a tone. Outro: 5 s of solid green (another shape), silent.
const introFile = path.join(out, 'intro.mp4');
const outroFile = path.join(out, 'outro.mp4');
const shortFile = path.join(out, 'short.mp4');
const longFile = path.join(out, 'long.mp4');
const maxFile = path.join(out, 'maximum.mp4');
ff(['-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30:duration=5', '-f', 'lavfi', '-i', 'sine=frequency=660:duration=5',
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', introFile]);
ff(['-f', 'lavfi', '-i', 'color=c=0x00ff00:size=640x480:rate=30:duration=5', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', outroFile]);
for (const [file, duration] of [[shortFile, 4], [maxFile, 30], [longFile, 31]]) {
  ff(['-f', 'lavfi', '-i', `color=c=red:size=160x90:rate=10:duration=${duration}`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', file]);
}

const text = `# Clips test\n\nA short scroll between an intro clip and an outro clip.`;

const browser = await chromium.launch({ channel, headless: true });
const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1500, height: 1000 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

await page.goto(base);
// local runs show the mode picker; the hosted web-only site opens the studio directly
const native = page.getByRole('button', { name: /Native Mode/ });
await native.or(page.getByRole('button', { name: 'Step 1: Load Text' })).first().waitFor({ timeout: 30000 });
if (await native.isVisible()) await native.click();
await page.getByRole('button', { name: 'Step 1: Load Text' }).waitFor({ timeout: 30000 });
await page.getByPlaceholder('Paste or write your scroll text here...').fill(text);
await page.getByRole('button', { name: 'Save Text' }).click();
await page.getByRole('button', { name: 'Move to Step 2 →' }).click();
await page.getByRole('button', { name: 'Save Settings' }).click();
await page.getByRole('button', { name: 'Move to Step 3 →' }).click();

await page.getByRole('button', { name: 'Intro / Outro Clips', exact: true }).click();
const pickers = page.locator('input[type=file][accept="video/*"]');
await pickers.nth(0).setInputFiles(shortFile);
await page.getByText('short.mp4 must be between 5 and 30 seconds long.').waitFor();
await pickers.nth(0).setInputFiles(maxFile);
await page.getByText('maximum.mp4 will be joined before every export.').waitFor();
await pickers.nth(0).setInputFiles(longFile);
await page.getByText('long.mp4 must be between 5 and 30 seconds long.').waitFor();
if (!(await page.getByText(/maximum\.mp4 ·/).isVisible())) fail('invalid replacement should leave the selected clip intact');
await pickers.nth(0).setInputFiles(introFile);
await page.getByText('intro.mp4 will be joined before every export.').waitFor({ timeout: 20000 });
await pickers.nth(1).setInputFiles(outroFile);
await page.getByText('outro.mp4 will be joined after every export.').waitFor({ timeout: 20000 });
console.log('clips chosen');

await page.getByRole('button', { name: 'Social Media Prep', exact: true }).click();
const [captionsBeforeExport] = await Promise.all([
  page.waitForEvent('download'),
  page.getByRole('button', { name: 'Captions .srt' }).click(),
]);
const earlyCaptions = fs.readFileSync(await captionsBeforeExport.path(), 'utf8');
if (!earlyCaptions.includes('00:00:06,000 -->')) fail('estimated captions must start after the five-second intro clip');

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
const pixel = (t, x, y, input = file) => {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', input, '-ss', String(t), '-frames:v', '1', '-vf', `format=rgb24,crop=1:1:${x}:${y}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 20 });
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
const scrollVol = vol(5.6, 0.8);
console.log(`mean volume: intro ${introVol} dB, scroll ${scrollVol} dB`);
if (!(introVol > -30)) fail('the intro clip sound is missing');
if (!(scrollVol < -60)) fail('sound found where the scroll should be silent (timeline misaligned)');

await page.getByRole('button', { name: 'Social Media Prep', exact: true }).click();
const [captionsAfterExport] = await Promise.all([
  page.waitForEvent('download'),
  page.getByRole('button', { name: 'Captions .srt' }).click(),
]);
const exportCaptions = fs.readFileSync(await captionsAfterExport.path(), 'utf8');
if (!exportCaptions.includes('00:00:06,000 -->')) fail('captions must match the exported intro clip timing');

// Wrap a four-second main video with silent clips and independent generated audio on each end.
await page.getByRole('button', { name: 'Intro / Outro Clips', exact: true }).click();
await pickers.nth(0).setInputFiles(outroFile);
await page.getByText('outro.mp4 will be joined before every export.').waitFor();
await pickers.nth(2).setInputFiles(shortFile);
await page.getByText('short.mp4 selected as the main video.').waitFor();
await page.getByLabel('Intro built-in sound').selectOption('instrumental');
await page.getByLabel('Outro built-in sound').selectOption('ocean');
await page.getByLabel('Outro built-in sound').selectOption('fireplace');
const [wrapped] = await Promise.all([
  page.waitForEvent('download', { timeout: 180000 }),
  page.getByRole('button', { name: 'Join in browser' }).click(),
]);
const wrappedFile = path.join(out, wrapped.suggestedFilename());
await wrapped.saveAs(wrappedFile);
const wrappedProbe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type:format=duration', '-of', 'json', wrappedFile], { encoding: 'utf8' }));
if (!wrappedProbe.streams.some((s) => s.codec_type === 'audio')) fail('wrapped video is missing audio');
if (Math.abs(Number(wrappedProbe.format.duration) - 14) > 0.2) fail('wrapped video duration should be 5 + 4 + 5 seconds');
const startPixel = pixel(1, W >> 1, H >> 1, wrappedFile);
const mainPixel = pixel(6, W >> 1, H >> 1, wrappedFile);
const outroPixel = pixel(11, W >> 1, H >> 1, wrappedFile);
if (!(startPixel[1] > 180 && mainPixel[0] > 180 && mainPixel[1] < 80 && outroPixel[1] > 180)) fail('wrapped video frames are not in intro, main, outro order');
const wrappedVol = (ss) => {
  const r = spawnSync('ffmpeg', ['-v', 'info', '-ss', String(ss), '-t', '1', '-i', wrappedFile, '-af', 'volumedetect', '-vn', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = (r.stderr || '').match(/mean_volume: (-?[\d.]+) dB/);
  return m ? Number(m[1]) : -999;
};
const introMusicVol = wrappedVol(1), mainVol = wrappedVol(6), outroMusicVol = wrappedVol(11);
console.log(`wrapped audio: intro ${introMusicVol} dB, main ${mainVol} dB, outro ${outroMusicVol} dB`);
if (!(introMusicVol > -60 && mainVol < -60 && outroMusicVol > -60)) fail('separate bookend sounds are not confined to their clips');

if (errors.length) fail(`page errors: ${errors.join(' | ')}`);
await browser.close();
console.log(process.exitCode ? 'CLIPS TEST FAILED' : 'CLIPS TEST PASSED');
