// Tests FFmpeg assembly's intro/outro limits without limiting the main video.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const base = process.argv[2] || 'http://127.0.0.1:3000';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scrollwrite-assembly-'));
const prefix = `scrollwrite-test-${randomUUID()}`;
const saved = [];
const headers = { 'X-ScrollWrite': '1' };

try {
  const pieces = {};
  for (const seconds of [4, 5, 30, 31]) {
    const name = `${prefix}-${seconds}.mp4`;
    const file = path.join(dir, name);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=red:size=160x90:rate=15:duration=${seconds}`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', file]);
    const response = await fetch(`${base}/api/export-file`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/octet-stream', 'X-Filename': name, 'X-Folder': 'clips' },
      body: fs.readFileSync(file),
    });
    const result = await response.json();
    if (!response.ok || !result.filePath) throw new Error(result.error || 'Test file upload failed');
    saved.push(result.filePath);
    pieces[seconds] = { folder: 'clips', name: result.filename };
  }
  for (const [seconds, role, expected] of [[4, 'intro', 400], [31, 'outro', 400], [5, 'intro', 200], [30, 'outro', 200]]) {
    const main = { ...pieces[4], role: 'main' };
    const clip = { ...pieces[seconds], role };
    const outputFilename = `${prefix}-output-${seconds}.mp4`;
    const response = await fetch(`${base}/api/assemble`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ pieces: role === 'intro' ? [clip, main] : [main, clip], width: 160, height: 90, fps: 15, outputFilename }),
    });
    const result = await response.json();
    if (response.status !== expected) throw new Error(`${role} ${seconds}s: expected ${expected}, got ${response.status}: ${result.error || ''}`);
    if (expected === 400 && !result.error?.includes('between 5 and 30 seconds')) throw new Error('Missing duration error');
    if (result.outputPath) saved.push(result.outputPath);
  }
  console.log('LOCAL ASSEMBLY TEST PASSED');
} finally {
  for (const file of saved) fs.rmSync(file, { force: true });
  fs.rmSync(dir, { recursive: true, force: true });
}
