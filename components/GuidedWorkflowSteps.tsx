'use client';

import { useEffect, useRef, useState } from 'react';

export type StepId = 1 | 2 | 3 | 4 | 5;

export interface FormatPresetOption {
id: string;
name: string;
platform: string;
aspectRatio: string;
width: number;
height: number;
baseFontSize: number;
scrollSpeedPxPerSec: number;
}

export interface CustomNarratorOrScrollPreset {
id: string;
name: string;
mode: 'narrator' | 'scroll-only';
description: string;
scrollSpeedPxPerSec: number;
isDefaultPremade?: boolean;
}

export interface GuidedWorkflowStepsProps {
markdown: string;
width: number;
height: number;
baseFontSize: number;
scrollSpeedPxPerSec: number;
durationSec: number;
onApplyFormatPreset: (preset: FormatPresetOption) => void;
onScrollSpeedChange: (speed: number) => void;
onDurationChange: (sec: number) => void;
onPresetActivatedChange: (locked: boolean, activePreset: CustomNarratorOrScrollPreset | null) => void;
onExportModeChange?: (mode: 'all-chunks' | 'individual-chunk' | 'single-5min') => void;
onTriggerExport?: (mode: 'all-chunks' | 'individual-chunk' | 'single-5min', chunkIndex?: number) => void;
}

const FORMAT_PRESETS: FormatPresetOption[] = [
{
id: 'yt-short',
name: 'YouTube Shorts',
platform: 'YouTube',
aspectRatio: '9:16',
width: 1080,
height: 1920,
baseFontSize: 64,
scrollSpeedPxPerSec: 85,
},
{
id: 'ig-reel',
name: 'Instagram Reels',
platform: 'Instagram',
aspectRatio: '9:16',
width: 1080,
height: 1920,
baseFontSize: 62,
scrollSpeedPxPerSec: 80,
},
{
id: 'tiktok-vert',
name: 'TikTok Vertical',
platform: 'TikTok',
aspectRatio: '9:16',
width: 1080,
height: 1920,
baseFontSize: 66,
scrollSpeedPxPerSec: 90,
},
{
id: 'yt-long',
name: 'YouTube Widescreen',
platform: 'YouTube',
aspectRatio: '16:9',
width: 1920,
height: 1080,
baseFontSize: 56,
scrollSpeedPxPerSec: 75,
},
{
id: 'ig-square',
name: 'Instagram Feed Square',
platform: 'Instagram',
aspectRatio: '1:1',
width: 1080,
height: 1080,
baseFontSize: 58,
scrollSpeedPxPerSec: 78,
},
];

const STEP3_CUSTOM_PRESETS: CustomNarratorOrScrollPreset[] = [
{
id: 'default-scroll-only',
name: 'Default Premade — Calm Scroll Only',
mode: 'scroll-only',
description: 'Premade default scroll-only preset (no narrator voice) for steady silent reading.',
scrollSpeedPxPerSec: 72,
isDefaultPremade: true,
},
{
id: 'narrator-steady',
name: 'Narrator Guided Pace',
mode: 'narrator',
description: 'Narrator-paced preset paired with measured vertical scroll speed.',
scrollSpeedPxPerSec: 82,
},
{
id: 'scroll-only-teleprompter',
name: 'Scroll Only — Teleprompter',
mode: 'scroll-only',
description: 'Scroll-only preset without narrator voice for crisp script delivery.',
scrollSpeedPxPerSec: 96,
},
];

function formatDurationMMSS(totalSec: number): string {
const safe = Math.max(0, Math.round(totalSec));
const mins = Math.floor(safe / 60);
const secs = safe % 60;
return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function GuidedWorkflowSteps({
markdown,
width,
height,
baseFontSize,
scrollSpeedPxPerSec,
durationSec,
onApplyFormatPreset,
onScrollSpeedChange,
onDurationChange,
onPresetActivatedChange,
onExportModeChange,
onTriggerExport,
}: GuidedWorkflowStepsProps) {
const [activeStep, setActiveStep] = useState<StepId>(1);
const [savedSteps, setSavedSteps] = useState<Record<StepId, boolean>>({
1: false,
2: false,
3: false,
4: false,
5: false,
});
const [latestHighlightedClearStep, setLatestHighlightedClearStep] = useState<StepId | null>(null);

const [selectedFormatId, setSelectedFormatId] = useState<string>(FORMAT_PRESETS[0].id);
const [selectedPresetId, setSelectedPresetId] = useState<string>(STEP3_CUSTOM_PRESETS[0].id);
const [activatedPresetId, setActivatedPresetId] = useState<string | null>(null);

const [exportScope, setExportScope] = useState<'all-chunks' | 'individual-chunk' | 'single-5min'>('all-chunks');
const [selectedChunkIndex, setSelectedChunkIndex] = useState<number>(1);

const stepRefs: Record<StepId, React.RefObject<HTMLDivElement | null>> = {
1: useRef<HTMLDivElement | null>(null),
2: useRef<HTMLDivElement | null>(null),
3: useRef<HTMLDivElement | null>(null),
4: useRef<HTMLDivElement | null>(null),
5: useRef<HTMLDivElement | null>(null),
};

const scrollToStep = (step: StepId) => {
requestAnimationFrame(() => {
  stepRefs[step].current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});
};

const wordCount = markdown.trim() ? markdown.trim().split(/\s+/).length : 0;
const detectedTotalSec = Math.max(
durationSec || 0,
Math.max(15, Math.round((wordCount / 2.4) + Math.max(1, scrollSpeedPxPerSec) * 0.1))
);
const chunkSizeSec = 300;
const chunkCount = Math.max(1, Math.ceil(detectedTotalSec / chunkSizeSec));

useEffect(() => {
const activePreset = activatedPresetId
  ? STEP3_CUSTOM_PRESETS.find((p) => p.id === activatedPresetId) ?? null
  : null;
onPresetActivatedChange(Boolean(activePreset), activePreset);
}, [activatedPresetId, onPresetActivatedChange]);

const markSavedAndAdvance = (step: StepId, nextStep: StepId) => {
setSavedSteps((prev) => ({ ...prev, [step]: true }));
setLatestHighlightedClearStep(step);
setActiveStep(nextStep);
scrollToStep(nextStep);
};

const handleSaveStep1 = () => {
const chosen = FORMAT_PRESETS.find((f) => f.id === selectedFormatId) ?? FORMAT_PRESETS[0];
onApplyFormatPreset(chosen);
markSavedAndAdvance(1, 2);
};

const handleSaveStep2 = () => {
markSavedAndAdvance(2, 3);
};

const handleActivateSelectedPreset = () => {
if (!selectedPresetId) return;
const preset = STEP3_CUSTOM_PRESETS.find((p) => p.id === selectedPresetId);
if (!preset) return;
setActivatedPresetId(preset.id);
onScrollSpeedChange(preset.scrollSpeedPxPerSec);
};

const handleDeactivatePreset = () => {
setActivatedPresetId(null);
};

const handleSaveStep3 = () => {
markSavedAndAdvance(3, 4);
};

const handleSkipStep3 = () => {
markSavedAndAdvance(3, 4);
};

const handleSaveAllStep4 = () => {
markSavedAndAdvance(4, 5);
};

const handleClearFromStep = (targetStep: StepId) => {
setSavedSteps((prev) => {
  const next = { ...prev };
  for (let s = 1 as StepId; s <= targetStep; s = (s + 1) as StepId) {
    next[s] = false;
  }
  if (targetStep >= 4) {
    next[4] = false;
    next[5] = false;
  }
  return next;
});

if (targetStep >= 3) {
  setActivatedPresetId(null);
}

setLatestHighlightedClearStep(null);
setActiveStep(1);
scrollToStep(1);
};

const handleExportScopeChange = (nextScope: 'all-chunks' | 'individual-chunk' | 'single-5min') => {
setExportScope(nextScope);
onExportModeChange?.(nextScope);
};

const getStepBodyDimmed = (step: StepId) => Boolean(savedSteps[step]) && activeStep !== step;

const getClearButtonClass = (step: StepId, isClearAll = false) => {
const isHighlighted = latestHighlightedClearStep === step;
if (isHighlighted) {
  return isClearAll
    ? 'rounded-lg border-2 border-amber-300 bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.55)] transition hover:bg-amber-300'
    : 'rounded-lg border-2 border-rose-300 bg-rose-500 px-3 py-1.5 text-xs font-bold text-white shadow-[0_0_16px_rgba(244,63,94,0.5)] transition hover:bg-rose-400';
}
return 'rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-400 opacity-50 transition hover:opacity-80';
};

const getStepContainerClass = (step: StepId) => {
const isCurrent = activeStep === step;
const isDimmed = getStepBodyDimmed(step);
return [
  'rounded-2xl border p-4 transition-all duration-200 space-y-3',
  isCurrent
    ? 'border-2 border-sky-400 bg-sky-950/35 shadow-[0_0_24px_rgba(56,189,248,0.22)] opacity-100'
    : isDimmed
      ? 'border-white/10 bg-slate-900/40 opacity-50'
      : 'border-white/15 bg-slate-900/70 opacity-85',
].join(' ');
};

return (
<div data-guided-steps="true" className="flex flex-col gap-3.5">
  <div ref={stepRefs[1]} data-step-card="step-1" className={getStepContainerClass(1)}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 className="text-base font-bold tracking-tight text-sky-200">
          Step 1: Quick Format Presets
        </h2>
        <p className="text-xs text-slate-400">
          Choose a format for YouTube, Instagram, TikTok, or widescreen video.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleSaveStep1}
          className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
        >
          Save Settings
        </button>
        <button
          type="button"
          onClick={() => handleClearFromStep(1)}
          className={getClearButtonClass(1)}
        >
          Clear Settings
        </button>
      </div>
    </div>

    <div className={getStepBodyDimmed(1) ? 'pointer-events-none opacity-45 space-y-2' : 'space-y-2'}>
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {FORMAT_PRESETS.map((preset) => {
          const active = selectedFormatId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => setSelectedFormatId(preset.id)}
              className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                active
                  ? 'border-sky-300 bg-sky-500/20 font-semibold text-white'
                  : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              <span className="truncate pr-2">
                {preset.platform} · {preset.name}
              </span>
              <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-sky-200">
                {preset.aspectRatio}
              </span>
            </button>
          );
        })}
      </div>
      <div className="text-[11px] text-slate-400">
        Current canvas: {width}×{height} · Base font: {baseFontSize}px
      </div>
    </div>
  </div>

  <div ref={stepRefs[2]} data-step-card="step-2" className={getStepContainerClass(2)}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 className="text-base font-bold tracking-tight text-sky-200">
          Step 2: Scroll Speed Settings
        </h2>
        <p className="text-xs text-slate-400">
          Set vertical scroll speed (px/s) and target duration before moving to presets.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleSaveStep2}
          className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
        >
          Save Settings
        </button>
        <button
          type="button"
          onClick={() => handleClearFromStep(2)}
          className={getClearButtonClass(2)}
        >
          Clear Settings
        </button>
      </div>
    </div>

    <div className={getStepBodyDimmed(2) ? 'pointer-events-none opacity-45 space-y-3' : 'space-y-3'}>
      <div className="space-y-1">
        <div className="flex items-center justify-between text-xs text-slate-200">
          <span>Scroll Speed</span>
          <span className="font-mono text-sky-300">{scrollSpeedPxPerSec} px/s</span>
        </div>
        <input
          type="range"
          min={20}
          max={260}
          step={5}
          value={scrollSpeedPxPerSec}
          onChange={(e) => onScrollSpeedChange(Number(e.target.value))}
          className="w-full cursor-pointer accent-sky-400"
        />
      </div>
      <div className="space-y-1">
        <div className="flex items-center justify-between text-xs text-slate-200">
          <span>Duration</span>
          <span className="font-mono text-sky-300">{durationSec}s ({formatDurationMMSS(durationSec)})</span>
        </div>
        <input
          type="range"
          min={5}
          max={3600}
          step={5}
          value={durationSec}
          onChange={(e) => onDurationChange(Number(e.target.value))}
          className="w-full cursor-pointer accent-sky-400"
        />
      </div>
    </div>
  </div>

  <div ref={stepRefs[3]} data-step-card="step-3" className={getStepContainerClass(3)}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 className="text-base font-bold tracking-tight text-sky-200">
          Step 3: Narrator and Scroll Only Custom Presets
        </h2>
        <p className="text-xs text-slate-400">
          Pick from 3 presets (includes a default premade preset). Activating locks the Markdown editor until deactivated.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={handleSaveStep3}
          className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
        >
          Save Settings
        </button>
        <button
          type="button"
          disabled={!selectedPresetId}
          onClick={handleActivateSelectedPreset}
          className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Activate Preset
        </button>
        <button
          type="button"
          onClick={() => handleClearFromStep(3)}
          className={getClearButtonClass(3)}
        >
          Clear Settings
        </button>
        <button
          type="button"
          onClick={handleSkipStep3}
          className="rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25"
        >
          Skip This Step
        </button>
      </div>
    </div>

    {activatedPresetId && (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-emerald-400 bg-emerald-500/20 px-3 py-2 text-xs text-emerald-100 shadow-[0_0_16px_rgba(16,185,129,0.35)]">
        <span>
          Preset Active — Markdown text editor is locked while active.
        </span>
        <button
          type="button"
          onClick={handleDeactivatePreset}
          className="rounded-md border border-emerald-200 bg-emerald-400 px-3 py-1 text-xs font-bold text-slate-950 shadow-[0_0_12px_rgba(52,211,153,0.75)] transition hover:bg-emerald-300"
        >
          Deactivate
        </button>
      </div>
    )}

    <div className={getStepBodyDimmed(3) ? 'pointer-events-none opacity-45 space-y-1.5' : 'space-y-1.5'}>
      {STEP3_CUSTOM_PRESETS.map((preset) => {
        const isSelected = selectedPresetId === preset.id;
        const isActivated = activatedPresetId === preset.id;
        return (
          <button
            key={preset.id}
            type="button"
            onClick={() => setSelectedPresetId(preset.id)}
            className={`flex w-full items-start justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition ${
              isActivated
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-50'
                : isSelected
                  ? 'border-sky-300 bg-sky-500/20 text-white'
                  : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <div>
              <div className="font-semibold">
                {preset.name}{' '}
                <span className="ml-1 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-normal text-sky-200">
                  {preset.mode === 'narrator' ? 'Narrator' : 'Scroll Only'}
                </span>
              </div>
              <div className="text-[11px] text-slate-400">{preset.description}</div>
            </div>
            <span className="shrink-0 font-mono text-[11px] text-slate-300">
              {preset.scrollSpeedPxPerSec} px/s
            </span>
          </button>
        );
      })}
    </div>
  </div>

  <div ref={stepRefs[4]} data-step-card="step-4" className={getStepContainerClass(4)}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 className="text-base font-bold tracking-tight text-sky-200">
          Step 4: Detect Video Length and Chunks
        </h2>
        <p className="text-xs text-slate-400">
          Estimated runtime and 5-minute chunk breakdown based on your text and scroll settings.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleSaveAllStep4}
          className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
        >
          Save All Settings
        </button>
        <button
          type="button"
          onClick={() => handleClearFromStep(4)}
          className={getClearButtonClass(4, true)}
        >
          Clear All Settings
        </button>
      </div>
    </div>

    <div className={getStepBodyDimmed(4) ? 'pointer-events-none opacity-45 space-y-2' : 'space-y-2'}>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
        <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
          <div className="text-[11px] text-slate-400">Words</div>
          <div className="font-mono text-sm font-semibold text-white">{wordCount}</div>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
          <div className="text-[11px] text-slate-400">Detected Length</div>
          <div className="font-mono text-sm font-semibold text-sky-300">
            {formatDurationMMSS(detectedTotalSec)} ({detectedTotalSec}s)
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
          <div className="text-[11px] text-slate-400">5-Min Chunks</div>
          <div className="font-mono text-sm font-semibold text-emerald-300">{chunkCount}</div>
        </div>
      </div>
    </div>
  </div>

  <div ref={stepRefs[5]} data-step-card="step-5" className={getStepContainerClass(5)}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 className="text-base font-bold tracking-tight text-sky-200">
          Step 5: Export Video
        </h2>
        <p className="text-xs text-slate-400">
          Export all chunks, an individual chunk, or a single 5-minute video to complete the workflow.
        </p>
      </div>
      <button
        type="button"
        onClick={() => handleClearFromStep(5)}
        className={getClearButtonClass(5)}
      >
        Clear Settings
      </button>
    </div>

    <div className={getStepBodyDimmed(5) ? 'pointer-events-none opacity-45 space-y-3' : 'space-y-3'}>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
        <button
          type="button"
          onClick={() => handleExportScopeChange('all-chunks')}
          className={`rounded-xl border px-3 py-2 text-left font-medium transition ${
            exportScope === 'all-chunks'
              ? 'border-sky-300 bg-sky-500/20 text-white'
              : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
          }`}
        >
          All Chunks ({chunkCount})
        </button>
        <button
          type="button"
          onClick={() => handleExportScopeChange('individual-chunk')}
          className={`rounded-xl border px-3 py-2 text-left font-medium transition ${
            exportScope === 'individual-chunk'
              ? 'border-sky-300 bg-sky-500/20 text-white'
              : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
          }`}
        >
          Individual Chunk
        </button>
        <button
          type="button"
          onClick={() => handleExportScopeChange('single-5min')}
          className={`rounded-xl border px-3 py-2 text-left font-medium transition ${
            exportScope === 'single-5min'
              ? 'border-sky-300 bg-sky-500/20 text-white'
              : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
          }`}
        >
          Single 5-Min Video
        </button>
      </div>

      {exportScope === 'individual-chunk' && (
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-300">Chunk #:</span>
          <select
            value={selectedChunkIndex}
            onChange={(e) => setSelectedChunkIndex(Number(e.target.value))}
            className="rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-white"
          >
            {Array.from({ length: chunkCount }, (_, i) => i + 1).map((num) => (
              <option key={num} value={num}>
                Chunk {num} of {chunkCount}
              </option>
            ))}
          </select>
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          onTriggerExport?.(exportScope, selectedChunkIndex);
          setSavedSteps((prev) => ({ ...prev, 5: true }));
          setLatestHighlightedClearStep(5);
        }}
        className="w-full rounded-xl bg-emerald-400 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-[0_0_18px_rgba(52,211,153,0.45)] transition hover:bg-emerald-300"
      >
        Complete &amp; Export ({exportScope === 'all-chunks' ? `All ${chunkCount} Chunks` : exportScope === 'individual-chunk' ? `Chunk ${selectedChunkIndex}` : 'Single 5-Min Video'})
      </button>
    </div>
  </div>
</div>
);
}
