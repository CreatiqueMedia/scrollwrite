import { NextResponse } from 'next/server';
import { execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import os from 'os';
import path from 'path';

const execFileAsync = promisify(execFile);
const FFMPEG_BIN = '/usr/local/bin/ffmpeg';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawSegments: unknown[] = Array.isArray(body?.segments) ? body.segments : [];
    const rawOutput = typeof body?.outputFilename === 'string' ? body.outputFilename : '';

    const docsDir = path.join(os.homedir(), 'Documents', 'ScrollWrite');
    fs.mkdirSync(docsDir, { recursive: true });

    const cleanSegments = rawSegments
      .filter((item): item is string => typeof item === 'string')
      .map((name) => path.basename(name).replace(/[^a-zA-Z0-9._-]/g, ''))
      .filter(Boolean);

    if (cleanSegments.length < 2) {
      return NextResponse.json(
        { ok: false, error: 'Provide at least two exported segment filenames to merge.' },
        { status: 400 }
      );
    }

    const resolvedInputs: string[] = [];
    for (const segName of cleanSegments) {
      const fullSegPath = path.join(docsDir, segName);
      if (!fs.existsSync(fullSegPath)) {
        return NextResponse.json(
          { ok: false, error: `Missing segment file in ~/Documents/ScrollWrite: ${segName}` },
          { status: 404 }
        );
      }
      resolvedInputs.push(fullSegPath);
    }

    const ext = path.extname(cleanSegments[0]) || '.mp4';
    const baseOut = path.basename(rawOutput).replace(/[^a-zA-Z0-9._-]/g, '') || `scrollwrite-merged-${Date.now()}${ext}`;
    const outName = baseOut.endsWith(ext) ? baseOut : `${baseOut}${ext}`;
    const outPath = path.join(docsDir, outName);

    const listFile = path.join(os.tmpdir(), `scrollwrite-concat-${Date.now()}.txt`);
    fs.writeFileSync(
      listFile,
      resolvedInputs.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'),
      'utf8'
    );

    try {
      await execFileAsync(FFMPEG_BIN, ['-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', outPath]);
    } catch {
      await execFileAsync(FFMPEG_BIN, [
        '-y',
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        listFile,
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        outPath,
      ]);
    } finally {
      fs.rmSync(listFile, { force: true });
    }

    return NextResponse.json({
      ok: true,
      folderPath: docsDir,
      outputFilename: outName,
      outputPath: outPath,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Unable to merge segments' },
      { status: 500 }
    );
  }
}
