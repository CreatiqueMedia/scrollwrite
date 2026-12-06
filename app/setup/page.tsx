'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { btn, ProgressBar, Status } from '@/components/studio/ui';
import { DESKTOP_DOWNLOAD_URL, desktopBridge } from '@/lib/distribution';
import { useLocalServer } from '@/lib/useLocalServer';

type Level = 'pass' | 'warn' | 'fail';
type Report = {
  ok: true;
  desktop: boolean;
  appVersion: string | null;
  platform: string;
  arch: string;
  exportDir: string;
  checks: { id: string; label: string; level: Level; value: string; detail?: string }[];
  ffmpeg: { path: string | null; source: 'bundled' | 'managed' | 'system' | null; ok: boolean };
  ffprobe: { path: string | null; source: 'bundled' | 'managed' | 'system' | null; ok: boolean };
  installer: 'winget' | 'brew' | null;
  manualHint: string;
  ready: boolean;
};

const BADGE: Record<Level, string> = {
  pass: 'bg-emerald-400/15 text-emerald-300',
  warn: 'bg-amber-400/15 text-amber-300',
  fail: 'bg-rose-500/15 text-rose-300',
};

/** The desktop app's prerequisite check. It opens on first launch and from the app menu (Check System Requirements). */
export default function SetupPage() {
  const [report, setReport] = useState<Report | null>(null);
  const [state, setState] = useState<'checking' | 'done' | 'unreachable'>('checking');
  const [firstRun, setFirstRun] = useState(false);
  const local = useLocalServer(false);
  const router = useRouter();

  const run = useCallback(async () => {
    setState('checking');
    try {
      const res = await fetch('/api/system/check', { cache: 'no-store' });
      const d = (await res.json()) as Report;
      if (!res.ok || !d?.ok) throw new Error('check refused');
      setReport(d);
      setState('done');
    } catch {
      setReport(null);
      setState('unreachable');
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      setFirstRun(new URLSearchParams(window.location.search).has('firstRun'));
      void run();
    });
  }, [run]);

  const install = async () => {
    await local.runInstall();
    await run();
  };

  const finish = async () => {
    await desktopBridge()?.setupComplete();
    router.push('/');
  };

  const toolsMissing = report ? !report.ffmpeg.ok || !report.ffprobe.ok : false;

  return (
    <main className="min-h-screen w-full bg-[#07090d] px-4 py-8 text-slate-100 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-5">
        <section className="sw-metal-panel space-y-5 rounded-2xl p-6 sm:p-8">
          <header>
            <span className="sw-metal-pill inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-cyan-300">
              <span className="h-2 w-2 rounded-full bg-cyan-400" />
              ScrollWrite Studio{report?.appVersion ? ` ${report.appVersion}` : ''}
            </span>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-white">{firstRun ? 'Welcome. Checking this computer first.' : 'System requirements'}</h1>
            <p className="mt-1 text-sm text-slate-300">
              ScrollWrite renders on this computer. This check confirms the operating system, the free space where videos are saved, and the FFmpeg tools that join clips and build long videos.
            </p>
          </header>

          {state === 'checking' && <ProgressBar value={0.5} label="Checking this computer…" />}

          {state === 'unreachable' && (
            <Status tone="warn">
              This check runs in the ScrollWrite desktop app (or with npm run local). In the browser, ScrollWrite runs in Native Mode and needs nothing installed.{' '}
              {DESKTOP_DOWNLOAD_URL && (
                <a className="font-bold underline" href={DESKTOP_DOWNLOAD_URL} target="_blank" rel="noopener noreferrer">
                  Get the desktop app
                </a>
              )}
            </Status>
          )}

          {report && (
            <ul className="divide-y divide-white/5 rounded-xl border border-white/10 bg-slate-950/50">
              {report.checks.map((c) => (
                <li key={c.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">{c.label}</p>
                    <p className="break-all text-xs text-slate-300">{c.value}</p>
                    {c.detail && <p className="break-all text-[11px] text-slate-500">{c.detail}</p>}
                  </div>
                  <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${BADGE[c.level]}`}>
                    {c.level === 'pass' ? 'ready' : c.level === 'warn' ? 'check' : 'needed'}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {report && toolsMissing && (
            <div className="space-y-2 rounded-xl border border-amber-400/30 bg-amber-500/5 p-4 text-xs">
              <p className="text-amber-100">
                The FFmpeg tools are missing or would not run. Native Mode still works; Local Mode needs FFmpeg to join clips and build long videos.
              </p>
              {report.installer ? (
                <button type="button" className={btn.amber} disabled={local.install.running} onClick={() => void install()}>
                  Install FFmpeg with {report.installer === 'winget' ? 'winget' : 'Homebrew'}
                </button>
              ) : (
                <p className="text-slate-300">{report.manualHint}</p>
              )}
              {local.install.running && <ProgressBar value={local.install.percent} label={local.install.stage} />}
              {local.install.error && !local.install.running && <Status tone="warn">{local.install.error}</Status>}
            </div>
          )}

          {report && report.ready && !toolsMissing && (
            <Status tone="ok">
              This computer is ready. Videos are saved to {report.exportDir}.
              {report.ffmpeg.source === 'bundled' ? ' FFmpeg ships inside the app.' : ''}
              {report.ffmpeg.source === 'managed' ? ' FFmpeg is kept up to date by your ScrollWrite Care Plan.' : ''}
            </Status>
          )}

          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn.secondary} onClick={() => void run()} disabled={state === 'checking'}>
              Check again
            </button>
            <button type="button" className={btn.primary} onClick={() => void finish()} disabled={state === 'checking'}>
              {firstRun ? 'Continue to ScrollWrite' : 'Back to ScrollWrite'}
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
