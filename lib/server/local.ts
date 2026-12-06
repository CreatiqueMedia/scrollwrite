// Server-side only: imported by app/api routes, never by client components.
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { NextResponse } from 'next/server';

const execFileAsync = promisify(execFile);

/** One export folder for every route (it used to be ~/ScrollWrite in one route and ~/Documents/ScrollWrite in others). */
export const EXPORT_DIR = path.join(os.homedir(), 'Documents', 'ScrollWrite');
export const CLIPS_DIR = path.join(EXPORT_DIR, 'clips');

export function ensureExportDirs(): void {
  fs.mkdirSync(EXPORT_DIR, { recursive: true });
  fs.mkdirSync(CLIPS_DIR, { recursive: true });
}

export function safeBasename(input: unknown, fallback: string): string {
  const raw = typeof input === 'string' ? input.trim() : '';
  const base = path.basename(raw).replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '');
  return base || fallback;
}

/** Resolves a name inside one of our folders, or null if it would escape it. */
export function insideDir(dir: string, name: string): string | null {
  const full = path.resolve(dir, name);
  return full.startsWith(path.resolve(dir) + path.sep) ? full : null;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

function hostnameOf(hostHeader: string | null): string {
  if (!hostHeader) return '';
  if (hostHeader.startsWith('[')) return hostHeader.slice(0, hostHeader.indexOf(']') + 1);
  return hostHeader.split(':')[0];
}

/**
 * The local API runs programs and writes files on this computer, so it answers only to this computer:
 * the Host must be localhost, a browser Origin (if sent) must be localhost, and every state-changing call must carry
 * the X-ScrollWrite header, which a page on another origin cannot send without a CORS preflight we never grant.
 */
export function guardLocal(req: Request, opts: { mutating?: boolean } = {}): NextResponse | null {
  const host = hostnameOf(req.headers.get('host'));
  if (!LOCAL_HOSTS.has(host)) {
    return NextResponse.json({ ok: false, error: 'ScrollWrite local API accepts requests from this computer only.' }, { status: 403 });
  }
  const origin = req.headers.get('origin');
  if (origin) {
    let originHost = '';
    try {
      originHost = new URL(origin).hostname;
    } catch {
      return NextResponse.json({ ok: false, error: 'Bad Origin header.' }, { status: 403 });
    }
    if (!LOCAL_HOSTS.has(originHost) && !LOCAL_HOSTS.has(`[${originHost}]`)) {
      return NextResponse.json({ ok: false, error: 'Cross-origin request refused.' }, { status: 403 });
    }
  }
  if (opts.mutating && req.headers.get('x-scrollwrite') !== '1') {
    return NextResponse.json({ ok: false, error: 'Missing X-ScrollWrite header.' }, { status: 403 });
  }
  return null;
}

// ---------------- FFmpeg discovery (macOS, Windows, Linux) ----------------

function isExecutable(p: string): boolean {
  try {
    fs.accessSync(p, process.platform === 'win32' ? fs.constants.F_OK : fs.constants.X_OK);
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

function wingetCandidates(binary: string): string[] {
  const local = process.env.LOCALAPPDATA;
  if (!local) return [];
  const out = [path.join(local, 'Microsoft', 'WinGet', 'Links', `${binary}.exe`)];
  const pkgs = path.join(local, 'Microsoft', 'WinGet', 'Packages');
  try {
    for (const pkg of fs.readdirSync(pkgs)) {
      if (!/ffmpeg/i.test(pkg)) continue;
      const pkgDir = path.join(pkgs, pkg);
      for (const sub of fs.readdirSync(pkgDir)) {
        out.push(path.join(pkgDir, sub, 'bin', `${binary}.exe`));
      }
    }
  } catch {
    // no winget packages folder
  }
  return out;
}

function knownCandidates(binary: 'ffmpeg' | 'ffprobe'): string[] {
  if (process.platform === 'win32') {
    return [
      ...wingetCandidates(binary),
      `C:\\ffmpeg\\bin\\${binary}.exe`,
      path.join(process.env.ProgramFiles || 'C:\\Program Files', 'ffmpeg', 'bin', `${binary}.exe`),
      path.join(os.homedir(), 'scoop', 'shims', `${binary}.exe`),
      `C:\\ProgramData\\chocolatey\\bin\\${binary}.exe`,
    ];
  }
  return [`/opt/homebrew/bin/${binary}`, `/usr/local/bin/${binary}`, `/usr/bin/${binary}`, `/snap/bin/${binary}`];
}

async function onPath(binary: string, verify = true): Promise<string | null> {
  try {
    const finder = process.platform === 'win32' ? 'where' : 'which';
    const { stdout } = await execFileAsync(finder, [binary], { timeout: 4000, windowsHide: true });
    const first = stdout.split(/\r?\n/).map((s) => s.trim()).find(Boolean);
    // winget.exe is an app-execution alias, not a regular file, so it is trusted as `where` reports it.
    return first && (!verify || isExecutable(first)) ? first : null;
  } catch {
    return null;
  }
}

/** FFMPEG_PATH / FFPROBE_PATH, then PATH, then the usual install folders (a fresh winget install is not on this process's PATH yet). */
export async function resolveBinary(binary: 'ffmpeg' | 'ffprobe'): Promise<string | null> {
  const envPath = process.env[binary === 'ffmpeg' ? 'FFMPEG_PATH' : 'FFPROBE_PATH'];
  // The desktop app points these at its bundled copies; if one cannot run here, fall back to a system install.
  if (envPath && isExecutable(envPath) && (await runs(envPath))) return envPath;
  const fromPath = await onPath(binary);
  if (fromPath) return fromPath;
  const found = knownCandidates(binary).find(isExecutable);
  if (found) return found;
  if (binary === 'ffprobe') {
    const ff = await resolveBinary('ffmpeg');
    if (ff) {
      const sibling = path.join(path.dirname(ff), process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe');
      if (isExecutable(sibling)) return sibling;
    }
  }
  return null;
}

export async function ffmpegVersion(bin: string): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync(bin, ['-version'], { timeout: 6000, windowsHide: true });
    return (stdout.split(/\r?\n/)[0] || '').trim() || null;
  } catch {
    return null;
  }
}

const runsCache = new Map<string, boolean>();

async function runs(bin: string): Promise<boolean> {
  if (!runsCache.has(bin)) runsCache.set(bin, (await ffmpegVersion(bin)) !== null);
  return runsCache.get(bin) === true;
}

/** "bundled" for the copy shipped inside the desktop app, "managed" for the Care Plan's updated copy, else "system". */
export function binarySource(binary: 'ffmpeg' | 'ffprobe', resolved: string | null): 'bundled' | 'managed' | 'system' | null {
  if (!resolved) return null;
  const same = (p: string | undefined) => Boolean(p) && path.resolve(p as string) === path.resolve(resolved);
  if (same(process.env[binary === 'ffmpeg' ? 'SCROLLWRITE_MANAGED_FFMPEG' : 'SCROLLWRITE_MANAGED_FFPROBE'])) return 'managed';
  return same(process.env[binary === 'ffmpeg' ? 'SCROLLWRITE_BUNDLED_FFMPEG' : 'SCROLLWRITE_BUNDLED_FFPROBE']) ? 'bundled' : 'system';
}

/** How this platform can install FFmpeg for the user, if at all. */
export async function installerFor(): Promise<{ tool: 'winget' | 'brew'; cmd: string; args: string[] } | null> {
  if (process.platform === 'win32') {
    const winget = await onPath('winget', false);
    if (winget) {
      return {
        tool: 'winget',
        cmd: winget,
        args: ['install', '--id', 'Gyan.FFmpeg.Essentials', '-e', '--accept-source-agreements', '--accept-package-agreements', '--silent'],
      };
    }
    return null;
  }
  if (process.platform === 'darwin') {
    const brew = ['/opt/homebrew/bin/brew', '/usr/local/bin/brew'].find(isExecutable) || (await onPath('brew'));
    return brew ? { tool: 'brew', cmd: brew, args: ['install', 'ffmpeg'] } : null;
  }
  return null;
}

export const MANUAL_INSTALL_HINT: Record<string, string> = {
  win32: 'Run in a terminal: winget install --id Gyan.FFmpeg.Essentials -e',
  darwin: 'Install Homebrew (https://brew.sh), then run: brew install ffmpeg',
  linux: 'Install with your package manager, e.g. sudo apt install ffmpeg',
};

export function runProcess(
  cmd: string,
  args: string[],
  onStderr?: (text: string) => void
): Promise<{ code: number | null; stderrTail: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { windowsHide: true });
    let tail = '';
    child.stderr.on('data', (chunk: Buffer) => {
      const s = chunk.toString();
      tail = (tail + s).slice(-4000);
      onStderr?.(s);
    });
    child.stdout.on('data', () => {});
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stderrTail: tail }));
  });
}

export async function probeMedia(
  ffprobe: string,
  file: string
): Promise<{ durationSec: number; hasAudio: boolean; hasVideo: boolean }> {
  const { stdout } = await execFileAsync(
    ffprobe,
    ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type', '-of', 'json', file],
    { timeout: 15000, windowsHide: true }
  );
  const j = JSON.parse(stdout) as { format?: { duration?: string }; streams?: { codec_type?: string }[] };
  const types = (j.streams || []).map((s) => s.codec_type);
  return {
    durationSec: Math.max(0, parseFloat(j.format?.duration || '0') || 0),
    hasAudio: types.includes('audio'),
    hasVideo: types.includes('video'),
  };
}
