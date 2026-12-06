// ScrollWrite Care Plan: the paid subscription that keeps the desktop app and its FFmpeg updated automatically.
// The hosted site (Netlify) sells it through Stripe Checkout and issues licence keys; the desktop app trades a key for
// a short-lived signed entitlement, which unlocks the update feeds. Nothing here runs in the desktop app's own server.
//
// Hosted environment (all required for billing to switch on):
//   STRIPE_SECRET_KEY                    Stripe secret key (sk_live_... or sk_test_...)
//   STRIPE_PRICE_CARE                    the recurring Price ID for the plan (e.g. $3.99/month)
//   SCROLLWRITE_LICENSE_SECRET           random secret that signs licence keys (32+ bytes)
//   SCROLLWRITE_ENTITLEMENT_PRIVATE_KEY  Ed25519 private key, PEM (its public key is built into the desktop app)
// Optional: SCROLLWRITE_PUBLIC_URL (default https://scrollwrite.theawakenedhybrid.com)
import crypto from 'node:crypto';

export const ENTITLEMENT_DAYS = 8;
const KEY_PREFIX = 'SWC';

export function publicUrl(): string {
  return (process.env.SCROLLWRITE_PUBLIC_URL || 'https://scrollwrite.theawakenedhybrid.com').replace(/\/$/, '');
}

export function billingConfigured(): boolean {
  return Boolean(
    process.env.STRIPE_SECRET_KEY &&
      process.env.STRIPE_PRICE_CARE &&
      process.env.SCROLLWRITE_LICENSE_SECRET &&
      process.env.SCROLLWRITE_ENTITLEMENT_PRIVATE_KEY
  );
}

// ---------------- licence keys ----------------
// A key is SWC-<Stripe subscription id>-<HMAC tag>. No database is needed: the tag proves we issued it, and Stripe
// says whether the subscription is still paid.

function tagFor(subscriptionId: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(`scrollwrite-care:${subscriptionId}`).digest('base64url').slice(0, 22);
}

export function licenseKeyFor(subscriptionId: string, secret: string): string {
  return `${KEY_PREFIX}-${subscriptionId}-${tagFor(subscriptionId, secret)}`;
}

/** The subscription id inside a genuine key, or null. */
export function subscriptionFromKey(key: unknown, secret: string): string | null {
  if (typeof key !== 'string') return null;
  const m = /^SWC-(sub_[A-Za-z0-9]+)-([A-Za-z0-9_-]{22})$/.exec(key.trim());
  if (!m) return null;
  const expected = Buffer.from(tagFor(m[1], secret));
  const given = Buffer.from(m[2]);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given) ? m[1] : null;
}

// ---------------- signed entitlements ----------------
// token = base64url(JSON payload) + "." + base64url(Ed25519 signature of the first part)

export type Entitlement = { v: 1; plan: 'care'; sub: string; status: string; iat: number; exp: number };

export function signEntitlement(payload: Entitlement, privateKeyPem: string): string {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.sign(null, Buffer.from(body), crypto.createPrivateKey(privateKeyPem)).toString('base64url');
  return `${body}.${sig}`;
}

/** The payload of a valid, unexpired token, or null. Accepts a private key (its public half is used) or a public key. */
export function verifyEntitlement(token: unknown, keyPem: string, nowSec = Math.floor(Date.now() / 1000)): Entitlement | null {
  if (typeof token !== 'string') return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  try {
    const key = crypto.createPublicKey(keyPem);
    if (!crypto.verify(null, Buffer.from(body), key, Buffer.from(sig, 'base64url'))) return null;
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Entitlement;
    return payload.v === 1 && payload.plan === 'care' && payload.exp > nowSec ? payload : null;
  } catch {
    return null;
  }
}

export function bearerEntitlement(req: Request): Entitlement | null {
  const auth = req.headers.get('authorization') || '';
  const m = /^Bearer\s+(.+)$/i.exec(auth);
  const pem = privateKeyPem();
  return m && pem ? verifyEntitlement(m[1], pem) : null;
}

/** Netlify stores multi-line values with literal \n, so both forms are accepted. */
export function privateKeyPem(): string {
  return (process.env.SCROLLWRITE_ENTITLEMENT_PRIVATE_KEY || '').replace(/\\n/g, '\n');
}

export function notConfigured(): Response {
  return Response.json({ ok: false, error: 'The ScrollWrite Care Plan is not open yet.' }, { status: 503 });
}

// ---------------- Stripe (REST, no SDK) ----------------

export const PAID_STATUSES = new Set(['active', 'trialing']);

function form(params: Record<string, string>): string {
  return new URLSearchParams(params).toString();
}

export async function stripe<T = Record<string, unknown>>(
  method: 'GET' | 'POST',
  path: string,
  params: Record<string, string> = {}
): Promise<T> {
  const query = method === 'GET' && Object.keys(params).length ? `?${form(params)}` : '';
  const res = await fetch(`https://api.stripe.com/v1/${path}${query}`, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
      ...(method === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
    },
    body: method === 'POST' ? form(params) : undefined,
    cache: 'no-store',
  });
  const data = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(data.error?.message || `Stripe ${path} failed (${res.status})`);
  return data;
}
