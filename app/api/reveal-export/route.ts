import { NextResponse } from 'next/server';
import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawName = typeof body?.filename === 'string' ? body.filename : '';
    const safeName = path.basename(rawName).replace(/[^a-zA-Z0-9._-]/g, '');

    const docsDir = path.join(os.homedir(), 'Documents', 'ScrollWrite');
    fs.mkdirSync(docsDir, { recursive: true });

    const candidateFile = safeName ? path.join(docsDir, safeName) : docsDir;
    const targetPath = fs.existsSync(candidateFile) ? candidateFile : docsDir;

    if (process.platform === 'darwin') {
      if (targetPath !== docsDir) {
        execFile('open', ['-R', targetPath], () => {});
      } else {
        execFile('open', [docsDir], () => {});
      }
    } else if (process.platform === 'win32') {
      if (targetPath !== docsDir) {
        execFile('explorer.exe', ['/select,', targetPath], () => {});
      } else {
        execFile('explorer.exe', [docsDir], () => {});
      }
    }

    return NextResponse.json({
      ok: true,
      folderPath: docsDir,
      targetPath,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Unable to reveal folder' },
      { status: 500 }
    );
  }
}
