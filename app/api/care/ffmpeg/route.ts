import { bearerEntitlement, billingConfigured, notConfigured } from '@/lib/server/care';
import { ffmpegBuildFor } from '@/lib/updateFeed';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The Care Plan's FFmpeg feed: the newest verified FFmpeg/FFprobe build for the caller's platform, or null. */
export async function GET(req: Request) {
  if (!billingConfigured()) return notConfigured();
  if (!bearerEntitlement(req)) {
    return Response.json({ ok: false, error: 'Managed FFmpeg updates are part of the ScrollWrite Care Plan.' }, { status: 401 });
  }
  const url = new URL(req.url);
  const build = ffmpegBuildFor(url.searchParams.get('platform') || '', url.searchParams.get('arch') || '');
  return Response.json({ ok: true, build }, { headers: { 'Cache-Control': 'no-store' } });
}
