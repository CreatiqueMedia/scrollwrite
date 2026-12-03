'use client';

import { useEffect, useRef, useState } from 'react';

export type StudioMode = 'native' | 'local';
export type PresetKind = 'narrator' | 'scroll-only';
export type TopStudioTab =
  | 'text-to-video'
  | 'social-prep'
  | 'intro-outro'
  | 'excerpts'
  | 'voice-audio'
  | 'export-log';

interface HorizontalStudioDeckProps {
  selectedMode: StudioMode;
  onChangeMode: (nextMode: StudioMode) => void;
}

interface ExportEntry {
  id: string;
  mode: StudioMode;
  preset: PresetKind;
  durationSec: number;
  timestamp: string;
  detail: string;
}

const NATIVE_MAX_SECONDS = 300;

export function HorizontalStudioDeck({
  selectedMode,
  onChangeMode,
}: HorizontalStudioDeckProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [activeTopTab, setActiveTopTab] = useState<TopStudioTab>('text-to-video');
  const [stepIndex, setStepIndex] = useState<number>(0);

  const [draftText, setDraftText] = useState<string>('');
  const [sourceLabel, setSourceLabel] = useState<string>('Pasted / Manual Script');
  const [isTextSaved, setIsTextSaved] = useState<boolean>(false);
  const [fileStatus, setFileStatus] = useState<string>('');

  const [preset, setPreset] = useState<PresetKind>('narrator');
  const [scrollSpeed, setScrollSpeed] = useState<number>(75);
  const [fontSize, setFontSize] = useState<number>(34);
  const [durationSec, setDurationSec] = useState<number>(
    selectedMode === 'local' ? 420 : 90
  );
  const [isSettingsSaved, setIsSettingsSaved] = useState<boolean>(false);

  const [exportMessage, setExportMessage] = useState<string>('');
  const [exportLog, setExportLog] = useState<ExportEntry[]>([]);

  const [aspectRatio, setAspectRatio] = useState<string>('9:16 Reels / Shorts');
  const [hookText, setHookText] = useState<string>('');
  const [captionText, setCaptionText] = useState<string>('');

  const [introClip, setIntroClip] = useState<string>('intro-bumper.mp4');
  const [outroClip, setOutroClip] = useState<string>('outro-card.mp4');
  const [clipStatus, setClipStatus] = useState<string>('');

  const [voiceRate, setVoiceRate] = useState<number>(1.0);
  const [backgroundDucking, setBackgroundDucking] = useState<boolean>(true);

  useEffect(() => {
    if (selectedMode === 'native' && durationSec > NATIVE_MAX_SECONDS) {
      setDurationSec(180);
      setIsSettingsSaved(false);
    }
  }, [selectedMode, durationSec]);

  const isOverNativeLimit =
    selectedMode === 'native' && durationSec > NATIVE_MAX_SECONDS;

  const scrollToStep = (targetStep: number) => {
    setActiveTopTab('text-to-video');
    const clamped = Math.max(0, Math.min(3, targetStep));
    setStepIndex(clamped);
    requestAnimationFrame(() => {
      const container = trackRef.current;
      if (container) {
        container.scrollTo({
          left: clamped * container.clientWidth,
          behavior: 'smooth',
        });
      }
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSourceLabel(file.name);
    setIsTextSaved(false);

    if (file.name.toLowerCase().endsWith('.pdf')) {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const raw = new TextDecoder('latin1').decode(bytes);
      const chunks = Array.from(raw.matchAll(/\(([^()\\]{2,120})\)/g))
        .map((m) => m[1].replace(/[^\x20-\x7E\n]/g, ' ').trim())
        .filter((s) => s.length > 2);

      if (chunks.length > 0) {
        setDraftText(chunks.join('\n'));
        setFileStatus(
          `Extracted preview text from ${file.name}. Click Save Text to highlight Move to Step 2.`
        );
      } else {
        setFileStatus(
          `Loaded ${file.name} (${Math.round(file.size / 1024)} KB). Paste or refine text if needed, then click Save Text.`
        );
      }
      return;
    }

    const content = await file.text();
    setDraftText(content);
    setFileStatus(`Loaded ${file.name}. Click Save Text to highlight Move to Step 2.`);
  };

  const handleSaveText = () => {
    if (!draftText.trim()) {
      setFileStatus('Please paste text or load a .md, .txt, or .pdf file first.');
      return;
    }
    setIsTextSaved(true);
    setFileStatus(
      `Saved "${sourceLabel}" (${draftText.trim().split(/\s+/).length} words). Move to Step 2 is highlighted.`
    );
  };

  const applyPreset = (nextPreset: PresetKind) => {
    setPreset(nextPreset);
    setIsSettingsSaved(false);
    if (nextPreset === 'narrator') {
      setScrollSpeed(68);
      setFontSize(34);
    } else {
      setScrollSpeed(105);
      setFontSize(38);
    }
  };

  const handleSaveSettings = () => {
    setIsSettingsSaved(true);
    setExportMessage('Step 2 settings saved. Move to Step 3 is highlighted.');
  };

  const handleExportVideo = () => {
    if (isOverNativeLimit) {
      setExportMessage(
        'Duration exceeds 5 minutes (300s). Switch to Local Mode for longer than 5 minute videos.'
      );
      return;
    }
    const summary =
      selectedMode === 'local'
        ? `Local FFmpeg export (${durationSec}s, ${preset === 'narrator' ? 'Narrator' : 'Scroll Only'})`
        : `Native PWA export (${durationSec}s, ${preset === 'narrator' ? 'Narrator' : 'Scroll Only'})`;

    setExportMessage(
      `${summary} ready. Use the top tabs for Social Media Prep, Intro / Outro Clips, or Export Log.`
    );
    setExportLog((prev) => [
      {
        id: `${Date.now()}`,
        mode: selectedMode,
        preset,
        durationSec,
        timestamp: new Date().toLocaleTimeString(),
        detail: summary,
      },
      ...prev,
    ]);
  };

  const handleAssembleIntroOutro = async () => {
    if (selectedMode !== 'local') {
      setClipStatus('Switch to Local Mode to run local FFmpeg intro/outro assembly.');
      return;
    }
    setClipStatus('Checking local FFmpeg server…');
    try {
      const res = await fetch('/api/ffmpeg/status');
      const data = await res.json();
      if (data?.installed) {
        setClipStatus(
          `FFmpeg ready (${data.version || 'installed'}). Pipeline queued: "${introClip}" + scroll video + "${outroClip}".`
        );
      } else {
        setClipStatus('Local FFmpeg not detected. Install FFmpeg or run /api/ffmpeg/install.');
      }
    } catch {
      setClipStatus('Could not reach /api/ffmpeg/status on local Next.js server.');
    }
  };

  const topTabs: ReadonlyArray<{ id: TopStudioTab; label: string }> = [
    { id: 'text-to-video', label: 'ScrollWrite Text to Video' },
    { id: 'social-prep', label: 'Social Media Prep' },
    { id: 'intro-outro', label: 'Intro / Outro Clips' },
    { id: 'excerpts', label: 'Excerpts' },
    { id: 'voice-audio', label: 'Voice & Audio' },
    { id: 'export-log', label: 'Export Log' },
  ];

  const excerpts = draftText
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .slice(0, 6);

  return (
    <section className="w-full space-y-5">
      <header className="sw-metal-panel rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="sw-metal-pill inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-cyan-300">
              <span className="h-2 w-2 rounded-full bg-cyan-400" />
              ScrollWrite Studio
            </span>

            <div className="inline-flex rounded-xl border border-slate-700/80 bg-slate-950/80 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => onChangeMode('native')}
                className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                  selectedMode === 'native'
                    ? 'bg-cyan-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Native Mode (5m max)
              </button>
              <button
                type="button"
                onClick={() => onChangeMode('local')}
                className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                  selectedMode === 'local'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Local Mode (&gt; 5m · FFmpeg)
              </button>
            </div>
          </div>

          {activeTopTab === 'text-to-video' && (
            <div className="flex flex-wrap items-center gap-1.5">
              {['Step 1', 'Load Text', 'Step 2', 'Step 3 Export'].map((pill, idx) => (
                <button
                  key={pill}
                  type="button"
                  onClick={() => scrollToStep(idx)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                    stepIndex === idx
                      ? 'bg-cyan-400 text-slate-950'
                      : 'bg-slate-900/80 text-slate-300 border border-slate-700/70 hover:border-slate-500'
                  }`}
                >
                  {pill}
                </button>
              ))}
            </div>
          )}
        </div>

        <nav aria-label="ScrollWrite Studio Sections" className="flex flex-wrap gap-2 border-t border-slate-800/80 pt-3">
          {topTabs.map((tab) => {
            const isActive = activeTopTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTopTab(tab.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-gradient-to-r from-slate-100 via-white to-cyan-200 text-slate-950 shadow-md'
                    : 'bg-slate-900/75 text-slate-300 border border-slate-700/70 hover:border-cyan-400/50 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      {activeTopTab === 'text-to-video' && (
        <div
          ref={trackRef}
          className="flex w-full snap-x snap-mandatory overflow-x-auto scroll-smooth rounded-2xl"
        >
          {/* PANEL 0: Step 1: Paste or Load Text + Large "Load Text" Autoscroll Button */}
          <div className="w-full shrink-0 snap-start pr-0.5">
            <div className="sw-metal-panel rounded-2xl p-6 sm:p-8 space-y-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
                  Step 1: Paste or Load Text
                </p>
                <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
                  {selectedMode === 'local'
                    ? 'Local Mode — Long-Form & FFmpeg Pipeline'
                    : 'Native Mode — 5 Minute Max PWA Engine'}
                </h1>
                <p className="mt-1 text-xs text-slate-400">
                  {selectedMode === 'local'
                    ? 'Active: Local Mode (Use for longer than 5 minute videos via local Next.js server + FFmpeg).'
                    : 'Active: Native Mode (Use for 5 minute max videos via built-in PWA video engine).'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => scrollToStep(1)}
                className="flex w-full items-center justify-between rounded-2xl bg-gradient-to-r from-slate-200 via-white to-cyan-200 px-6 py-5 text-left text-slate-950 shadow-xl transition hover:brightness-105"
              >
                <div>
                  <div className="text-lg font-extrabold tracking-tight sm:text-xl">
                    Load Text
                  </div>
                  <div className="text-xs font-medium text-slate-700">
                    Autoscrolls horizontally to paste text or load .md, .txt, and .pdf files
                  </div>
                </div>
                <span className="text-2xl font-bold" aria-hidden="true">
                  →
                </span>
              </button>
            </div>
          </div>

          {/* PANEL 1: Paste or Load .md, .txt, .pdf -> Save Text -> Highlighted Move to Step 2 */}
          <div className="w-full shrink-0 snap-start px-0.5">
            <div className="sw-metal-panel rounded-2xl p-6 sm:p-8 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
                    Step 1 · Script &amp; File Input
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-white">
                    Paste Text or Load .md, .txt, and .pdf Files
                  </h2>
                </div>

                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".md,.txt,.pdf,text/markdown,text/plain,application/pdf"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-xl border border-slate-500/60 bg-slate-800/90 px-4 py-2 text-xs font-semibold text-white transition hover:border-cyan-400"
                  >
                    Load .md / .txt / .pdf
                  </button>
                </div>
              </div>

              <textarea
                value={draftText}
                onChange={(e) => {
                  setDraftText(e.target.value);
                  setIsTextSaved(false);
                }}
                rows={8}
                placeholder="Paste your script or markdown text here..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950/90 p-4 text-sm text-slate-100 placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              />

              {fileStatus && <p className="text-xs text-cyan-200">{fileStatus}</p>}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => scrollToStep(0)}
                  className="rounded-xl border border-slate-600/70 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:border-slate-400"
                >
                  ← Go Back
                </button>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleSaveText}
                    className="rounded-xl border border-cyan-400/50 bg-cyan-500/20 px-5 py-2.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/30"
                  >
                    Save Text
                  </button>

                  <button
                    type="button"
                    onClick={() => scrollToStep(2)}
                    className={`rounded-xl px-5 py-2.5 text-xs font-bold transition ${
                      isTextSaved
                        ? 'bg-gradient-to-r from-cyan-400 via-sky-400 to-emerald-300 text-slate-950 shadow-[0_0_24px_rgba(34,211,238,0.5)] ring-2 ring-cyan-200'
                        : 'border border-slate-700 bg-slate-800/70 text-slate-400'
                    }`}
                  >
                    Move to Step 2 →
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* PANEL 2: Step 2 Presets (Narrator / Scroll Only) & Sliders -> Save -> Highlighted Move to Step 3 */}
          <div className="w-full shrink-0 snap-start px-0.5">
            <div className="sw-metal-panel rounded-2xl p-6 sm:p-8 space-y-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
                  Step 2 · Presets &amp; Manual Sliders
                </p>
                <h2 className="mt-1 text-xl font-bold text-white">
                  Choose Narrator or Scroll Only Preset &amp; Tune Sliders
                </h2>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => applyPreset('narrator')}
                  className={`rounded-xl p-4 text-left transition ${
                    preset === 'narrator'
                      ? 'border-2 border-cyan-400 bg-cyan-500/15'
                      : 'border border-slate-700 bg-slate-900/70 hover:border-slate-500'
                  }`}
                >
                  <div className="text-sm font-bold text-white">Narrator Preset</div>
                  <p className="mt-1 text-xs text-slate-300">
                    Steady reading scroll speed tailored for spoken narration.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => applyPreset('scroll-only')}
                  className={`rounded-xl p-4 text-left transition ${
                    preset === 'scroll-only'
                      ? 'border-2 border-cyan-400 bg-cyan-500/15'
                      : 'border border-slate-700 bg-slate-900/70 hover:border-slate-500'
                  }`}
                >
                  <div className="text-sm font-bold text-white">Scroll Only Preset</div>
                  <p className="mt-1 text-xs text-slate-300">
                    Pure scrolling typography without voice narration.
                  </p>
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <label className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/75 p-4 text-xs">
                  <div className="flex justify-between font-semibold text-slate-200">
                    <span>Scroll Speed</span>
                    <span className="font-mono text-cyan-300">{scrollSpeed} px/s</span>
                  </div>
                  <input
                    type="range"
                    min={25}
                    max={200}
                    value={scrollSpeed}
                    onChange={(e) => {
                      setScrollSpeed(Number(e.target.value));
                      setIsSettingsSaved(false);
                    }}
                    className="w-full accent-cyan-400"
                  />
                </label>

                <label className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/75 p-4 text-xs">
                  <div className="flex justify-between font-semibold text-slate-200">
                    <span>Font Size</span>
                    <span className="font-mono text-cyan-300">{fontSize} px</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={72}
                    value={fontSize}
                    onChange={(e) => {
                      setFontSize(Number(e.target.value));
                      setIsSettingsSaved(false);
                    }}
                    className="w-full accent-cyan-400"
                  />
                </label>

                <label className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/75 p-4 text-xs">
                  <div className="flex justify-between font-semibold text-slate-200">
                    <span>Duration</span>
                    <span className="font-mono text-cyan-300">{durationSec}s</span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={selectedMode === 'native' ? 300 : 1800}
                    step={15}
                    value={durationSec}
                    onChange={(e) => {
                      setDurationSec(Number(e.target.value));
                      setIsSettingsSaved(false);
                    }}
                    className="w-full accent-cyan-400"
                  />
                </label>
              </div>

              {isOverNativeLimit && (
                <div className="rounded-xl border border-amber-400/50 bg-amber-500/15 p-3 text-xs text-amber-200">
                  Duration ({durationSec}s) exceeds Native Mode&apos;s 5-minute (300s) limit. Switch to Local Mode for longer than 5 minute videos.
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => scrollToStep(1)}
                  className="rounded-xl border border-slate-600/70 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:border-slate-400"
                >
                  ← Go Back
                </button>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleSaveSettings}
                    className="rounded-xl border border-cyan-400/50 bg-cyan-500/20 px-5 py-2.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/30"
                  >
                    Save Settings
                  </button>

                  <button
                    type="button"
                    onClick={() => scrollToStep(3)}
                    className={`rounded-xl px-5 py-2.5 text-xs font-bold transition ${
                      isSettingsSaved
                        ? 'bg-gradient-to-r from-cyan-400 via-sky-400 to-emerald-300 text-slate-950 shadow-[0_0_24px_rgba(34,211,238,0.5)] ring-2 ring-cyan-200'
                        : 'border border-slate-700 bg-slate-800/70 text-slate-400'
                    }`}
                  >
                    Move to Step 3 →
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* PANEL 3: Step 3 Export Video Screen */}
          <div className="w-full shrink-0 snap-start pl-0.5">
            <div className="sw-metal-panel rounded-2xl p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
                    Step 3 · Export Scroll Video
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-white">
                    Export Video ({selectedMode === 'local' ? 'Local Mode · FFmpeg' : 'Native Mode · PWA'})
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => scrollToStep(2)}
                  className="rounded-xl border border-slate-600/70 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-slate-400"
                >
                  ← Go Back
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950/75 p-4 text-xs text-slate-300">
                <div className="space-y-1">
                  <div><strong className="text-white">Source:</strong> {sourceLabel}</div>
                  <div>
                    <strong className="text-white">Preset:</strong> {preset === 'narrator' ? 'Narrator' : 'Scroll Only'} ·{' '}
                    <strong className="text-white">Speed:</strong> {scrollSpeed} px/s ·{' '}
                    <strong className="text-white">Duration:</strong> {durationSec}s
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleExportVideo}
                  className="rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 px-6 py-3 text-xs font-extrabold uppercase tracking-wider text-slate-950 shadow-lg hover:brightness-105"
                >
                  Export Scroll Video
                </button>
              </div>

              {exportMessage && (
                <div className="rounded-xl border border-cyan-400/40 bg-cyan-500/10 p-3.5 text-xs text-cyan-100">
                  {exportMessage}
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveTopTab('social-prep')}
                  className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:border-cyan-400"
                >
                  Open Social Media Prep →
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTopTab('intro-outro')}
                  className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:border-amber-400"
                >
                  Open Intro / Outro Clips →
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTopTab === 'social-prep' && (
        <div className="sw-metal-panel rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
                Top Header Tab · Social Media Prep
              </p>
              <h2 className="mt-1 text-xl font-bold text-white">
                Platform Aspect Ratio, Hook &amp; Caption Packaging
              </h2>
            </div>
            <button
              type="button"
              onClick={() => scrollToStep(3)}
              className="rounded-xl border border-slate-600 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-slate-400"
            >
              ← Back to Export
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {['9:16 Reels / Shorts', '16:9 YouTube', '1:1 Square', '4:5 Portrait'].map((ratio) => (
              <button
                key={ratio}
                type="button"
                onClick={() => setAspectRatio(ratio)}
                className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                  aspectRatio === ratio
                    ? 'bg-cyan-400 text-slate-950 font-bold'
                    : 'bg-slate-900 text-slate-300 border border-slate-700'
                }`}
              >
                {ratio}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={hookText}
            onChange={(e) => setHookText(e.target.value)}
            placeholder="First 3-second hook headline…"
            className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-4 py-2.5 text-sm text-white"
          />

          <textarea
            value={captionText}
            onChange={(e) => setCaptionText(e.target.value)}
            rows={4}
            placeholder="Social caption, summary, and hashtags…"
            className="w-full rounded-xl border border-slate-700 bg-slate-950/90 p-4 text-sm text-white"
          />
        </div>
      )}

      {activeTopTab === 'intro-outro' && (
        <div className="sw-metal-panel rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-300">
                Top Header Tab · Intro / Outro Clips (FFmpeg)
              </p>
              <h2 className="mt-1 text-xl font-bold text-white">
                Stitch Intro &amp; Outro Clips via Local FFmpeg
              </h2>
            </div>
            <button
              type="button"
              onClick={() => scrollToStep(3)}
              className="rounded-xl border border-slate-600 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-slate-400"
            >
              ← Back to Export
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 text-xs">
            <label className="space-y-1.5">
              <span className="font-semibold text-slate-300">Intro Clip File</span>
              <input
                type="text"
                value={introClip}
                onChange={(e) => setIntroClip(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-white"
              />
            </label>
            <label className="space-y-1.5">
              <span className="font-semibold text-slate-300">Outro Clip File</span>
              <input
                type="text"
                value={outroClip}
                onChange={(e) => setOutroClip(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-white"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={handleAssembleIntroOutro}
            className="rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
          >
            Check Local FFmpeg &amp; Assemble Clips
          </button>

          {clipStatus && <p className="text-xs text-amber-200">{clipStatus}</p>}
        </div>
      )}

      {activeTopTab === 'excerpts' && (
        <div className="sw-metal-panel rounded-2xl p-6 sm:p-8 space-y-4">
          <h2 className="text-xl font-bold text-white">Script Excerpts &amp; Segments</h2>
          {excerpts.length === 0 ? (
            <p className="text-xs text-slate-400">
              Load or paste script text in Step 1 to generate paragraph excerpts here.
            </p>
          ) : (
            <div className="space-y-2.5">
              {excerpts.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-800 bg-slate-950/75 p-4 text-xs leading-relaxed text-slate-200"
                >
                  <span className="mr-2 font-mono text-cyan-300">#{idx + 1}</span>
                  {item}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTopTab === 'voice-audio' && (
        <div className="sw-metal-panel rounded-2xl p-6 sm:p-8 space-y-5">
          <h2 className="text-xl font-bold text-white">Voice Narration &amp; Audio Controls</h2>
          <label className="block space-y-2 rounded-xl border border-slate-800 bg-slate-950/75 p-4 text-xs">
            <div className="flex justify-between font-semibold text-slate-200">
              <span>Narration Pace Multiplier</span>
              <span className="font-mono text-cyan-300">{voiceRate.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min={0.75}
              max={1.25}
              step={0.05}
              value={voiceRate}
              onChange={(e) => setVoiceRate(Number(e.target.value))}
              className="w-full accent-cyan-400"
            />
          </label>

          <label className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/75 p-4 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={backgroundDucking}
              onChange={(e) => setBackgroundDucking(e.target.checked)}
              className="accent-cyan-400"
            />
            <span>Normalize / duck audio levels during intro and outro transitions in Local Mode</span>
          </label>
        </div>
      )}

      {activeTopTab === 'export-log' && (
        <div className="sw-metal-panel rounded-2xl p-6 sm:p-8 space-y-4">
          <h2 className="text-xl font-bold text-white">Session Export Log</h2>
          {exportLog.length === 0 ? (
            <p className="text-xs text-slate-400">No exports recorded in this session yet.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {exportLog.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/75 p-3.5 text-slate-200"
                >
                  <span>{entry.detail}</span>
                  <span className="font-mono text-cyan-300">{entry.timestamp}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
