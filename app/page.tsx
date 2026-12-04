'use client';

import { useState } from 'react';
import { IntroSplash } from '@/components/IntroSplash';
import { HorizontalStudioDeck, type StudioMode } from '@/components/HorizontalStudioDeck';

export default function HomePage() {
  const [showIntro, setShowIntro] = useState<boolean>(true);
  const [selectedMode, setSelectedMode] = useState<StudioMode | null>(null);

  return (
    <>
      {showIntro && (
        <IntroSplash durationMs={3000} onComplete={() => setShowIntro(false)} />
      )}

      <main className="min-h-screen w-full bg-[#07090d] px-4 py-6 text-slate-100 sm:px-6 lg:px-8">
        {!showIntro && selectedMode === null && (
          <div className="mx-auto flex min-h-[82vh] max-w-4xl flex-col justify-center space-y-6">
            <div className="sw-metal-panel rounded-2xl p-6 sm:p-8 space-y-6">
              <div>
                <span className="sw-metal-pill inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-cyan-300">
                  <span className="h-2 w-2 rounded-full bg-cyan-400" />
                  ScrollWrite Studio
                </span>
                <h1 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  Select Your Creation Mode
                </h1>
                <p className="mt-1 text-xs text-slate-300 sm:text-sm">
                  Both modes render in this browser and can export long videos. Local Mode adds FFmpeg and the ScrollWrite folder on this computer. You can switch at any time from the header.
                </p>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setSelectedMode('native')}
                  className="group rounded-2xl border border-cyan-400/40 bg-gradient-to-br from-cyan-500/15 via-slate-900/90 to-slate-950 p-6 text-left transition hover:border-cyan-300 hover:shadow-[0_0_32px_rgba(34,211,238,0.2)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-extrabold text-white">
                      Native Mode
                    </span>
                    <span className="rounded-lg bg-cyan-400/15 px-2.5 py-1 text-[11px] font-bold text-cyan-300">
                      Browser Only
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-300">
                    Everything runs in the browser, offline once installed. Long videos stream straight to a file in Chrome or Edge; elsewhere, videos up to about 20–30 minutes are built in memory.
                  </p>
                  <div className="mt-4 text-xs font-bold text-cyan-300 group-hover:translate-x-0.5 transition-transform">
                    Open Native Studio →
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedMode('local')}
                  className="group rounded-2xl border border-amber-400/40 bg-gradient-to-br from-amber-500/15 via-slate-900/90 to-slate-950 p-6 text-left transition hover:border-amber-300 hover:shadow-[0_0_32px_rgba(251,191,36,0.18)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-extrabold text-white">
                      Local Mode
                    </span>
                    <span className="rounded-lg bg-amber-400/15 px-2.5 py-1 text-[11px] font-bold text-amber-300">
                      Browser + FFmpeg
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-300">
                    Adds the local ScrollWrite server: saves to Documents/ScrollWrite, joins intro and outro clips with FFmpeg, and installs FFmpeg for you (winget or Homebrew).
                  </p>
                  <div className="mt-4 text-xs font-bold text-amber-300 group-hover:translate-x-0.5 transition-transform">
                    Open Local FFmpeg Studio →
                  </div>
                </button>
              </div>
            </div>
          </div>
        )}

        {!showIntro && selectedMode !== null && (
          <HorizontalStudioDeck
            selectedMode={selectedMode}
            onChangeMode={(next) => setSelectedMode(next)}
          />
        )}
      </main>
    </>
  );
}
