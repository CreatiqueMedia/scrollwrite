'use strict';
// ScrollWrite Care Plan on the desktop: holds the licence key, trades it for a signed entitlement from the hosted site,
// and keeps FFmpeg/FFprobe updated from the plan's verified feed. Without the plan the app keeps working forever at the
// version installed; the user can still install or point to their own FFmpeg for free.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');

const CARE_HOST = (process.env.SCROLLWRITE_CARE_HOST || 'https://scrollwrite.theawakenedhybrid.com').replace(/\/$/, '');
const PLAN_URL = `${CARE_HOST}/plan`;
// The public half of the key the hosted site signs entitlements with (its private half is a Netlify secret).
const ENTITLEMENT_PUBLIC_KEY =
  process.env.SCROLLWRITE_ENTITLEMENT_PUBLIC_KEY ||
  '-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAbEvPfWUG+PtOHmYBSwBWoO47CXcWNmRXQaJJY0R2EQ8=\n-----END PUBLIC KEY-----\n';
const REFRESH_AFTER_MS = 20 * 60 * 60 * 1000;

/** The payload of a genuine, unexpired entitlement, or null. */
function verifyToken(token, nowSec = Math.floor(Date.now() / 1000), publicKey = ENTITLEMENT_PUBLIC_KEY) {
  if (typeof token !== 'string') return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  try {
    if (!crypto.verify(null, Buffer.from(body), crypto.createPublicKey(publicKey), Buffer.from(sig, 'base64url'))) return null;
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return payload.v === 1 && payload.plan === 'care' && payload.exp > nowSec ? payload : null;
  } catch {
    return null;
  }
}

function maskKey(key) {
  return typeof key === 'string' && key.length > 12 ? `${key.slice(0, 8)}…${key.slice(-4)}` : null;
}

/** What the plan page shows. `care` is the saved state.care object. */
function careStatus(care) {
  const payload = verifyToken(care?.token);
  return {
    active: Boolean(payload),
    until: payload ? new Date(payload.exp * 1000).toISOString() : null,
    key: maskKey(care?.key),
    lastError: care?.lastError || null,
    ffmpeg: care?.ffmpeg ? { version: care.ffmpeg.version, installedAt: care.ffmpeg.installedAt } : null,
    planUrl: PLAN_URL,
  };
}

async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

/**
 * Trades the licence key for a fresh entitlement. On a network failure the saved entitlement is kept (it is valid for
 * days), so a flaky connection never switches updates off; a lapsed or invalid subscription clears it.
 */
async function refreshEntitlement(care, { force = false } = {}) {
  if (!care?.key) return care;
  if (!force && care.checkedAt && Date.now() - care.checkedAt < REFRESH_AFTER_MS && verifyToken(care.token)) return care;
  try {
    const { status, data } = await postJson(`${CARE_HOST}/api/care/activate`, { key: care.key });
    if (data.ok && verifyToken(data.token)) return { ...care, token: data.token, checkedAt: Date.now(), lastError: null };
    if (status === 400 || status === 402) return { ...care, token: null, checkedAt: Date.now(), lastError: data.error || 'The subscription is not active.' };
    return { ...care, lastError: data.error || `The licence server answered ${status}.` };
  } catch (err) {
    return { ...care, lastError: `Could not reach the licence server: ${err.message}` };
  }
}

/** The feed electron-updater reads; the entitlement travels in the path (see app/api/care/updates). */
function updateFeedUrl(token) {
  return `${CARE_HOST}/api/care/updates/${encodeURIComponent(token)}`;
}

// ---------------- managed FFmpeg ----------------

function exe(name) {
  return process.platform === 'win32' ? `${name}.exe` : name;
}

/** Paths of the managed FFmpeg/FFprobe if both are present, else null. */
function managedFfmpeg(care, userData) {
  if (!care?.ffmpeg?.version) return null;
  const dir = path.join(userData, 'ffmpeg', care.ffmpeg.version);
  const ffmpeg = path.join(dir, exe('ffmpeg'));
  const ffprobe = path.join(dir, exe('ffprobe'));
  return fs.existsSync(ffmpeg) && fs.existsSync(ffprobe) ? { ffmpeg, ffprobe, version: care.ffmpeg.version } : null;
}

function runsVersion(bin) {
  return new Promise((resolve) => {
    execFile(bin, ['-version'], { timeout: 10000, windowsHide: true }, (err, stdout) => resolve(!err && /version/i.test(stdout)));
  });
}

async function download(entry, dest) {
  const res = await fetch(entry.url, { signal: AbortSignal.timeout(10 * 60 * 1000) });
  if (!res.ok) throw new Error(`download failed (${res.status}) for ${entry.url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (entry.size && buf.length !== entry.size) throw new Error(`size mismatch for ${path.basename(dest)}`);
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  if (sha !== String(entry.sha256).toLowerCase()) throw new Error(`checksum mismatch for ${path.basename(dest)}`);
  fs.writeFileSync(dest, buf, { mode: 0o755 });
}

/**
 * Asks the plan's FFmpeg feed for this platform's newest verified build and installs it under userData/ffmpeg/<version>
 * if it is newer than the one in use. Returns the new state.care (unchanged if nothing was installed).
 */
async function updateFfmpeg(care, userData, log = () => {}) {
  if (!verifyToken(care?.token)) return care;
  const url = `${CARE_HOST}/api/care/ffmpeg?platform=${process.platform}&arch=${process.arch}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${care.token}` }, signal: AbortSignal.timeout(15000) });
  const data = await res.json().catch(() => ({}));
  const build = data.ok ? data.build : null;
  if (!build) {
    log(`[care] no managed FFmpeg build for ${process.platform}-${process.arch}`);
    return care;
  }
  if (!/^[\w.+-]+$/.test(build.version)) throw new Error(`bad FFmpeg version label ${build.version}`);
  if (care.ffmpeg?.version === build.version && managedFfmpeg(care, userData)) return care;

  const root = path.join(userData, 'ffmpeg');
  const staging = path.join(root, `.staging-${build.version}`);
  const finalDir = path.join(root, build.version);
  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });
  try {
    await download(build.ffmpeg, path.join(staging, exe('ffmpeg')));
    await download(build.ffprobe, path.join(staging, exe('ffprobe')));
    for (const name of ['ffmpeg', 'ffprobe']) {
      if (!(await runsVersion(path.join(staging, exe(name))))) throw new Error(`the downloaded ${name} does not run on this computer`);
    }
    fs.writeFileSync(path.join(staging, 'SOURCE.txt'), `FFmpeg ${build.version} is GPL software. Corresponding source: ${build.source}\n`);
    fs.rmSync(finalDir, { recursive: true, force: true });
    fs.renameSync(staging, finalDir);
  } catch (err) {
    fs.rmSync(staging, { recursive: true, force: true });
    throw err;
  }
  // Keep the build being replaced until the next update, in case the new one misbehaves; remove anything older.
  const keep = new Set([build.version, care.ffmpeg?.version].filter(Boolean));
  for (const name of fs.readdirSync(root)) {
    if (!keep.has(name)) fs.rmSync(path.join(root, name), { recursive: true, force: true });
  }
  log(`[care] installed managed FFmpeg ${build.version}`);
  return { ...care, ffmpeg: { version: build.version, previous: care.ffmpeg?.version || null, installedAt: new Date().toISOString() } };
}

module.exports = { CARE_HOST, PLAN_URL, careStatus, managedFfmpeg, refreshEntitlement, updateFeedUrl, updateFfmpeg, verifyToken };
