'use client';

import { useCallback, useEffect, useState } from 'react';
import { LOCAL_API_HEADERS } from '@/lib/scrollWriteExportClient';

export type FfmpegStatus = {
  serverUp: boolean;
  installed: boolean;
  version: string | null;
  binaryPath: string | null;
  platform: string | null;
  installer: 'winget' | 'brew' | null;
  manualHint: string;
};

const OFFLINE: FfmpegStatus = {
  serverUp: false,
  installed: false,
  version: null,
  binaryPath: null,
  platform: null,
  installer: null,
  manualHint: 'Open the ScrollWrite desktop app (or run "npm run local") to use Local Mode.',
};

/** Local Mode: is the local Next.js server running, and is FFmpeg installed? Installs it on request. */
export function useLocalServer(enabled: boolean) {
  const [status, setStatus] = useState<FfmpegStatus>(OFFLINE);
  const [checking, setChecking] = useState(false);
  const [install, setInstall] = useState<{ running: boolean; percent: number; stage: string; error?: string }>({ running: false, percent: 0, stage: '' });

  const refresh = useCallback(async () => {
    setChecking(true);
    try {
      const res = await fetch('/api/ffmpeg/status', { cache: 'no-store' });
      const d = await res.json();
      if (!res.ok || !d?.ok) throw new Error(d?.error || 'status failed');
      setStatus({
        serverUp: true,
        installed: Boolean(d.installed),
        version: d.version ?? null,
        binaryPath: d.binaryPath ?? null,
        platform: d.platform ?? null,
        installer: d.installer ?? null,
        manualHint: d.manualHint ?? OFFLINE.manualHint,
      });
    } catch {
      setStatus(OFFLINE);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    if (enabled) queueMicrotask(() => void refresh());
  }, [enabled, refresh]);

  const runInstall = useCallback(async () => {
    setInstall({ running: true, percent: 2, stage: 'Starting...' });
    try {
      const res = await fetch('/api/ffmpeg/install', { method: 'POST', headers: { ...LOCAL_API_HEADERS } });
      if (!res.ok || !res.body) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d?.error || `Install request failed (HTTP ${res.status})`);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const events = buf.split('\n\n');
        buf = events.pop() ?? '';
        for (const ev of events) {
          const line = ev.split('\n').find((l) => l.startsWith('data: '));
          if (!line) continue;
          const p = JSON.parse(line.slice(6)) as { percent?: number; stage?: string; error?: string };
          setInstall((s) => ({ ...s, percent: (p.percent ?? s.percent) / 100, stage: p.stage ?? s.stage, error: p.error }));
        }
      }
      await refresh();
      setInstall((s) => ({ ...s, running: false }));
    } catch (err) {
      setInstall({ running: false, percent: 0, stage: '', error: err instanceof Error ? err.message : String(err) });
    }
  }, [refresh]);

  return { status, checking, refresh, install, runInstall };
}
