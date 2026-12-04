import { NextResponse } from 'next/server';
import { guardLocal, installerFor, MANUAL_INSTALL_HINT, runProcess } from '@/lib/server/local';

export const runtime = 'nodejs';

/** Installs FFmpeg with winget (Windows) or Homebrew (macOS), streaming progress as server-sent events. */
export async function POST(req: Request) {
  const denied = guardLocal(req, { mutating: true });
  if (denied) return denied;

  const installer = await installerFor();
  if (!installer) {
    return NextResponse.json(
      { ok: false, error: `No supported installer found. ${MANUAL_INSTALL_HINT[process.platform] ?? MANUAL_INSTALL_HINT.linux}` },
      { status: 400 }
    );
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: Record<string, unknown>) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
      send({ percent: 5, stage: `Starting ${installer.tool} install of FFmpeg...` });
      let percent = 10;
      const timer = setInterval(() => {
        percent = Math.min(90, percent + 5);
        send({ percent, stage: 'Installing FFmpeg...' });
      }, 2000);
      try {
        const { code, stderrTail } = await runProcess(installer.cmd, installer.args);
        clearInterval(timer);
        // winget returns a non-zero code when the package is already installed; the status check is the real test.
        send({
          percent: 100,
          stage: code === 0 ? 'FFmpeg installed.' : 'Installer finished; checking for FFmpeg...',
          ok: code === 0,
          error: code === 0 ? undefined : stderrTail.trim().slice(-600) || `${installer.tool} exited with code ${code}`,
          done: true,
        });
      } catch (err) {
        clearInterval(timer);
        send({ percent: 100, stage: 'Install failed', ok: false, error: err instanceof Error ? err.message : String(err), done: true });
      }
      controller.close();
    },
  });

  return new NextResponse(stream, {
    headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' },
  });
}
