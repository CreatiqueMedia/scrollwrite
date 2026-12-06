import { billingConfigured, notConfigured, publicUrl, stripe } from '@/lib/server/care';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Starts a Stripe Checkout subscription for the Care Plan and returns its URL. */
export async function POST() {
  if (!billingConfigured()) return notConfigured();
  try {
    const session = await stripe<{ url: string }>('POST', 'checkout/sessions', {
      mode: 'subscription',
      'line_items[0][price]': process.env.STRIPE_PRICE_CARE as string,
      'line_items[0][quantity]': '1',
      allow_promotion_codes: 'true',
      'subscription_data[metadata][product]': 'scrollwrite-care',
      success_url: `${publicUrl()}/plan?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${publicUrl()}/plan?cancelled=1`,
    });
    return Response.json({ ok: true, url: session.url });
  } catch (err) {
    return Response.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 502 });
  }
}
