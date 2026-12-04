// ffprobe-static ships ffprobe for every platform (about 350 MB). Only this platform's binaries can be packaged here
// (electron-builder builds Windows on Windows and macOS on macOS), so the rest are removed after install.
// Set SCROLLWRITE_KEEP_ALL_FFPROBE=1 to keep them.
const fs = require('node:fs');
const path = require('node:path');

if (process.env.SCROLLWRITE_KEEP_ALL_FFPROBE === '1') process.exit(0);

let binDir;
try {
  binDir = path.join(path.dirname(require.resolve('ffprobe-static/package.json')), 'bin');
} catch {
  process.exit(0);
}
if (!fs.existsSync(binDir)) process.exit(0);

for (const platform of fs.readdirSync(binDir)) {
  if (platform !== process.platform) {
    fs.rmSync(path.join(binDir, platform), { recursive: true, force: true });
    console.log(`prune-ffprobe: removed ffprobe-static/bin/${platform}`);
    continue;
  }
  // macOS builds both x64 and arm64 on one machine, so it keeps both; elsewhere only this machine's arch is packaged.
  if (platform === 'darwin') continue;
  for (const arch of fs.readdirSync(path.join(binDir, platform))) {
    if (arch === process.arch) continue;
    fs.rmSync(path.join(binDir, platform, arch), { recursive: true, force: true });
    console.log(`prune-ffprobe: removed ffprobe-static/bin/${platform}/${arch}`);
  }
}
