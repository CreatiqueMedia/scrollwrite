'use strict';
// electron-builder beforePack hook: make node_modules/ffmpeg-static hold the FFmpeg binary for the platform and
// architecture being packaged. ffmpeg-static downloads only the build machine's binary at install time, and the macOS
// release packages x64 and arm64 on one machine.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

// electron-builder's Arch enum
const ARCH = { 0: 'ia32', 1: 'x64', 2: 'armv7l', 3: 'arm64', 4: 'universal' };

exports.default = async function beforePack(context) {
  const platform = context.electronPlatformName;
  const arch = ARCH[context.arch];
  if (!arch || arch === 'universal') throw new Error(`ScrollWrite: unsupported architecture ${context.arch}`);

  const dir = path.join(__dirname, '..', 'node_modules', 'ffmpeg-static');
  const marker = path.join(dir, '.scrollwrite-target');
  const want = `${platform}-${arch}`;
  const binaries = ['ffmpeg', 'ffmpeg.exe'].map((n) => path.join(dir, n));
  const present = binaries.some((b) => fs.existsSync(b));
  const have = fs.existsSync(marker) ? fs.readFileSync(marker, 'utf8').trim() : present ? `${process.platform}-${process.arch}` : '';
  if (present && have === want) return;

  console.log(`  • ScrollWrite: fetching FFmpeg for ${want}`);
  for (const b of binaries) fs.rmSync(b, { force: true });
  for (const extra of ['ffmpeg.LICENSE', 'ffmpeg.README', 'ffmpeg.exe.LICENSE', 'ffmpeg.exe.README']) fs.rmSync(path.join(dir, extra), { force: true });
  execFileSync(process.execPath, [path.join(dir, 'install.js')], {
    cwd: dir,
    stdio: 'inherit',
    env: { ...process.env, npm_config_platform: platform, npm_config_arch: arch },
  });
  fs.writeFileSync(marker, want);
};
