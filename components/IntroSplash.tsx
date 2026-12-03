'use client';

import { useEffect, useState } from 'react';

interface IntroSplashProps {
  durationMs?: number;
  onComplete: () => void;
}

const WORDMARK_CHARS = 'ScrollWrite'.split('');

export function IntroSplash({
  durationMs = 3000,
  onComplete,
}: IntroSplashProps) {
  const [iconSrc, setIconSrc] = useState<string>('/icon.png');
  const [progress, setProgress] = useState<number>(0);
  const [fadingOut, setFadingOut] = useState<boolean>(false);

  const handleIconError = () => {
    if (iconSrc === '/icon.png') {
      setIconSrc('/icon-512.png');
    } else if (iconSrc === '/icon-512.png') {
      setIconSrc('/icon-192.png');
    }
  };

  useEffect(() => {
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const pct = Math.min(100, Math.round((elapsed / durationMs) * 100));
      setProgress(pct);

      if (elapsed >= Math.max(200, durationMs - 300)) {
        setFadingOut(true);
      }

      if (elapsed < durationMs) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setProgress(100);
        onComplete();
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [durationMs, onComplete]);

  const handleSkip = () => {
    setFadingOut(true);
    window.setTimeout(() => {
      onComplete();
    }, 120);
  };

  return (
    <div
      role="dialog"
      aria-label="ScrollWrite Studio Loading"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#06080c] px-6 text-white transition-opacity duration-300 ${
        fadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Subtle Metallic Ambient Glow & Vertical Scroll Lines */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(34,211,238,0.14)_0%,rgba(15,23,42,0.35)_45%,rgba(6,8,12,0.98)_80%)]" />
      <div className="pointer-events-none absolute inset-x-12 top-0 h-28 w-px bg-gradient-to-b from-transparent via-cyan-400/40 to-transparent sw-animate-scroll-line" />
      <div className="pointer-events-none absolute inset-x-28 top-0 h-36 w-px bg-gradient-to-b from-transparent via-slate-300/25 to-transparent sw-animate-scroll-line" />

      <div className="relative z-10 flex w-full max-w-md flex-col items-center text-center">
        {/* Animated Logo with Rotating Metallic Ring */}
        <div className="relative mb-6 flex h-32 w-32 items-center justify-center">
          <div
            className="absolute inset-0 rounded-full border border-cyan-400/35 border-t-cyan-300 sw-animate-ring"
            style={{ animation: 'sw-ring-spin 4.5s linear infinite' }}
          />
          <div
            className="relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl border border-slate-300/25 bg-slate-900/90 shadow-[0_0_35px_rgba(34,211,238,0.22)]"
            style={{ animation: 'sw-logo-float 3.2s ease-in-out infinite' }}
          >
            <img
              src={iconSrc}
              alt="ScrollWrite logo"
              onError={handleIconError}
              className="h-20 w-20 object-contain"
            />
            <div
              className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-transparent via-white/25 to-transparent"
              style={{ animation: 'sw-shimmer-sweep 2.4s ease-in-out infinite' }}
            />
          </div>
        </div>

        {/* Staggered ScrollWrite Typography */}
        <div aria-label="ScrollWrite" className="flex flex-wrap justify-center text-4xl font-black tracking-tight sm:text-5xl">
          {WORDMARK_CHARS.map((char, idx) => (
            <span
              key={`${char}-${idx}`}
              className="inline-block bg-gradient-to-b from-white via-slate-100 to-cyan-200 bg-clip-text text-transparent"
              style={{
                animation: `sw-letter-reveal 0.55s cubic-bezier(0.22, 1, 0.36, 1) ${idx * 45}ms both`,
              }}
            >
              {char}
            </span>
          ))}
        </div>

        <p className="mt-2 text-xs font-semibold uppercase tracking-[0.28em] text-cyan-300/85">
          Studio Workspace
        </p>

        {/* Progress Bar */}
        <div className="mt-7 w-full space-y-2">
          <div className="h-2 w-full overflow-hidden rounded-full border border-slate-700/80 bg-slate-900/90 p-0.5 shadow-inner">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-sky-300 to-emerald-300 transition-[width] duration-100"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
            <span>Initializing ScrollWrite Studio</span>
            <span className="text-cyan-300">{progress}%</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSkip}
          className="mt-6 rounded-xl border border-slate-700/80 bg-slate-900/80 px-4 py-1.5 text-xs font-medium text-slate-300 transition hover:border-cyan-400/50 hover:text-white"
        >
          Skip
        </button>
      </div>
    </div>
  );
}
