import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const projectDir = process.cwd();
const url = process.env.APP_URL || 'http://localhost:3000';

const pagePath = path.join(projectDir, 'app/page.tsx');
const pageSrc = fs.readFileSync(pagePath, 'utf8');

const requiredSnippets = [
  'const handleSaveCustomPreset',
  'const snapDurationSec',
  'const snapPadding',
  'const snapScrollSpeed',
  'const snapBaseFontSize',
  'const snapFadeSize',
  'scrollwrite_custom_presets_v1',
  'const handleActivateCustomPreset',
  'resolveScrollEngineConfig',
];

for (const snippet of requiredSnippets) {
  if (!pageSrc.includes(snippet)) {
    console.error(`FAIL: Missing expected snippet in app/page.tsx: ${snippet}`);
    process.exit(1);
  }
}
console.log('PASS: Static preset snapshot & activation checks in app/page.tsx');

const res = await fetch(url);
if (!res.ok) {
  console.error(`FAIL: HTTP ${res.status} from ${url}`);
  process.exit(1);
}
console.log(`PASS: Server responding HTTP ${res.status} at ${url}`);

let playwright = null;
try {
  playwright = require('playwright');
} catch {
  try {
    playwright = require(path.join(projectDir, 'node_modules/playwright'));
  } catch {
    playwright = null;
  }
}

if (!playwright) {
  console.log('INFO: Playwright not installed; skipping headless round-trip browser test.');
  process.exit(0);
}

const browser = await playwright.chromium.launch({ headless: true });
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(url, { waitUntil: 'networkidle' });

  const targetValues = {
    durationSec: 45,
    scrollSpeedPxPerSec: 110,
    padding: 80,
    baseFontSize: 36,
    fadeSize: 96,
  };

  await page.evaluate((targets) => {
    const ranges = Array.from(document.querySelectorAll('input[type="range"]'));
    for (const el of ranges) {
      const min = Number(el.min || 0);
      const max = Number(el.max || 100);
      const step = Number(el.step || 1);
      const setNativeValue = (val) => {
        const clamped = Math.max(min, Math.min(max, Math.round(val / step) * step));
        const desc = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
        desc?.set?.call(el, String(clamped));
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      };
      if (max === 260 && min === 20) setNativeValue(targets.scrollSpeedPxPerSec);
      else if (max === 600 && min === 5) setNativeValue(targets.durationSec);
      else if (max === 240 && min === 16) setNativeValue(targets.padding);
      else if (max === 96 && min === 24) setNativeValue(targets.baseFontSize);
      else if (max === 300 && min === 0) setNativeValue(targets.fadeSize);
    }
  }, targetValues);

  await page.waitForTimeout(150);

  const preSaveSliders = await page.evaluate(() =>
    Array.from(document.querySelectorAll('input[type="range"]')).map((el, idx) => ({
      idx,
      min: el.min,
      max: el.max,
      value: Number(el.value),
    }))
  );
  console.log('Pre-save slider values:', preSaveSliders);

  const presetName = `Verify-${Date.now()}`;
  const nameInput = page.locator('input[type="text"], input:not([type])').first();
  if (await nameInput.count()) {
    await nameInput.fill(presetName);
  }

  const saveBtn = page.getByRole('button', { name: /^save$/i }).first();
  await saveBtn.click();
  await page.waitForTimeout(250);

  const savedPresets = await page.evaluate(() => {
    const raw = localStorage.getItem('scrollwrite_custom_presets_v1') || '[]';
    return JSON.parse(raw);
  });

  if (!Array.isArray(savedPresets) || savedPresets.length === 0) {
    console.error('FAIL: No custom presets found in scrollwrite_custom_presets_v1 after clicking Save');
    process.exit(1);
  }

  const newest = savedPresets[0];
  console.log('Newest saved preset:', {
    id: newest.id,
    label: newest.label,
    durationSec: newest.durationSec,
    scrollSpeedPxPerSec: newest.scrollSpeedPxPerSec,
    padding: newest.padding,
    baseFontSize: newest.baseFontSize,
    fadeSize: newest.fadeSize,
    fps: newest.fps,
  });

  const presetFieldByRange = (min, max) => {
    if (max === 600 && min === '5') return ['durationSec', newest.durationSec];
    if (max === 260 && min === '20') return ['scrollSpeedPxPerSec', newest.scrollSpeedPxPerSec];
    if (max === 240 && min === '16') return ['padding', newest.padding];
    if (max === 96 && min === '24') return ['baseFontSize', newest.baseFontSize];
    if (max === 300 && min === '0') return ['fadeSize', newest.fadeSize];
    return null;
  };

  // Verify pre-save slider values match what was saved in localStorage
  const mismatches = [];
  for (const s of preSaveSliders) {
    const mapping = presetFieldByRange(s.min, s.max);
    if (mapping && s.value !== mapping[1]) {
      mismatches.push({
        stage: 'save',
        field: mapping[0],
        displayedBeforeSave: s.value,
        savedInStorage: mapping[1],
      });
    }
  }

  // Mutate sliders away, then re-activate newest custom preset
  await page.evaluate(() => {
    const ranges = Array.from(document.querySelectorAll('input[type="range"]'));
    for (const el of ranges) {
      const desc = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
      desc?.set?.call(el, el.max || '100');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  await page.waitForTimeout(150);

  const activateBtn = page.getByRole('button', { name: new RegExp(newest.label, 'i') }).first();
  if (await activateBtn.count()) {
    await activateBtn.click();
    await page.waitForTimeout(250);
  } else {
    console.error(`FAIL: Could not find activation button for preset "${newest.label}"`);
    process.exit(1);
  }

  const restoredRangeValues = await page.evaluate(() =>
    Array.from(document.querySelectorAll('input[type="range"]')).map((el, idx) => ({
      idx,
      min: el.min,
      max: el.max,
      value: Number(el.value),
    }))
  );
  console.log('Restored slider values after re-activation:', restoredRangeValues);

  for (const r of restoredRangeValues) {
    const mapping = presetFieldByRange(r.min, r.max);
    if (mapping && r.value !== mapping[1]) {
      mismatches.push({
        stage: 'restore',
        field: mapping[0],
        savedInStorage: mapping[1],
        restoredAfterActivate: r.value,
      });
    }
  }

  if (mismatches.length > 0) {
    console.error('FAIL: Preset save/restore mismatches detected:', mismatches);
    process.exit(1);
  }

  console.log('PASS: Strict round-trip save and restore assertions passed for all preset sliders');
} finally {
  await browser.close();
}
