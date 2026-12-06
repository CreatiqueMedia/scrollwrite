// Tests for the ScrollWrite Care Plan: licence keys, signed entitlements (hosted signer vs desktop verifier), the
// update-feed rewrite, entitlement refresh and the managed FFmpeg installer. Usage: node scripts/test-care.mjs
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { licenseKeyFor, signEntitlement, subscriptionFromKey, verifyEntitlement } from '../lib/server/care.ts';
import { absolutizeFeed } from '../lib/updateFeed.ts';

const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
const priv = privateKey.export({ type: 'pkcs8', format: 'pem' });
const pub = publicKey.export({ type: 'spki', format: 'pem' });
process.env.SCROLLWRITE_ENTITLEMENT_PUBLIC_KEY = pub;
process.env.SCROLLWRITE_CARE_HOST = 'https://care.test';
const require = createRequire(import.meta.url);
const care = require('../desktop/lib/care.cjs');

// licence keys
const secret = 'test-secret';
const key = licenseKeyFor('sub_1ABCdef', secret);
assert.match(key, /^SWC-sub_1ABCdef-[A-Za-z0-9_-]{22}$/);
assert.equal(subscriptionFromKey(key, secret), 'sub_1ABCdef');
assert.equal(subscriptionFromKey(` ${key} `, secret), 'sub_1ABCdef');
assert.equal(subscriptionFromKey(key, 'other-secret'), null);
assert.equal(subscriptionFromKey(key.replace('sub_1ABCdef', 'sub_1ABCdeg'), secret), null);
assert.equal(subscriptionFromKey('SWC-nonsense', secret), null);

// entitlements: signed on the server, verified by both the server and the desktop app
const now = Math.floor(Date.now() / 1000);
const good = signEntitlement({ v: 1, plan: 'care', sub: 'sub_1', status: 'active', iat: now, exp: now + 3600 }, priv);
assert.equal(verifyEntitlement(good, priv)?.sub, 'sub_1');
assert.equal(care.verifyToken(good)?.sub, 'sub_1');
const expired = signEntitlement({ v: 1, plan: 'care', sub: 'sub_1', status: 'active', iat: now - 10, exp: now - 1 }, priv);
assert.equal(care.verifyToken(expired), null);
assert.equal(verifyEntitlement(expired, priv), null);
const [body, sig] = good.split('.');
const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url')), exp: now + 9e8 })).toString('base64url');
assert.equal(care.verifyToken(`${forged}.${sig}`), null);
const other = crypto.generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' });
assert.equal(care.verifyToken(signEntitlement({ v: 1, plan: 'care', sub: 'x', status: 'active', iat: now, exp: now + 60 }, other)), null);

// update feed: relative installer names become absolute GitHub URLs; absolute ones are left alone
const yml = [
  'version: 0.2.0',
  'files:',
  '  - url: ScrollWrite-Studio-Setup-0.2.0.exe',
  '    sha512: abc',
  "path: 'ScrollWrite-Studio-Setup-0.2.0.exe'",
  'releaseNotes: url: not-a-file-line',
  '  - url: https://example.com/x.exe',
].join('\n');
const out = absolutizeFeed(yml, 'v0.2.0');
assert.match(out, /- url: https:\/\/github\.com\/CreatiqueMedia\/scrollwrite\/releases\/download\/v0\.2\.0\/ScrollWrite-Studio-Setup-0\.2\.0\.exe/);
assert.match(out, /^path: https:\/\/github\.com\/.+\/ScrollWrite-Studio-Setup-0\.2\.0\.exe$/m);
assert.match(out, /- url: https:\/\/example\.com\/x\.exe/);
assert.match(out, /releaseNotes: url: not-a-file-line/);

// entitlement refresh with a stubbed server
const realFetch = globalThis.fetch;
const reply = (status, data) => async () => new Response(JSON.stringify(data), { status });
globalThis.fetch = reply(200, { ok: true, token: good });
let state = await care.refreshEntitlement({ key }, { force: true });
assert.equal(state.token, good);
globalThis.fetch = reply(402, { ok: false, error: 'lapsed' });
state = await care.refreshEntitlement(state, { force: true });
assert.equal(state.token, null, 'a lapsed subscription turns updates off');
globalThis.fetch = async () => {
  throw new Error('offline');
};
state = await care.refreshEntitlement({ key, token: good, checkedAt: 0 }, { force: true });
assert.equal(state.token, good, 'being offline keeps the saved entitlement');
assert.match(state.lastError, /offline/);

// managed FFmpeg: only a build whose checksum matches and which runs is installed
const ffmpegBin = require('../desktop/node_modules/ffmpeg-static');
const bytes = fs.readFileSync(ffmpegBin);
const sha = crypto.createHash('sha256').update(bytes).digest('hex');
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'scrollwrite-care-'));
const feed = (sha256) => async (url) => {
  if (String(url).startsWith('https://care.test/api/care/ffmpeg')) {
    const entry = { url: 'https://dl.test/bin', sha256, size: bytes.length };
    return new Response(JSON.stringify({ ok: true, build: { version: '7.1-test', ffmpeg: entry, ffprobe: entry, source: 'https://src.test' } }));
  }
  return new Response(bytes);
};
try {
  globalThis.fetch = feed('0'.repeat(64));
  await assert.rejects(care.updateFfmpeg({ key, token: good }, userData), /checksum mismatch/);
  assert.equal(care.managedFfmpeg({ ffmpeg: { version: '7.1-test' } }, userData), null);

  globalThis.fetch = feed(sha);
  const next = await care.updateFfmpeg({ key, token: good }, userData);
  assert.equal(next.ffmpeg.version, '7.1-test');
  const managed = care.managedFfmpeg(next, userData);
  assert.ok(managed && fs.existsSync(managed.ffmpeg) && fs.existsSync(managed.ffprobe));
  assert.match(fs.readFileSync(path.join(userData, 'ffmpeg', '7.1-test', 'SOURCE.txt'), 'utf8'), /https:\/\/src\.test/);

  assert.deepEqual(await care.updateFfmpeg({ key, token: expired }, userData), { key, token: expired }, 'no plan, no download');
} finally {
  globalThis.fetch = realFetch;
  fs.rmSync(userData, { recursive: true, force: true });
}

console.log('Care Plan tests passed.');
