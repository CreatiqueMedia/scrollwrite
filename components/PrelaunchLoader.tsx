'use client';

import { useEffect, useState } from 'react';

const BRAND_LETTERS = ['S', 'c', 'r', 'o', 'l', 'l', 'W', 'r', 'i', 't', 'e'];

const LOADING_STAGES = [
  'Initializing canvas typography engine…',
  'Verifying local export & audio pipelines…',
  'Preparing ScrollWrite workspace…',
];

interface PrelaunchLoaderProps {
  onReady?: () => void;
  autoCompleteMs?: number;
}

export function PrelaunchLoader({
  onReady,
  autoCompleteMs = 2800,
}: PrelaunchLoaderProps) {
  const [iconSrc, setIconSrc] = useState<string>('/icon.png');
  const [progress, setProgress] = useState<number>(8);
  const [stageIndex, setStageIndex] = useState<number>(0);
  const [dismissing, setDismissing] = useState<boolean>(false);

  const handleIconError = () => {
    if (iconSrc === '/icon.png') {
      setIconSrc('/icon-512.png');
    } else if (iconSrc === '/icon-512.png') {
      setIconSrc('/icon-192.png');
    }
  };

  const finishLaunch = () => {
    if (dismissing) return;
    setDismissing(true);
    setProgress(100);
    window.setTimeout(() => {
      onReady?.();
    }, 320);
  };

  useEffect(() => {
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const ratio = Math.min(1, elapsed / autoCompleteMs);
      const eased = 1 - Math.pow(1 - ratio, 2.2);
      setProgress(Math.min(100, Math.round(8 + eased * 92)));

      if (ratio < 0.4) {
        setStageIndex(0);
      } else if (ratio < 0.78) {
        setStageIndex(1);
      } else {
        setStageIndex(2);
      }

      if (ratio < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        finishLaunch();
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoCompleteMs]);

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-slate-950 px-6 text-white transition-all duration-300 ${
        dismissing ? 'pointer-events-none scale-[1.02] opacity-0' : 'opacity-100'
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(34,211,238,0.16),rgba(139,92,246,0.09)_38%,transparent_72%)]"
      />

      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden opacity-30">
        <div
          className="sw-animate-scroll-line absolute left-[18%] top-0 h-28 w-px bg-gradient-to-b from-transparent via-cyan-400 to-transparent"
          style={{ animation: 'sw-scroll-line 3.4s linear infinite' }}
        />
        <div
          className="sw-animate-scroll-line absolute left-[50%] top-0 h-36 w-px bg-gradient-to-b from-transparent via-violet-400 to-transparent"
          style={{ animation: 'sw-scroll-line 4.1s linear 0.9s infinite' }}
        />
        <div
          className="sw-animate-scroll-line absolute left-[82%] top-0 h-24 w-px bg-gradient-to-b from-transparent via-cyan-300 to-transparent"
          style={{ animation: 'sw-scroll-line 3.7s linear 1.6s infinite' }}
        />
      </div>

      <div className="relative z-10 flex w-full max-w-md flex-col items-center text-center">
        <div className="relative mb-7 flex h-28 w-28 items-center justify-center">
          <div
            aria-hidden="true"
            className="sw-animate-ring absolute inset-0 rounded-3xl border border-cyan-400/35 bg-gradient-to-tr from-cyan-500/15 via-transparent to-violet-500/20 shadow-[0_0_45px_rgba(34,211,238,0.22)]"
            style={{ animation: 'sw-ring-spin 9s linear infinite' }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-1.5 rounded-[20px] border border-white/10 bg-slate-900/90 backdrop-blur-md"
          />
          <img
            src={iconSrc}
            alt="ScrollWrite official logo"
            onError={handleIconError}
            className="sw-animate-float relative z-10 h-20 w-20 rounded-2xl object-contain shadow-lg"
            style={{ animation: 'sw-logo-float 3s ease-in-out infinite' }}
          />
        </div>

        <div className="relative mb-2 inline-flex overflow-hidden px-2 py-1">
          <h1
            aria-label="ScrollWrite"
            className="flex items-center justify-center text-4xl font-extrabold tracking-tight sm:text-5xl"
          >
            {BRAND_LETTERS.map((char, idx) => {
              const isAccent = idx >= 6;
              return (
                <span
                  key={`${char}-${idx}`}
                  className={`sw-animate-letter inline-block ${
                    isAccent
                      ? 'bg-gradient-to-r from-cyan-300 via-sky-400 to-violet-400 bg-clip-text text-transparent'
                      : 'text-white'
                  }`}
                  style={{
                    animation: `sw-letter-reveal 0.65s cubic-bezier(0.22, 1, 0.36, 1) ${idx * 55}ms both`,
                  }}
                >
                  {char}
                </span>
              );
            })}
          </h1>

          <span
            aria-hidden="true"
            className="sw-animate-sweep pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent skew-x-[-20deg]"
            style={{ animation: 'sw-shimmer-sweep 2.6s ease-in-out 0.4s infinite' }}
          />
        </div>

        <p className="mb-7 text-xs font-medium uppercase tracking-[0.22em] text-cyan-300/80">
          Precision Scroll Video Studio
        </p>

        <div className="w-full space-y-2.5">
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/10 p-0.5 ring-1 ring-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-sky-400 to-violet-500 transition-[width] duration-150 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-xs text-slate-300/85">
            <span>{LOADING_STAGES[stageIndex]}</span>
            <span className="font-mono text-cyan-300">{progress}%</span>
          </div>
        </div>

        <button
          type="button"
          onClick={finishLaunch}
          className="mt-7 inline-flex items-center gap-2 rounded-xl border border-cyan-400/35 bg-cyan-400/10 px-4 py-2 text-xs font-semibold text-cyan-200 transition hover:border-cyan-300/60 hover:bg-cyan-400/20 focus:outline-none focus:ring-2 focus:ring-cyan-400/60"
        >
          <span>Enter ScrollWrite</span>
          <span aria-hidden="true">→</span>
        </button>
      </div>
    </div>
  );
}
