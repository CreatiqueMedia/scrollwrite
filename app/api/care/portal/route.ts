import { billingConfigured, notConfigured, publicUrl, stripe, subscriptionFromKey } from '@/lib/server/care';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Opens Stripe's customer portal (change card, see invoices, cancel) for the subscription behind a licence key. */
export async function POST(req: Request) {
  if (!billingConfigured()) return notConfigured();
  const body = (await req.json().catch(() => ({}))) as { key?: unknown };
  const sub = subscriptionFromKey(body.key, process.env.SCROLLWRITE_LICENSE_SECRET as string);
  if (!sub) return Response.json({ ok: false, error: 'That licence key is not valid.' }, { status: 400 });
  try {
    const subscription = await stripe<{ customer: string }>('GET', `subscriptions/${sub}`);
    const portal = await stripe<{ url: string }>('POST', 'billing_portal/sessions', {
      customer: subscription.customer,
      return_url: `${publicUrl()}/plan`,
    });
    return Response.json({ ok: true, url: portal.url });
  } catch (err) {
    return Response.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 502 });
  }
}
