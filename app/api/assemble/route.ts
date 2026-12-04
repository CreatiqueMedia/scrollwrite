import { NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';
import {
  CLIPS_DIR,
  EXPORT_DIR,
  ensureExportDirs,
  guardLocal,
  insideDir,
  probeMedia,
  resolveBinary,
  runProcess,
  safeBasename,
} from '@/lib/server/local';

export const runtime = 'nodejs';

type Piece = { folder: 'clips' | 'exports'; name: string };

function even(n: number, fallback: number): number {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v) || v < 16 || v > 7680) return fallback;
  return v - (v % 2);
}

/**
 * Intro + scroll video + outro (any of them optional, in that order) into one MP4.
 * Every piece is scaled and padded to the project frame, set to one frame rate and to 48 kHz stereo audio (a silent
 * track is added where a clip has none), then joined with the concat filter. That works with mismatched clips,
 * where a stream-copy concat would fail.
 */
export async function POST(req: Request) {
  const denied = guardLocal(req, { mutating: true });
  if (denied) return denied;

  try {
    const body = await req.json().catch(() => ({}));
    const pieces: Piece[] = (Array.isArray(body?.pieces) ? body.pieces : [])
      .filter((p: unknown): p is Piece => !!p && typeof (p as Piece).name === 'string')
      .map((p: Piece) => ({ folder: p.folder === 'clips' ? 'clips' : 'exports', name: safeBasename(p.name, '') }))
      .filter((p: Piece) => p.name);
    if (pieces.length < 2) {
      return NextResponse.json({ ok: false, error: 'Choose at least two pieces to join (intro, video, outro).' }, { status: 400 });
    }

    const width = even(body?.width, 1080);
    const height = even(body?.height, 1920);
    const fps = Math.max(15, Math.min(60, Math.round(Number(body?.fps) || 30)));

    const [ffmpeg, ffprobe] = await Promise.all([resolveBinary('ffmpeg'), resolveBinary('ffprobe')]);
    if (!ffmpeg || !ffprobe) {
      return NextResponse.json({ ok: false, error: 'FFmpeg (with ffprobe) not found. Install it from the Local Mode panel.' }, { status: 424 });
    }

    ensureExportDirs();
    const files: string[] = [];
    for (const p of pieces) {
      const full = insideDir(p.folder === 'clips' ? CLIPS_DIR : EXPORT_DIR, p.name);
      if (!full || !fs.existsSync(full)) {
        return NextResponse.json({ ok: false, error: `File not found: ${p.name}` }, { status: 404 });
      }
      files.push(full);
    }

    const probes = await Promise.all(files.map((f) => probeMedia(ffprobe, f)));
    const bad = probes.findIndex((p) => !p.hasVideo);
    if (bad >= 0) {
      return NextResponse.json({ ok: false, error: `${pieces[bad].name} has no video stream.` }, { status: 400 });
    }

    const args: string[] = ['-y'];
    files.forEach((f) => args.push('-i', f));
    // one silent source per clip that lacks audio, trimmed to that clip's length
    const silentIndex: Record<number, number> = {};
    let nextInput = files.length;
    probes.forEach((p, i) => {
      if (!p.hasAudio) {
        args.push('-f', 'lavfi', '-t', p.durationSec.toFixed(3), '-i', 'anullsrc=r=48000:cl=stereo');
        silentIndex[i] = nextInput++;
      }
    });

    const filters: string[] = [];
    const concatInputs: string[] = [];
    files.forEach((_, i) => {
      filters.push(
        `[${i}:v]scale=${width}:${height}:force_original_aspect_ratio=decrease,` +
          `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=${fps},format=yuv420p[v${i}]`
      );
      const aSrc = silentIndex[i] !== undefined ? `${silentIndex[i]}:a` : `${i}:a`;
      filters.push(`[${aSrc}]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo[a${i}]`);
      concatInputs.push(`[v${i}][a${i}]`);
    });
    filters.push(`${concatInputs.join('')}concat=n=${files.length}:v=1:a=1[vout][aout]`);

    let outName = safeBasename(body?.outputFilename, `scrollwrite-assembled-${Date.now()}.mp4`);
    if (path.extname(outName).toLowerCase() !== '.mp4') outName += '.mp4';
    const outPath = insideDir(EXPORT_DIR, outName);
    if (!outPath) return NextResponse.json({ ok: false, error: 'Bad output filename.' }, { status: 400 });

    args.push(
      '-filter_complex', filters.join(';'),
      '-map', '[vout]', '-map', '[aout]',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart',
      outPath
    );

    const r = await runProcess(ffmpeg, args);
    if (r.code !== 0) {
      fs.rmSync(outPath, { force: true });
      throw new Error(r.stderrTail.trim().slice(-800) || `ffmpeg exited with code ${r.code}`);
    }
    const total = probes.reduce((s, p) => s + p.durationSec, 0);
    return NextResponse.json({
      ok: true,
      outputFilename: outName,
      outputPath: outPath,
      folderPath: EXPORT_DIR,
      durationSec: Math.round(total * 10) / 10,
      bytes: fs.statSync(outPath).size,
    });
  } catch (err) {
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : 'Assembly failed' }, { status: 500 });
  }
}
