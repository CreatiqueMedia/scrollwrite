import { billingConfigured, licenseKeyFor, notConfigured, stripe } from '@/lib/server/care';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Session = { status: string; mode: string; subscription: string | null; customer_details?: { email?: string } };

/** After Checkout: turns the finished session into the customer's licence key. */
export async function GET(req: Request) {
  if (!billingConfigured()) return notConfigured();
  const id = new URL(req.url).searchParams.get('session_id') || '';
  if (!/^cs_[A-Za-z0-9_]+$/.test(id)) return Response.json({ ok: false, error: 'Missing checkout session.' }, { status: 400 });
  try {
    const session = await stripe<Session>('GET', `checkout/sessions/${id}`);
    if (session.mode !== 'subscription' || session.status !== 'complete' || !session.subscription) {
      return Response.json({ ok: false, error: 'This checkout is not finished.' }, { status: 409 });
    }
    return Response.json({
      ok: true,
      key: licenseKeyFor(session.subscription, process.env.SCROLLWRITE_LICENSE_SECRET as string),
      email: session.customer_details?.email ?? null,
    });
  } catch (err) {
    return Response.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 502 });
  }
}
