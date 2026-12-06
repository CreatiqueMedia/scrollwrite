import { billingConfigured, notConfigured, privateKeyPem, verifyEntitlement } from '@/lib/server/care';
import { absolutizeFeed, FEED_FILES, RELEASE_REPO } from '@/lib/updateFeed';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Release = { tag_name: string; assets: { name: string; browser_download_url: string }[] };

/**
 * The Care Plan's app-update feed: /api/care/updates/<entitlement>/latest.yml. The entitlement rides in the path
 * because electron-updater would send a custom header to GitHub's download servers too. Without a valid entitlement
 * the desktop app is told automatic updates are part of the plan.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ token: string; file: string }> }) {
  if (!billingConfigured()) return notConfigured();
  const { token, file } = await ctx.params;
  if (!verifyEntitlement(token, privateKeyPem())) {
    return Response.json({ ok: false, error: 'Automatic updates are part of the ScrollWrite Care Plan.' }, { status: 401 });
  }
  const res = await fetch(`https://api.github.com/repos/${RELEASE_REPO}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'scrollwrite-care' },
    cache: 'no-store',
  });
  if (!res.ok) return Response.json({ ok: false, error: `No release found (${res.status}).` }, { status: 404 });
  const release = (await res.json()) as Release;
  const asset = release.assets.find((a) => a.name === file);
  if (!asset) return Response.json({ ok: false, error: `${file} is not in the latest release.` }, { status: 404 });
  if (!FEED_FILES.has(file)) return Response.redirect(asset.browser_download_url, 302);

  const yml = await fetch(asset.browser_download_url, { cache: 'no-store' }).then((r) => r.text());
  return new Response(absolutizeFeed(yml, release.tag_name), {
    headers: { 'Content-Type': 'text/yaml; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
