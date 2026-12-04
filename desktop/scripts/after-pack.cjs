'use strict';
// electron-builder afterPack hook (before signing): a macOS build keeps only its own architecture's FFprobe.
// ffprobe-static ships both darwin/x64 and darwin/arm64, and the macOS release packages both architectures.
const fs = require('node:fs');
const path = require('node:path');

const ARCH = { 0: 'ia32', 1: 'x64', 2: 'armv7l', 3: 'arm64', 4: 'universal' };

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') return;
  const arch = ARCH[context.arch];
  const app = `${context.packager.appInfo.productFilename}.app`;
  const binDir = path.join(context.appOutDir, app, 'Contents', 'Resources', 'app.asar.unpacked', 'node_modules', 'ffprobe-static', 'bin', 'darwin');
  if (!fs.existsSync(binDir)) return;
  for (const a of fs.readdirSync(binDir)) {
    if (a !== arch) fs.rmSync(path.join(binDir, a), { recursive: true, force: true });
  }
};
