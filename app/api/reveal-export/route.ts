import { NextResponse } from 'next/server';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { EXPORT_DIR, ensureExportDirs, guardLocal, insideDir, safeBasename } from '@/lib/server/local';

export const runtime = 'nodejs';

/** Opens ~/Documents/ScrollWrite in Finder / Explorer / the file manager, selecting a file if named. */
export async function POST(req: Request) {
  const denied = guardLocal(req, { mutating: true });
  if (denied) return denied;
  try {
    const body = await req.json().catch(() => ({}));
    ensureExportDirs();
    const name = safeBasename(body?.filename, '');
    const candidate = name ? insideDir(EXPORT_DIR, name) : null;
    const target = candidate && fs.existsSync(candidate) ? candidate : null;

    if (process.platform === 'darwin') {
      execFile('open', target ? ['-R', target] : [EXPORT_DIR], () => {});
    } else if (process.platform === 'win32') {
      execFile('explorer.exe', target ? [`/select,${target}`] : [EXPORT_DIR], () => {});
    } else {
      execFile('xdg-open', [EXPORT_DIR], () => {});
    }
    return NextResponse.json({ ok: true, folderPath: EXPORT_DIR, targetPath: target ?? EXPORT_DIR });
  } catch (err) {
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : 'Unable to open folder' }, { status: 500 });
  }
}
