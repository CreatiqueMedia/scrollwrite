'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'next/navigation';
import { btn, inputCls, Status } from '@/components/studio/ui';
import { CARE_PRICE, desktopBridge, type CareStatus, type DesktopBridge } from '@/lib/distribution';

type Care = NonNullable<DesktopBridge['care']>;

async function postJson(url: string, body?: unknown): Promise<{ ok: boolean; url?: string; key?: string; error?: string }> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return await res.json();
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

const noSubscribe = () => () => {};

/** Subscribe, collect the licence key after checkout, and manage billing (website); or activate the plan (desktop app). */
export function CarePlanPanel() {
  // undefined while hydrating (the server cannot know), then the desktop bridge or null in a browser.
  const care = useSyncExternalStore<Care | null | undefined>(noSubscribe, () => desktopBridge()?.care ?? null, () => undefined);
  if (care === undefined) return null;
  return care ? <DesktopCare care={care} /> : <WebCare />;
}

function WebCare() {
  const params = useSearchParams();
  const sessionId = params.get('session_id');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [manageKey, setManageKey] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!sessionId) return;
    void fetch(`/api/care/license?session_id=${encodeURIComponent(sessionId)}`)
      .then((r) => r.json())
      .then((d: { ok: boolean; key?: string; error?: string }) => (d.ok && d.key ? setKey(d.key) : setError(d.error || 'Could not find your licence key.')))
      .catch(() => setError('Could not reach the server. Reload this page to try again.'));
  }, [sessionId]);

  const go = async (url: string, body?: unknown) => {
    setBusy(true);
    setError(null);
    const d = await postJson(url, body);
    if (d.ok && d.url) window.location.assign(d.url);
    else {
      setError(d.error || 'Something went wrong.');
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {params.get('cancelled') && <Status tone="info">Checkout was cancelled. Nothing was charged.</Status>}
      {key ? (
        <div className="space-y-2 rounded-xl border border-emerald-400/30 bg-emerald-400/5 p-4">
          <p className="text-sm font-bold text-emerald-300">Thank you. Your ScrollWrite Care Plan is active.</p>
          <p className="text-sm text-slate-300">
            Copy this licence key, then in the desktop app choose <b>ScrollWrite Care Plan…</b> and paste it. Keep it somewhere safe.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="break-all rounded bg-black/40 px-3 py-2 text-sm text-cyan-200" data-testid="care-key">
              {key}
            </code>
            <button
              type="button"
              className={btn.secondary}
              onClick={() => void navigator.clipboard.writeText(key).then(() => setCopied(true))}
            >
              {copied ? 'Copied' : 'Copy key'}
            </button>
          </div>
        </div>
      ) : (
        !sessionId && (
          <button type="button" className={btn.primary} disabled={busy} onClick={() => void go('/api/care/checkout')}>
            Subscribe for {CARE_PRICE}
          </button>
        )
      )}
      {sessionId && !key && !error && <Status tone="info">Finding your licence key…</Status>}
      {error && <Status tone="warn">{error}</Status>}

      <div className="space-y-2 border-t border-white/10 pt-4">
        <p className="text-sm font-bold text-white">Already subscribed?</p>
        <p className="text-sm text-slate-300">Paste your licence key to change your card, see invoices or cancel.</p>
        <div className="flex flex-wrap gap-2">
          <input className={`${inputCls} min-w-[16rem] flex-1`} placeholder="SWC-…" value={manageKey} onChange={(e) => setManageKey(e.target.value)} />
          <button type="button" className={btn.secondary} disabled={busy || !manageKey.trim()} onClick={() => void go('/api/care/portal', { key: manageKey.trim() })}>
            Manage billing
          </button>
        </div>
      </div>
    </div>
  );
}

function DesktopCare({ care }: { care: Care }) {
  const [status, setStatus] = useState<CareStatus | null>(null);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void care.status().then((s) => alive && setStatus(s));
    return () => {
      alive = false;
    };
  }, [care]);

  const run = async (fn: () => Promise<CareStatus | { ok: boolean; error?: string } | void>) => {
    setBusy(true);
    setNote(null);
    const result = await fn();
    if (result && 'active' in result) setStatus(result);
    else if (result && 'ok' in result && !result.ok) setNote(result.error || 'Something went wrong.');
    setBusy(false);
  };

  if (!status) return <Status tone="info">Checking your plan…</Status>;
  const until = status.until ? new Date(status.until).toLocaleDateString() : null;

  return (
    <div className="space-y-4">
      {status.active ? (
        <Status tone="ok">
          Your ScrollWrite Care Plan is active ({status.key}). The app and FFmpeg update automatically
          {status.ffmpeg ? `; FFmpeg ${status.ffmpeg.version} is installed` : ''}. Checked again before {until}.
        </Status>
      ) : (
        <Status tone={status.key ? 'warn' : 'info'}>
          {status.key ? `The plan for ${status.key} is not active right now. ` : ''}Automatic app and FFmpeg updates are off. This
          version keeps working as it is.
        </Status>
      )}
      {status.lastError && <Status tone="warn">{status.lastError}</Status>}
      {note && <Status tone="warn">{note}</Status>}

      {!status.active && (
        <div className="space-y-2">
          <p className="text-sm font-bold text-white">Have a licence key?</p>
          <div className="flex flex-wrap gap-2">
            <input className={`${inputCls} min-w-[16rem] flex-1`} placeholder="SWC-…" value={key} onChange={(e) => setKey(e.target.value)} />
            <button type="button" className={btn.primary} disabled={busy || !key.trim()} onClick={() => void run(() => care.activate(key))}>
              {busy ? 'Checking…' : 'Activate'}
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {!status.active && (
          <button type="button" className={btn.secondary} onClick={() => void care.subscribe()}>
            Subscribe for {CARE_PRICE}
          </button>
        )}
        {status.key && (
          <button type="button" className={btn.secondary} disabled={busy} onClick={() => void run(() => care.manage())}>
            Manage billing
          </button>
        )}
        {status.key && (
          <button type="button" className={btn.ghost} disabled={busy} onClick={() => void run(() => care.deactivate())}>
            Remove key from this computer
          </button>
        )}
      </div>
    </div>
  );
}
