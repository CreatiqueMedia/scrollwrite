import {
  billingConfigured,
  ENTITLEMENT_DAYS,
  notConfigured,
  PAID_STATUSES,
  privateKeyPem,
  signEntitlement,
  stripe,
  subscriptionFromKey,
} from '@/lib/server/care';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The desktop app sends its licence key here on launch and about once a day. A paid subscription gets a signed
 * entitlement good for ENTITLEMENT_DAYS, so the app keeps updating through short outages without asking again.
 */
export async function POST(req: Request) {
  if (!billingConfigured()) return notConfigured();
  const body = (await req.json().catch(() => ({}))) as { key?: unknown };
  const sub = subscriptionFromKey(body.key, process.env.SCROLLWRITE_LICENSE_SECRET as string);
  if (!sub) return Response.json({ ok: false, error: 'That licence key is not valid.' }, { status: 400 });
  try {
    const subscription = await stripe<{ status: string }>('GET', `subscriptions/${sub}`);
    if (!PAID_STATUSES.has(subscription.status)) {
      return Response.json({ ok: false, status: subscription.status, error: 'This Care Plan subscription is not active.' }, { status: 402 });
    }
    const now = Math.floor(Date.now() / 1000);
    const token = signEntitlement(
      { v: 1, plan: 'care', sub, status: subscription.status, iat: now, exp: now + ENTITLEMENT_DAYS * 86400 },
      privateKeyPem()
    );
    return Response.json({ ok: true, token, status: subscription.status });
  } catch (err) {
    return Response.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 502 });
  }
}
