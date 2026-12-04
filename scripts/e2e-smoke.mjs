// End-to-end smoke test of ScrollWrite Studio in a real browser (Edge or Chrome, no Playwright browser download).
// Usage: start the app (npm run local), then: node scripts/e2e-smoke.mjs [baseUrl] [chrome|msedge]
// It pastes text, goes through Steps 1-3, adds a music bed, exports an MP4, and checks the file has video and audio,
// then reloads the page to check the project was kept.
import { chromium } from 'playwright';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const base = process.argv[2] || 'http://127.0.0.1:3000';
const channel = process.argv[3] || 'msedge';
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'scrollwrite-e2e-'));
const fail = (msg) => {
  console.error(`FAIL: ${msg}`);
  process.exitCode = 1;
};

// a 4-second 440 Hz tone as the music bed
const wav = path.join(out, 'tone.wav');
{
  const sr = 44100;
  const n = sr * 4;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / sr) * 12000), 44 + i * 2);
  fs.writeFileSync(wav, buf);
}

const text = `# ScrollWrite smoke test\n\nThis paragraph checks that the studio lays out text, scrolls it and renders a real video.\n\n## Second section\n\nA **bold** word and an *italic* one, to exercise inline runs.`;

const browser = await chromium.launch({ channel, headless: true });
const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1500, height: 1000 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

await page.goto(base);
await page.getByRole('button', { name: /Native Mode/ }).click({ timeout: 15000 });
console.log('mode picker -> Native');

await page.getByRole('button', { name: 'Step 1: Load Text' }).waitFor();
await page.getByPlaceholder('Paste or write your scroll text here...').fill(text);
await page.getByRole('button', { name: 'Save Text' }).click();
await page.getByRole('button', { name: 'Move to Step 2 →' }).click();
console.log('step 1 saved');

await page.getByRole('button', { name: 'Save Settings' }).click();
await page.getByRole('button', { name: 'Move to Step 3 →' }).click();
console.log('step 2 saved');

await page.getByRole('button', { name: 'Voice & Audio' }).click();
await page.locator('section', { has: page.getByRole('heading', { name: 'Music bed' }) }).locator('input[type=file]').setInputFiles(wav);
await page.getByText(/tone\.wav: /).waitFor({ timeout: 15000 });
console.log('music bed added');

await page.getByRole('button', { name: 'Social Media Prep' }).click();
await page.getByRole('button', { name: 'Draft from my text' }).click();
if (!(await page.getByLabel('Video title').inputValue()).includes('ScrollWrite smoke test')) fail('local draft did not use the script title');
if (!(await page.getByLabel('Description / caption').inputValue()) || !(await page.getByLabel('Hashtags').inputValue())) fail('local draft did not fill description and hashtags');
await page.getByLabel('Video title').fill('A test video title');
await page.getByLabel('Description / caption').fill('A test description');
await page.getByLabel('Hashtags').fill('#test');
await page.getByRole('button', { name: 'Draft from my text' }).click();
if (await page.getByLabel('Video title').inputValue() !== 'A test video title') fail('draft replaced existing title');
if (!(await page.getByText('YouTube Shorts (title):').innerText()).includes('18/100')) fail('Shorts counter must count the title');

await page.getByRole('button', { name: 'ScrollWrite Text to Video' }).click();
await page.locator('label', { hasText: 'Download' }).first().click();
const [download] = await Promise.all([
  page.waitForEvent('download', { timeout: 180000 }),
  page.getByRole('button', { name: 'Export Scroll Video' }).click(),
]);
const file = path.join(out, download.suggestedFilename());
await download.saveAs(file);
console.log(`exported ${download.suggestedFilename()} (${fs.statSync(file).size} bytes)`);

try {
  const probe = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height:format=duration', '-of', 'json', file], { encoding: 'utf8' });
  const j = JSON.parse(probe);
  const v = j.streams.find((s) => s.codec_type === 'video');
  const a = j.streams.find((s) => s.codec_type === 'audio');
  console.log(`ffprobe: video ${v?.codec_name} ${v?.width}x${v?.height}, audio ${a?.codec_name ?? 'none'}, ${Number(j.format.duration).toFixed(1)} s`);
  if (!v || v.codec_name !== 'h264' || v.width !== 1080 || v.height !== 1920) fail('expected a 1080x1920 H.264 video stream');
  if (!a) fail('expected an audio stream (music bed)');
} catch (e) {
  console.warn(`ffprobe unavailable, skipped stream check (${e.message})`);
}

await page.reload();
await page.getByRole('button', { name: /Native Mode/ }).click({ timeout: 15000 });
const kept = await page.getByPlaceholder('Paste or write your scroll text here...').inputValue();
if (!kept.includes('ScrollWrite smoke test')) fail('project text was not kept after reload');
else console.log('project kept after reload');
await page.getByRole('button', { name: 'Social Media Prep' }).click();
if (await page.getByLabel('Video title').inputValue() !== 'A test video title') fail('social title was not kept after reload');
if (await page.getByLabel('Description / caption').inputValue() !== 'A test description') fail('description was not kept after reload');

// A legacy three-second card remains saved, but must be adjusted explicitly before export.
await page.evaluate(() => {
  const key = 'scrollwrite_studio_project_v1';
  const project = JSON.parse(localStorage.getItem(key));
  project.intro = { enabled: true, title: 'Legacy intro', subtitle: '', durationSec: 3 };
  localStorage.setItem(key, JSON.stringify(project));
});
await page.reload();
await page.getByRole('button', { name: /Native Mode/ }).click({ timeout: 15000 });
await page.getByRole('button', { name: 'Intro / Outro Clips', exact: true }).click();
await page.getByText('This saved card is 3 seconds.', { exact: false }).waitFor();
await page.getByRole('button', { name: 'ScrollWrite Text to Video' }).click();
await page.getByRole('button', { name: 'Step 3: Export Video' }).click();
await page.locator('label', { hasText: 'Download' }).first().click();
await page.getByRole('button', { name: 'Export Scroll Video' }).click();
await page.getByText('The intro title card must be between 5 and 30 seconds. Update it in Intro / Outro Clips.').waitFor();
await page.getByRole('button', { name: 'Intro / Outro Clips', exact: true }).click();
await page.getByRole('button', { name: 'Set intro card to 5 seconds' }).click();
if (await page.getByText('This saved card is 3 seconds.', { exact: false }).isVisible()) fail('legacy card warning did not clear');
await page.getByLabel('Intro built-in sound').selectOption('instrumental');
await page.getByLabel('Intro audio file').setInputFiles(wav);
await page.getByText('tone.wav selected for the intro.').waitFor();
await page.getByRole('button', { name: 'ScrollWrite Text to Video' }).click();
await page.getByRole('button', { name: 'Step 2: Presets and Scroll Speed Settings' }).click();
await page.getByLabel(/^Duration/).focus();
await page.getByLabel(/^Duration/).press('Home');
await page.getByRole('button', { name: 'Save Settings' }).click();
await page.getByRole('button', { name: 'Move to Step 3 →' }).click();
await page.locator('label', { hasText: 'Download' }).first().click();
const [cardDownload] = await Promise.all([
  page.waitForEvent('download', { timeout: 180000 }),
  page.getByRole('button', { name: 'Export Scroll Video' }).click(),
]);
const cardFile = path.join(out, `card-${cardDownload.suggestedFilename()}`);
await cardDownload.saveAs(cardFile);
const volume = (ss) => {
  const result = spawnSync('ffmpeg', ['-v', 'info', '-ss', String(ss), '-t', '1', '-i', cardFile, '-af', 'volumedetect', '-vn', '-f', 'null', '-'], { encoding: 'utf8' });
  const match = (result.stderr || '').match(/mean_volume: (-?[\d.]+) dB/);
  return match ? Number(match[1]) : -999;
};
if (!(volume(1) > -60 && volume(6) < -60)) fail('intro card audio should play only over the card');

if (errors.length) fail(`page errors: ${errors.join(' | ')}`);
await browser.close();
console.log(process.exitCode ? 'SMOKE TEST FAILED' : 'SMOKE TEST PASSED');
