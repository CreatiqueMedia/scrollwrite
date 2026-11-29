'use client';

import { useEffect, useRef, useState } from 'react';
import {
  layoutScrollText,
  type FontPresetKey,
  type GuidePositionKey,
  type MeasureContext,
  type TextAlignKey,
} from '@/lib/layout';
import { drawScroll } from '@/lib/draw';
import {
  MAX_NARRATED_SCROLL_SPEED_PX,
  estimateNarratedDurationSec,
  MAX_NARRATION_RATE,
  speakScrollText,
  stopScrollNarration,
  type NarratorGender,
} from '@/lib/narration';

export type ScrollModeKey = 'auto' | 'manual';
type NarratorMode = 'off' | NarratorGender;

type PreviewCanvasProps = {
narratorCustomPresets?: any[];
activeNarratorCustomPresetId?: string | null;
onApplyNarratorSafePreset?: () => void;
onSaveNarratorCustomPreset?: (name?: string, ownerLabel?: string) => void;
onSelectNarratorCustomPreset?: (preset: any) => void;
onClearNarratorCustomPreset?: () => void;
  markdown: string;
  width: number;
  height: number;
  durationSec: number;
  scrollMode?: ScrollModeKey;
  onScrollModeChange?: (mode: ScrollModeKey) => void;
  scrollSpeedPxPerSec?: number;
  onFitDurationToText?: () => void;
  bgColor: string;
  padding: number;
  fontPreset?: FontPresetKey;
  baseFontSize?: number;
  textAlign?: TextAlignKey;
  textColor?: string;
  autoCapitalize?: boolean;
  fadeSize?: number;
  fadeEnabled?: boolean;
  mirrorHorizontal?: boolean;
  mirrorVertical?: boolean;
  guideEnabled?: boolean;
  guidePosition?: GuidePositionKey;
};


function formatDurationMinSec(totalSeconds: number): string {
  const safeSec = Math.max(0, Math.round(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safeSec / 60);
  const secs = safeSec % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function estimateEstimatedVideoSec(markdown: string, speedPxPerSec?: number): number {
  const words = markdown.trim() ? markdown.trim().split(/\s+/).filter(Boolean).length : 0;
  const safeSpeed = Math.max(20, Number.isFinite(Number(speedPxPerSec)) ? Number(speedPxPerSec) : 80);
  const estFromWords = Math.round((words / 145) * 60 * (80 / safeSpeed));
  return Math.min(3600, Math.max(5, estFromWords));
}


function calculateTotalVideoLengthSec(
  markdown: string,
  width: number,
  padding: number,
  scrollSpeedPxPerSec: number,
  options?: {
    fontPreset?: string;
    baseFontSize?: number;
    textAlign?: string;
    bgColor?: string;
    textColor?: string;
    autoCapitalize?: boolean;
    durationSec?: number;
    fadeSize?: number;
  }
): number {
  const dur = Number(options?.durationSec);
  if (Number.isFinite(dur) && dur > 0) {
    return Math.max(1, Math.round(dur));
  }
  const speed = Math.max(20, Number(scrollSpeedPxPerSec) || 80);
  const words = markdown.trim() ? markdown.trim().split(/\s+/).filter(Boolean).length : 0;
  return Math.max(5, Math.round(Math.max(240, words * 18) / speed));
}

export function PreviewCanvas({
  narratorCustomPresets = [],
activeNarratorCustomPresetId = null,
onApplyNarratorSafePreset,
onSaveNarratorCustomPreset,
onSelectNarratorCustomPreset,
onClearNarratorCustomPreset,
  markdown,
  width,
  height,
  durationSec,
  scrollMode = 'auto',
  onScrollModeChange,
  scrollSpeedPxPerSec = 80,
  onFitDurationToText,
  bgColor,
  padding,
  fontPreset = 'serif',
  baseFontSize = 64,
  textAlign = 'left',
  textColor = '',
  autoCapitalize = false,
  fadeSize = 72,
  fadeEnabled = true,
  mirrorHorizontal = false,
  mirrorVertical = false,
  guideEnabled = false,
  guidePosition = 'one-third',
}: PreviewCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const latestDurationSecRef = useRef<number>(durationSec);
  latestDurationSecRef.current = durationSec;
  const latestPaddingRef = useRef<number>(padding);
  latestPaddingRef.current = padding;
  const latestBaseFontSizeRef = useRef<number>(baseFontSize ?? 30);
  latestBaseFontSizeRef.current = baseFontSize ?? 30;
  const [playing, setPlaying] = useState(true);
  const [narratorVoice, setNarratorVoice] = useState<NarratorMode>('off');
  const [narrationNotice, setNarrationNotice] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  const manualDragRef = useRef<{ active: boolean; pointerId: number | null; lastY: number }>({
    active: false,
    pointerId: null,
    lastY: 0,
  });

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (typeof playing === "boolean" && playing) {
      setPlaying(false);
    }
    manualDragRef.current = {
      active: true,
      pointerId: e.pointerId,
      lastY: e.clientY,
    };
    lastTimeRef.current = null;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = manualDragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const deltaY = e.clientY - d.lastY;
    d.lastY = e.clientY;
    if (deltaY === 0) return;
    e.preventDefault();
    e.stopPropagation();

    const canvas = canvasRef.current;
    const visualHeight = Math.max(240, canvas?.getBoundingClientRect().height || canvas?.clientHeight || canvas?.height || 480);
    // Dragging pointer down moves text scroll backward/up; dragging pointer up advances scroll forward/down
    const nextProgress = Math.max(0, Math.min(1, progressRef.current - deltaY / visualHeight));
    progressRef.current = nextProgress;
    lastTimeRef.current = null;
    setProgress(nextProgress);
  };

  const stopCanvasDrag = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = manualDragRef.current;
    if (d.pointerId === e.pointerId || e.type === "pointerleave") {
      manualDragRef.current = { active: false, pointerId: null, lastY: 0 };
      try {
        if (d.pointerId !== null && e.currentTarget.hasPointerCapture(d.pointerId)) {
          e.currentTarget.releasePointerCapture(d.pointerId);
        }
      } catch {}
    }
  };

  const progressRef = useRef(0);
  const lastTimeRef = useRef<number | null>(null);
  const durationSecRef = useRef(durationSec);
  const dragStartRef = useRef<{ y: number; progress: number } | null>(null);

  const isAutoPlaying = scrollMode === 'auto' && playing;
  const isAutoPlayingRef = useRef(isAutoPlaying);

  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  useEffect(() => {
    durationSecRef.current = durationSec;
    isAutoPlayingRef.current = isAutoPlaying;
  }, [durationSec, isAutoPlaying]);

  useEffect(() => {
    if (narratorVoice === 'off' || !isAutoPlaying) {
      stopScrollNarration();
      setNarrationNotice(null);
      return;
    }

    const effectiveSpeed = Math.min(
      scrollSpeedPxPerSec,
      MAX_NARRATED_SCROLL_SPEED_PX
    );
    const derivedRate = Math.min(MAX_NARRATION_RATE, Math.max(0.95, (effectiveSpeed / 85) * 1.15));

    if (scrollSpeedPxPerSec > MAX_NARRATED_SCROLL_SPEED_PX) {
      setNarrationNotice(
        `Narration is capped at ${MAX_NARRATED_SCROLL_SPEED_PX} px/s (${derivedRate.toFixed(2)}x max rate). Turn down scroll speed or click Fit Duration to Text so narration paces cleanly.`
      );
    } else {
      setNarrationNotice(null);
    }

    const timer = window.setTimeout(() => {
      const currentProgress = Math.max(0, Math.min(1, progressRef.current));
      let textToSpeak = markdown;
      let startIdx = 0;
      if (currentProgress > 0.01) {
        const rawIdx = Math.floor(markdown.length * currentProgress);
        const wsIdx = markdown.indexOf(' ', rawIdx);
        startIdx = wsIdx !== -1 && wsIdx < markdown.length - 1 ? wsIdx + 1 : rawIdx;
        textToSpeak = markdown.slice(startIdx).trim() || markdown;
      }
      const innerViewerHeight = Math.max(120, height - padding * 2);
      const isVerticalReelOrShort = height > width;
      const effectiveViewerHeight = isVerticalReelOrShort ? innerViewerHeight * 0.85 : innerViewerHeight;
      const viewerWindowSec = Math.min(Math.max(1, durationSec), effectiveViewerHeight / Math.max(1, effectiveSpeed));
      const approxCharsInViewer = Math.max(48, Math.round((effectiveViewerHeight / Math.max(18, (baseFontSize ?? 30) * 1.35)) * 44));
      const viewerSlice = markdown.slice(startIdx, startIdx + approxCharsInViewer).trim();
      const requiredNarrSec = estimateNarratedDurationSec(viewerSlice, derivedRate);
      if (scrollSpeedPxPerSec > MAX_NARRATED_SCROLL_SPEED_PX) {
        stopScrollNarration();
        setNarrationNotice(null);
        return;
      }
      const speechPayload = viewerSlice || textToSpeak || markdown;
      if (!speechPayload) return;
      speakScrollText(speechPayload, { gender: narratorVoice, locale: 'en-GB', rate: derivedRate });
    }, 120);

    return () => {
      window.clearTimeout(timer);
      stopScrollNarration();
    };
  }, [narratorVoice, isAutoPlaying, markdown, scrollSpeedPxPerSec]);

  const layoutCacheRef = useRef<{
  key: string;
  layout: ReturnType<typeof layoutScrollText> | null;
}>({ key: "", layout: null });
const lastUiProgressRef = useRef<number>(-1);

useEffect(() => {
  let rafId = 0;

  const renderFrame = (now: number) => {
    if (lastTimeRef.current === null) {
      lastTimeRef.current = now;
    }
    const dtSec = Math.min(0.1, Math.max(0, (now - lastTimeRef.current) / 1000));
    lastTimeRef.current = now;

    let nextP = progressRef.current;
    const activeDur = durationSecRef.current;
    if (isAutoPlayingRef.current && activeDur > 0) {
      nextP = (nextP + dtSec / activeDur) % 1;
      progressRef.current = nextP;
      if (Math.abs(nextP - lastUiProgressRef.current) >= 0.005 || nextP < progressRef.current) {
        lastUiProgressRef.current = nextP;
        setProgress(nextP);
      }
    }

    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d', { alpha: false });
      if (ctx) {
        const layoutKey = JSON.stringify([
          markdown,
          width,
          padding,
          fontPreset,
          baseFontSize,
          textAlign,
          textColor,
          bgColor,
          autoCapitalize,
        ]);
        if (layoutCacheRef.current.key !== layoutKey || !layoutCacheRef.current.layout) {
          ctx.textBaseline = 'top';
          layoutCacheRef.current = {
            key: layoutKey,
            layout: layoutScrollText(
              markdown,
              ctx as MeasureContext,
              width,
              padding,
              {
                fontPreset,
                baseFontSize,
                textAlign,
                textColor,
                bgColor,
                autoCapitalize,
              }
            ),
          };
        }
        if (layoutCacheRef.current.layout) {
          drawScroll(
            ctx,
            layoutCacheRef.current.layout,
            nextP,
            width,
            height,
            bgColor,
            {
              fadeSize,
              fadeEnabled,
              mirrorHorizontal,
              mirrorVertical,
              guideEnabled,
              guidePosition,
            }
          );
        }
      }
    }

    if (isAutoPlaying) {
      rafId = requestAnimationFrame(renderFrame);
    }
  };

  lastTimeRef.current = null;
  rafId = requestAnimationFrame(renderFrame);
  if (!isAutoPlaying) {
    cancelAnimationFrame(rafId);
  }

  return () => {
    cancelAnimationFrame(rafId);
  };
}, [
  markdown,
  width,
  height,
  durationSec,
  bgColor,
  padding,
  fontPreset,
  baseFontSize,
  textAlign,
  textColor,
  autoCapitalize,
  fadeSize,
  fadeEnabled,
  mirrorHorizontal,
  mirrorVertical,
  guideEnabled,
  guidePosition,
  isAutoPlaying,
]);

    const handleScrub = (nextValue: number) => {
const clamped = Math.max(0, Math.min(1, nextValue));
progressRef.current = clamped;
lastTimeRef.current = null;
setProgress(clamped);
stopScrollNarration();
if (narratorVoice !== 'off' && playing) {
  const effectiveSpeed = Math.min(
    scrollSpeedPxPerSec,
    MAX_NARRATED_SCROLL_SPEED_PX
  );
  const derivedRate = Math.min(MAX_NARRATION_RATE, Math.max(0.95, (effectiveSpeed / 85) * 1.15));
  const startIdx = Math.floor(markdown.length * clamped);
  const sliceFromProgress = clamped <= 0.01 ? markdown : markdown.slice(startIdx).trim();
  const textToSpeak = sliceFromProgress || markdown;
  speakScrollText(textToSpeak, {
    gender: narratorVoice,
    rate: derivedRate,
  });
}
};

  const handleStep = (delta: number) => {
    handleScrub(progressRef.current + delta);
  };

  const handleReset = () => {
    stopScrollNarration();
    handleScrub(0);
    if (narratorVoice !== 'off' && isAutoPlaying) {
      const effectiveSpeed = Math.min(
        scrollSpeedPxPerSec,
        MAX_NARRATED_SCROLL_SPEED_PX
      );
      const derivedRate = Math.min(MAX_NARRATION_RATE, Math.max(0.95, (effectiveSpeed / 85) * 1.15));
      speakScrollText(markdown, { gender: narratorVoice, locale: 'en-GB', rate: derivedRate });
    }
  };

  const aspectRatio = `${width} / ${height}`;

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 text-slate-900 shadow-xs dark:border-white/10 dark:bg-[#121218] dark:text-white dark:shadow-none">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2>Live Scroll Preview</h2>
          <p className="text-xs text-slate-500 dark:text-white/60">
            {width}×{height} · {durationSec.toFixed(1)}s · {baseFontSize}px {fontPreset} · {scrollMode === 'manual' ? 'Manual Scroll' : 'Auto Scroll'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onScrollModeChange && (
            <label className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-white/75">
              <span>Scroll</span>
              <select
                value={scrollMode}
                onChange={(e) => onScrollModeChange(e.target.value as ScrollModeKey)}
                aria-label="Scroll mode"
                className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-slate-500 focus:outline-none dark:border-white/15 dark:bg-[#0b0b0f] dark:text-slate-100"
              >
                <option value="auto">Auto</option>
                <option value="manual">Manual</option>
              </select>
            </label>
          )}

          <label className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-white/75">
            <span>Narrator</span>
            <select
              value={narratorVoice}
              onChange={(e) => setNarratorVoice(e.target.value as NarratorMode)}
              aria-label="Narrator voice"
              className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-slate-500 focus:outline-none dark:border-white/15 dark:bg-[#0b0b0f] dark:text-slate-100"
            >
              <option value="off">Off</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
            </select>

          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs">
            <span className="font-semibold text-emerald-300">Narrator Custom Preset</span>
            <button
              type="button"
              onClick={() =>
                onSaveNarratorCustomPreset?.(
                  `Narrator ${(narratorCustomPresets?.length ?? 0) + 1}`,
                  'Narrator'
                )
              }
              className="rounded bg-emerald-500/20 px-2 py-0.5 text-[11px] font-medium text-emerald-100 hover:bg-emerald-500/30"
            >
              Save
            </button>
            {(narratorCustomPresets ?? []).map((p: any) => {
              const isActive = p.id === activeNarratorCustomPresetId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectNarratorCustomPreset?.(p)}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                    isActive
                      ? 'bg-emerald-400 text-slate-950 font-semibold'
                      : 'bg-white/10 text-white/80 hover:bg-white/20'
                  }`}
                >
                  {p.label || p.name || 'Narrator Preset'}
                </button>
              );
            })}
            {activeNarratorCustomPresetId && (
              <button
                type="button"
                onClick={() => onClearNarratorCustomPreset?.()}
                className="rounded bg-white/10 px-1.5 py-0.5 text-[11px] text-white/75 hover:bg-white/20"
              >
                Clear
              </button>
            )}
          </div>
          </label>

          {scrollMode === 'auto' ? (
            <button
              type="button"
              onClick={() => setPlaying((prev) => !prev)}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800 dark:bg-white dark:text-black dark:hover:bg-white/90"
            >
              {playing ? 'Pause' : 'Play'}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => handleStep(-0.05)}
                aria-label="Scroll up"
                className="rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-800 transition hover:bg-slate-200 dark:border-white/15 dark:bg-white/5 dark:text-white/85 dark:hover:bg-white/10"
              >
                ↑ Up
              </button>
              <button
                type="button"
                onClick={() => handleStep(0.05)}
                aria-label="Scroll down"
                className="rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-800 transition hover:bg-slate-200 dark:border-white/15 dark:bg-white/5 dark:text-white/85 dark:hover:bg-white/10"
              >
                ↓ Down
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleReset}
            className="rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-800 transition hover:bg-slate-200 dark:border-white/15 dark:bg-white/5 dark:text-white/85 dark:hover:bg-white/10"
          >
            Reset
          </button>
        </div>
      </div>

      {narrationNotice && (
        <p className="rounded-lg border border-amber-300/70 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-400/25 dark:bg-amber-500/10 dark:text-amber-200">
          {narrationNotice}
          {onFitDurationToText && (
            <button
              type="button"
              onClick={onFitDurationToText}
              className="ml-2 font-medium underline hover:opacity-80"
            >
              Fit Duration to Text
            </button>
          )}
        </p>
      )}

      <div className="flex justify-center overflow-hidden rounded-lg bg-slate-100 p-2 dark:bg-[#0b0b0f]">
        <canvas
          ref={canvasRef}
          width={width}
          height={height}
          style={{ aspectRatio }}
          tabIndex={0}
          className={`max-h-[640px] w-auto max-w-full rounded border border-slate-300 object-contain dark:border-white/10 ${
            scrollMode === 'manual' ? 'cursor-grab active:cursor-grabbing' : ''
          }`}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={stopCanvasDrag}
          onPointerCancel={stopCanvasDrag}
          onPointerLeave={stopCanvasDrag}
        />
      </div>

      <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-white/70">
        <span className="w-12 tabular-nums">{Math.round(progress * 100)}%</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.005}
          value={progress}
          onChange={(e) =>
handleScrub(parseFloat(e.target.value))}
          aria-label="Scroll preview progress"
          className="h-1.5 flex-1 cursor-pointer accent-slate-900 dark:accent-white"
        />
<span title="Total video length from text, layout settings, and scroll speed" className="ml-2 shrink-0 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[11px] tabular-nums text-slate-800 dark:border-white/15 dark:bg-white/10 dark:text-white">Total Length: {formatDurationMinSec(calculateTotalVideoLengthSec(markdown, width, padding, scrollSpeedPxPerSec, { fontPreset, baseFontSize, textAlign, bgColor, textColor, autoCapitalize, durationSec, fadeSize }))}</span>
      </div>
    </section>
  );
}
