import { NextResponse } from 'next/server';
import fs from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import { CLIPS_DIR, EXPORT_DIR, ensureExportDirs, guardLocal, insideDir, safeBasename } from '@/lib/server/local';

export const runtime = 'nodejs';

const MAX_BYTES = 16 * 1024 ** 3; // 16 GB: long 1080p/4K exports, never unbounded

/**
 * Saves one file into ~/Documents/ScrollWrite (or its clips/ folder), streamed straight to disk.
 * Body: the raw file bytes. Headers: X-ScrollWrite: 1, X-Filename, optional X-Folder: clips.
 */
export async function POST(req: Request) {
  const denied = guardLocal(req, { mutating: true });
  if (denied) return denied;
  if (!req.body) {
    return NextResponse.json({ ok: false, error: 'Missing file body.' }, { status: 400 });
  }
  const declared = Number(req.headers.get('content-length') || '0');
  if (declared > MAX_BYTES) {
    return NextResponse.json({ ok: false, error: 'File is larger than 16 GB.' }, { status: 413 });
  }

  ensureExportDirs();
  const folder = req.headers.get('x-folder') === 'clips' ? CLIPS_DIR : EXPORT_DIR;
  const filename = safeBasename(
    decodeURIComponent(req.headers.get('x-filename') || ''),
    `scrollwrite-export-${Date.now()}.mp4`
  );
  const outPath = insideDir(folder, filename);
  if (!outPath) {
    return NextResponse.json({ ok: false, error: 'Bad filename.' }, { status: 400 });
  }
  const partPath = `${outPath}.part`;

  let written = 0;
  const counter = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      written += chunk.byteLength;
      if (written > MAX_BYTES) {
        controller.error(new Error('File is larger than 16 GB.'));
        return;
      }
      controller.enqueue(chunk);
    },
  });

  try {
    const source = Readable.fromWeb(req.body.pipeThrough(counter) as unknown as WebReadableStream);
    await pipeline(source, fs.createWriteStream(partPath));
    fs.renameSync(partPath, outPath);
  } catch (err) {
    fs.rmSync(partPath, { force: true });
    const message = err instanceof Error ? err.message : 'Failed to save file';
    return NextResponse.json({ ok: false, error: message }, { status: message.includes('16 GB') ? 413 : 500 });
  }

  return NextResponse.json({
    ok: true,
    folderPath: folder,
    filePath: outPath,
    filename,
    bytesWritten: written,
  });
}
