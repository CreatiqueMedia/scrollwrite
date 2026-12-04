import { NextResponse } from 'next/server';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EXPORT_DIR, ensureExportDirs, guardLocal, insideDir, resolveBinary, runProcess, safeBasename } from '@/lib/server/local';

export const runtime = 'nodejs';

/** Joins exported parts (same codec and size) from ~/Documents/ScrollWrite into one file, losslessly when possible. */
export async function POST(req: Request) {
  const denied = guardLocal(req, { mutating: true });
  if (denied) return denied;
  try {
    const body = await req.json().catch(() => ({}));
    const names: string[] = (Array.isArray(body?.segments) ? body.segments : [])
      .filter((s: unknown): s is string => typeof s === 'string')
      .map((s: string) => safeBasename(s, ''))
      .filter(Boolean);
    if (names.length < 2) {
      return NextResponse.json({ ok: false, error: 'Provide at least two exported part filenames to merge.' }, { status: 400 });
    }
    ensureExportDirs();
    const inputs: string[] = [];
    for (const name of names) {
      const full = insideDir(EXPORT_DIR, name);
      if (!full || !fs.existsSync(full)) {
        return NextResponse.json({ ok: false, error: `Missing part in ${EXPORT_DIR}: ${name}` }, { status: 404 });
      }
      inputs.push(full);
    }
    const ffmpeg = await resolveBinary('ffmpeg');
    if (!ffmpeg) {
      return NextResponse.json({ ok: false, error: 'FFmpeg not found. Install it from the Local Mode panel.' }, { status: 424 });
    }

    const ext = path.extname(names[0]) || '.mp4';
    let outName = safeBasename(body?.outputFilename, `scrollwrite-merged-${Date.now()}${ext}`);
    if (!outName.endsWith(ext)) outName += ext;
    const outPath = insideDir(EXPORT_DIR, outName);
    if (!outPath) return NextResponse.json({ ok: false, error: 'Bad output filename.' }, { status: 400 });

    const listFile = path.join(os.tmpdir(), `scrollwrite-concat-${Date.now()}.txt`);
    fs.writeFileSync(listFile, inputs.map((p) => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'), 'utf8');
    try {
      let r = await runProcess(ffmpeg, ['-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', '-movflags', '+faststart', outPath]);
      if (r.code !== 0) {
        r = await runProcess(ffmpeg, [
          '-y', '-f', 'concat', '-safe', '0', '-i', listFile,
          '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p',
          '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', outPath,
        ]);
      }
      if (r.code !== 0) throw new Error(r.stderrTail.trim().slice(-600) || 'ffmpeg failed');
    } finally {
      fs.rmSync(listFile, { force: true });
    }
    return NextResponse.json({ ok: true, folderPath: EXPORT_DIR, outputFilename: outName, outputPath: outPath });
  } catch (err) {
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : 'Unable to merge parts' }, { status: 500 });
  }
}
