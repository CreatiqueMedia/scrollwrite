// Runs electron-builder with desktop/electron-builder.config.cjs. Extra arguments pass through, for example:
//   npm run desktop:build            unpacked app for this platform (--dir)
//   npm run desktop:dist             installers for this platform (dmg + zip on macOS, NSIS on Windows)
//   npm run desktop:dist -- --publish always   (CI: uploads to the GitHub Release; needs GH_TOKEN)
// Without --publish, nothing is uploaded.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const desktopDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = path.join(desktopDir, 'node_modules', 'electron-builder', 'cli.js');
if (!fs.existsSync(cli)) {
  console.error('package: electron-builder is not installed. Run: npm --prefix desktop install');
  process.exit(1);
}

const args = process.argv.slice(2);
if (!args.includes('--publish') && !args.some((a) => a.startsWith('--publish='))) args.push('--publish', 'never');

const r = spawnSync(process.execPath, [cli, '--config', 'electron-builder.config.cjs', ...args], { cwd: desktopDir, stdio: 'inherit' });
process.exit(r.status ?? 1);
