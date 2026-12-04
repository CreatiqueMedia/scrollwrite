import { NextResponse } from 'next/server';
import { binarySource, ffmpegVersion, guardLocal, installerFor, MANUAL_INSTALL_HINT, resolveBinary } from '@/lib/server/local';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const denied = guardLocal(req);
  if (denied) return denied;

  const [ffmpeg, ffprobe, installer] = await Promise.all([resolveBinary('ffmpeg'), resolveBinary('ffprobe'), installerFor()]);
  const version = ffmpeg ? await ffmpegVersion(ffmpeg) : null;
  return NextResponse.json({
    ok: true,
    installed: Boolean(ffmpeg && version),
    binaryPath: ffmpeg,
    ffprobePath: ffprobe,
    source: binarySource('ffmpeg', ffmpeg),
    ffprobeSource: binarySource('ffprobe', ffprobe),
    desktop: process.env.SCROLLWRITE_DESKTOP === '1',
    version,
    platform: process.platform,
    installer: installer?.tool ?? null,
    manualHint: MANUAL_INSTALL_HINT[process.platform] ?? MANUAL_INSTALL_HINT.linux,
  });
}
