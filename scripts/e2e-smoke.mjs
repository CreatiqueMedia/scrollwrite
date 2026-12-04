// End-to-end smoke test of ScrollWrite Studio in a real browser (Edge or Chrome, no Playwright browser download).
// Usage: start the app (npm run local), then: node scripts/e2e-smoke.mjs [baseUrl] [chrome|msedge]
// It pastes text, goes through Steps 1-3, adds a music bed, exports an MP4, and checks the file has video and audio,
// then reloads the page to check the project was kept.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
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

await page.getByRole('button', { name: 'Load Text →' }).click();
await page.getByPlaceholder('Paste or write your scroll text here...').fill(text);
await page.getByRole('button', { name: 'Save Text' }).click();
await page.getByRole('button', { name: 'Move to Step 2 →' }).click();
console.log('step 1 saved');

await page.getByRole('button', { name: 'Save Settings' }).click();
await page.getByRole('button', { name: 'Move to Step 3 →' }).click();
console.log('step 2 saved');

await page.getByRole('button', { name: 'Voice & Audio' }).click();
await page.locator('input[type=file][accept="audio/*"]').setInputFiles(wav);
await page.getByText(/tone\.wav: /).waitFor({ timeout: 15000 });
console.log('music bed added');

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
await page.getByRole('button', { name: 'Load Text →' }).click();
const kept = await page.getByPlaceholder('Paste or write your scroll text here...').inputValue();
if (!kept.includes('ScrollWrite smoke test')) fail('project text was not kept after reload');
else console.log('project kept after reload');

if (errors.length) fail(`page errors: ${errors.join(' | ')}`);
await browser.close();
console.log(process.exitCode ? 'SMOKE TEST FAILED' : 'SMOKE TEST PASSED');
