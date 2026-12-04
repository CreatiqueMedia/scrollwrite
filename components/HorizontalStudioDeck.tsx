'use client';

import { useState } from 'react';
import { StudioProvider, useStudio } from '@/components/studio/StudioContext';
import { TextToVideoTab } from '@/components/studio/TextToVideoTab';
import { SocialPrepTab } from '@/components/studio/SocialPrepTab';
import { FfmpegPanel, IntroOutroTab } from '@/components/studio/IntroOutroTab';
import { ExcerptsTab, ExportLogTab, VoiceAudioTab } from '@/components/studio/MoreTabs';
import { Status, formatDuration } from '@/components/studio/ui';
import { aspectSize, type StudioMode } from '@/lib/project';
import { DESKTOP_DOWNLOAD_URL, WEB_ONLY } from '@/lib/distribution';
import { SiteLinks } from '@/components/SiteLinks';

export type { StudioMode } from '@/lib/project';

export type TopStudioTab = 'text-to-video' | 'social-prep' | 'intro-outro' | 'excerpts' | 'voice-audio' | 'export-log';

const TABS: { id: TopStudioTab; label: string }[] = [
  { id: 'text-to-video', label: 'ScrollWrite Text to Video' },
  { id: 'social-prep', label: 'Social Media Prep' },
  { id: 'intro-outro', label: 'Intro / Outro Clips' },
  { id: 'excerpts', label: 'Excerpts' },
  { id: 'voice-audio', label: 'Voice & Audio' },
  { id: 'export-log', label: 'Export Log' },
];

function Studio({ onChangeMode, localAvailable, isDesktop }: { onChangeMode: (m: StudioMode) => void; localAvailable: boolean; isDesktop: boolean }) {
  const { project: p, mode, busy, storageOk, local, log } = useStudio();
  const [tab, setTab] = useState<TopStudioTab>('text-to-video');
  const { width, height } = aspectSize(p.aspect);

  return (
    <div className="mx-auto max-w-[1500px] space-y-5">
      <header className="sw-metal-panel rounded-2xl px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="sw-metal-pill inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-cyan-300">
              <span className="h-2 w-2 rounded-full bg-cyan-400" />
              ScrollWrite Studio
            </span>
            {!(WEB_ONLY && !localAvailable) && (
            <div role="radiogroup" aria-label="Studio mode" className="inline-flex rounded-full border border-slate-700 p-0.5 text-[11px] font-bold">
              {(['native', 'local'] as StudioMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={mode === m}
                  disabled={busy || (m === 'local' && !localAvailable)}
                  title={m === 'local' && !localAvailable ? 'Local Mode runs in the ScrollWrite desktop app' : undefined}
                  onClick={() => onChangeMode(m)}
                  className={`rounded-full px-3 py-1 transition disabled:cursor-not-allowed disabled:opacity-40 ${mode === m ? (m === 'local' ? 'bg-amber-400 text-slate-950' : 'bg-cyan-400 text-slate-950') : 'text-slate-300 hover:text-white'}`}
                >
                  {m === 'native' ? 'Native' : 'Local · FFmpeg'}
                </button>
              ))}
            </div>
            )}
            {!isDesktop && DESKTOP_DOWNLOAD_URL && (
              <a
                href={DESKTOP_DOWNLOAD_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full border border-amber-400/50 px-3 py-1 text-[11px] font-bold text-amber-300 transition hover:bg-amber-400 hover:text-slate-950"
              >
                Get the desktop app
              </a>
            )}
          </div>
          {/* the reference app's telemetry strip */}
          <div className="flex flex-wrap items-center gap-3">
          <div aria-label="Active render settings" className="flex flex-wrap items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[11px] tabular-nums text-slate-200">
            {[`${width}×${height}`, `${p.fps} FPS`, p.baseFontSize ? `${p.baseFontSize}px` : 'auto px', p.presetMode === 'narrator' ? 'narrated' : formatDuration(p.durationSec), p.exportFormat.toUpperCase()].map((t, i) => (
              <span key={t} className="whitespace-nowrap">
                {i > 0 && <span className="mr-1.5 text-white/30">·</span>}
                {t}
              </span>
            ))}
          </div>
          <SiteLinks />
          </div>
        </div>
        <nav className="-mx-1 mt-3 flex gap-1 overflow-x-auto pb-1" aria-label="Studio tabs">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              aria-current={tab === t.id ? 'page' : undefined}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition ${tab === t.id ? 'bg-white/10 text-white ring-1 ring-cyan-400/60' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}
            >
              {t.label}
              {t.id === 'export-log' && log.length > 0 && <span className="ml-1.5 rounded bg-cyan-400/20 px-1.5 text-[10px] text-cyan-200">{log.length}</span>}
            </button>
          ))}
        </nav>
      </header>

      {!storageOk && <Status tone="warn">This browser is blocking storage, so the project will not be kept after a reload. Export or copy your text before closing.</Status>}
      {mode === 'local' && !local.status.serverUp && !local.checking && (
        <Status tone="warn">Local Mode needs the ScrollWrite server on this computer: open the ScrollWrite desktop app (or run npm run local). Native features still work.</Status>
      )}
      {mode === 'local' && tab === 'text-to-video' && local.status.serverUp && !local.status.installed && <FfmpegPanel />}

      {/* tabs stay mounted so an export keeps running when you look at another tab */}
      <div hidden={tab !== 'text-to-video'}><TextToVideoTab onOpenTab={setTab} /></div>
      <div hidden={tab !== 'social-prep'}><SocialPrepTab /></div>
      <div hidden={tab !== 'intro-outro'}><IntroOutroTab /></div>
      <div hidden={tab !== 'excerpts'}><ExcerptsTab /></div>
      <div hidden={tab !== 'voice-audio'}><VoiceAudioTab /></div>
      <div hidden={tab !== 'export-log'}><ExportLogTab /></div>
    </div>
  );
}

export function HorizontalStudioDeck({
  selectedMode,
  onChangeMode,
  localAvailable = true,
  isDesktop = false,
}: {
  selectedMode: StudioMode;
  onChangeMode: (m: StudioMode) => void;
  localAvailable?: boolean;
  isDesktop?: boolean;
}) {
  return (
    <StudioProvider mode={selectedMode}>
      <Studio onChangeMode={onChangeMode} localAvailable={localAvailable} isDesktop={isDesktop} />
    </StudioProvider>
  );
}
