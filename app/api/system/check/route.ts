import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { binarySource, EXPORT_DIR, ffmpegVersion, guardLocal, installerFor, MANUAL_INSTALL_HINT, resolveBinary } from '@/lib/server/local';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Level = 'pass' | 'warn' | 'fail';
type Check = { id: string; label: string; level: Level; value: string; detail?: string };

const GB = 1024 ** 3;

function osCheck(): Check {
  const release = os.release();
  const major = parseInt(release.split('.')[0] || '0', 10);
  const shown = process.env.SCROLLWRITE_OS_VERSION || (typeof os.version === 'function' ? os.version() : '') || release;
  if (process.platform === 'darwin') {
    // Darwin 21 is macOS 12 Monterey, the oldest macOS the desktop app's Electron runtime supports.
    const macos = `macOS ${process.env.SCROLLWRITE_OS_VERSION || `(Darwin ${release})`}`;
    return major >= 21
      ? { id: 'os', label: 'Operating system', level: 'pass', value: macos }
      : { id: 'os', label: 'Operating system', level: 'fail', value: macos, detail: 'ScrollWrite Studio needs macOS 12 Monterey or later.' };
  }
  if (process.platform === 'win32') {
    const name = typeof os.version === 'function' ? os.version() : 'Windows';
    const win = `${name} (${process.env.SCROLLWRITE_OS_VERSION || release})`;
    return major >= 10
      ? { id: 'os', label: 'Operating system', level: 'pass', value: win }
      : { id: 'os', label: 'Operating system', level: 'fail', value: win, detail: 'ScrollWrite Studio needs Windows 10 or 11 (64-bit).' };
  }
  return { id: 'os', label: 'Operating system', level: 'warn', value: `${shown} (${release})`, detail: 'Linux runs from source (npm run local); the installers are for macOS and Windows.' };
}

async function diskCheck(): Promise<Check> {
  // The ScrollWrite folder may not exist yet; measure the nearest folder that does.
  let dir = EXPORT_DIR;
  while (!fs.existsSync(dir) && path.dirname(dir) !== dir) dir = path.dirname(dir);
  try {
    const st = await fs.promises.statfs(dir);
    const free = st.bavail * st.bsize;
    const value = `${(free / GB).toFixed(1)} GB free (${dir})`;
    if (free < 2 * GB) return { id: 'disk', label: 'Free space for exports', level: 'fail', value, detail: 'Free up space: a long 1080p video can take several gigabytes.' };
    if (free < 10 * GB) return { id: 'disk', label: 'Free space for exports', level: 'warn', value, detail: '10 GB or more is recommended for long videos.' };
    return { id: 'disk', label: 'Free space for exports', level: 'pass', value };
  } catch (err) {
    return { id: 'disk', label: 'Free space for exports', level: 'warn', value: 'unknown', detail: err instanceof Error ? err.message : String(err) };
  }
}

function memoryCheck(): Check {
  const total = os.totalmem();
  const value = `${(total / GB).toFixed(1)} GB`;
  return total < 8 * GB
    ? { id: 'memory', label: 'Memory', level: 'warn', value, detail: '8 GB or more is recommended for 1080p and long videos.' }
    : { id: 'memory', label: 'Memory', level: 'pass', value };
}

async function toolCheck(binary: 'ffmpeg' | 'ffprobe'): Promise<Check & { path: string | null; source: 'bundled' | 'managed' | 'system' | null }> {
  const label = binary === 'ffmpeg' ? 'FFmpeg' : 'FFprobe';
  const bin = await resolveBinary(binary);
  const version = bin ? await ffmpegVersion(bin) : null;
  const source = binarySource(binary, bin);
  if (!bin || !version) {
    return { id: binary, label, level: 'fail', value: bin ? `found but does not run: ${bin}` : 'not found', path: bin, source };
  }
  return {
    id: binary,
    label,
    level: 'pass',
    value: version.replace(/ Copyright.*/, ''),
    detail: `${{ bundled: 'Bundled with ScrollWrite', managed: 'Kept up to date by the ScrollWrite Care Plan', system: 'System install' }[source ?? 'system']}: ${bin}`,
    path: bin,
    source,
  };
}

/** The desktop app's prerequisite check: OS, free space, memory, FFmpeg and FFprobe. */
export async function GET(req: Request) {
  const denied = guardLocal(req);
  if (denied) return denied;

  const [disk, ffmpeg, ffprobe, installer] = await Promise.all([diskCheck(), toolCheck('ffmpeg'), toolCheck('ffprobe'), installerFor()]);
  const checks: Check[] = [osCheck(), disk, memoryCheck(), ffmpeg, ffprobe];
  return NextResponse.json({
    ok: true,
    desktop: process.env.SCROLLWRITE_DESKTOP === '1',
    appVersion: process.env.SCROLLWRITE_APP_VERSION || null,
    platform: process.platform,
    arch: process.arch,
    exportDir: EXPORT_DIR,
    checks: checks.map((c) => ({ id: c.id, label: c.label, level: c.level, value: c.value, detail: c.detail })),
    ffmpeg: { path: ffmpeg.path, source: ffmpeg.source, ok: ffmpeg.level === 'pass' },
    ffprobe: { path: ffprobe.path, source: ffprobe.source, ok: ffprobe.level === 'pass' },
    installer: installer?.tool ?? null,
    manualHint: MANUAL_INSTALL_HINT[process.platform] ?? MANUAL_INSTALL_HINT.linux,
    ready: checks.every((c) => c.level !== 'fail'),
  });
}
