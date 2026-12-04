'use client';

import { useEffect, useState } from 'react';
import { desktopBridge } from '@/lib/distribution';

export type LocalAvailability = 'checking' | 'available' | 'unavailable';

/**
 * Is a ScrollWrite server on this computer answering? True for the desktop app and `npm run local`.
 * Hosted on a public domain the local API refuses the request (403) or does not exist, so Local Mode is hidden.
 */
export function useLocalAvailability(): { availability: LocalAvailability; isDesktop: boolean } {
  const [availability, setAvailability] = useState<LocalAvailability>('checking');
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    let alive = true;
    queueMicrotask(() => alive && setIsDesktop(desktopBridge() !== null));
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    fetch('/api/ffmpeg/status', { cache: 'no-store', signal: ctrl.signal })
      .then(async (res) => {
        const d = res.ok && (res.headers.get('content-type') || '').includes('application/json') ? await res.json() : null;
        if (alive) setAvailability(d?.ok ? 'available' : 'unavailable');
      })
      .catch(() => alive && setAvailability('unavailable'))
      .finally(() => clearTimeout(timer));
    return () => {
      alive = false;
      clearTimeout(timer);
      ctrl.abort();
    };
  }, []);

  return { availability, isDesktop };
}
