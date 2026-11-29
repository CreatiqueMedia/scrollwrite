'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  buildSegmentationPlan,
  formatSecondsClock,
} from '@/lib/segmentation';
import { evaluateRenderSafety } from '@/lib/hardwareProfile';
import {
  getAvailableExportVoices,
  prepareSilentExportNarrationTrack,
  type ExportVoiceChoice,
  type ExportVoiceOption,
} from '@/lib/narration';
import type { CompressionPreset, ExportFormat } from '@/lib/export';
import type { FontPresetKey, TextAlignKey } from '@/lib/layout';

export interface SegmentationAndHardwareCardProps {
  markdown: string;
  width: number;
  height: number;
  fps: number;
  onFpsChange: (fps: number) => void;
  scrollSpeedPxPerSec: number;
  durationSec: number;
  onDurationChange: (sec: number) => void;
  padding: number;
  fontPreset: FontPresetKey;
  baseFontSize: number;
  textAlign: TextAlignKey;
  textColor: string;
  autoCapitalize: boolean;
  fadeSize: number;
  keyFrameIntervalSec: number;
  exportFormat: ExportFormat;
  compressionPreset: CompressionPreset;
  onCompressionPresetChange: (preset: CompressionPreset) => void;
}

export function SegmentationAndHardwareCard({
  markdown,
  width,
  height,
  fps,
  onFpsChange,
  scrollSpeedPxPerSec,
  durationSec,
  onDurationChange,
  padding,
  fontPreset,
  baseFontSize,
  textAlign,
  textColor,
  autoCapitalize,
  fadeSize,
  keyFrameIntervalSec,
  exportFormat,
  compressionPreset,
  onCompressionPresetChange,
}: SegmentationAndHardwareCardProps) {
  const [desiredSegments, setDesiredSegments] = useState<number>(3);
  const [paceMode, setPaceMode] = useState<'duration' | 'speed'>('duration');
  const [exportVoice, setExportVoice] = useState<ExportVoiceChoice>('none');
  const [voiceOptions, setVoiceOptions] = useState<ExportVoiceOption[]>(() =>
    getAvailableExportVoices()
  );

  useEffect(() => {
    setVoiceOptions(getAvailableExportVoices());
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const handleVoicesChanged = () => setVoiceOptions(getAvailableExportVoices());
      window.speechSynthesis.addEventListener('voiceschanged', handleVoicesChanged);
      return () =>
        window.speechSynthesis.removeEventListener('voiceschanged', handleVoicesChanged);
    }
  }, []);

  const plan = useMemo(
    () =>
      buildSegmentationPlan({
        markdown,
        width,
        height,
        fps,
        scrollSpeedPxPerSec,
        durationSec,
        padding,
        fontPreset,
        baseFontSize,
        textAlign,
        textColor,
        autoCapitalize,
        fadeSize,
        keyFrameIntervalSec,
        exportFormat,
        compressionPreset,
        desiredSegments,
        paceMode,
      }),
    [
      markdown,
      width,
      height,
      fps,
      scrollSpeedPxPerSec,
      durationSec,
      padding,
      fontPreset,
      baseFontSize,
      textAlign,
      textColor,
      autoCapitalize,
      fadeSize,
      keyFrameIntervalSec,
      exportFormat,
      compressionPreset,
      desiredSegments,
      paceMode,
    ]
  );

  const safety = useMemo(
    () =>
      evaluateRenderSafety({
        width,
        height,
        fps,
        durationSec: plan.totalDurationSec,
        segmentCount: plan.segments.length,
        maxSegmentDurationSec: plan.maxSegmentDurationSec,
        compressionPreset,
        exportFormat,
      }),
    [
      width,
      height,
      fps,
      plan.totalDurationSec,
      plan.segments.length,
      plan.maxSegmentDurationSec,
      compressionPreset,
      exportFormat,
    ]
  );

  const silentExportTrack = useMemo(
    () =>
      prepareSilentExportNarrationTrack({
        markdown,
        voiceChoice: exportVoice,
        durationSec: plan.totalDurationSec,
      }),
    [markdown, exportVoice, plan.totalDurationSec]
  );

  const badgeClass =
    safety.level === 'optimal'
      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
      : safety.level === 'caution'
        ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
        : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300';

  const applySafeHardwareSettings = () => {
    setDesiredSegments(safety.recommendedSegments);
    if (safety.recommendedFps !== fps) {
      onFpsChange(safety.recommendedFps);
    }
    if (safety.recommendedPreset !== compressionPreset) {
      onCompressionPresetChange(safety.recommendedPreset);
    }
  };

  const syncDurationToCalculatedPlan = () => {
    onDurationChange(Math.max(5, Math.min(3600, Math.round(plan.totalDurationSec))));
  };

  const narratedWordCount = silentExportTrack.enabled
    ? silentExportTrack.cleanedScript.split(/\s+/).filter(Boolean).length
    : 0;

  return (
    <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/90 p-3.5 text-xs dark:border-white/15 dark:bg-white/[0.04]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
            Segment Math &amp; Hardware Render Safety
          </h4>
          <p className="text-[11px] text-slate-600 dark:text-white/65">
            Calculated from active resolution, font/padding layout height, FPS, speed/duration, keyframes, and compression.
          </p>
        </div>
        <span
          className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium uppercase ${badgeClass}`}
        >
          {safety.level}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <div className="flex items-center justify-between font-medium text-slate-800 dark:text-white/90">
            <span>Segments: {plan.segments.length}</span>
            <span className="font-mono text-[11px] text-slate-500 dark:text-white/60">
              Max ~{plan.maxSegmentDurationSec.toFixed(1)}s / part
            </span>
          </div>
          <input
            type="range"
            min={1}
            max={12}
            step={1}
            value={plan.segments.length}
            onChange={(e) => setDesiredSegments(Number(e.target.value))}
            className="mt-1.5 w-full accent-indigo-600"
          />
        </div>

        <div>
          <span className="block font-medium text-slate-800 dark:text-white/90">
            Timing Calculation Mode
          </span>
          <div className="mt-1.5 flex gap-1.5">
            <button
              type="button"
              onClick={() => setPaceMode('duration')}
              className={`flex-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                paceMode === 'duration'
                  ? 'border-indigo-500 bg-indigo-600 text-white'
                  : 'border-slate-300 bg-white text-slate-700 dark:border-white/15 dark:bg-white/5 dark:text-white/80'
              }`}
            >
              Duration ({durationSec}s)
            </button>
            <button
              type="button"
              onClick={() => setPaceMode('speed')}
              className={`flex-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                paceMode === 'speed'
                  ? 'border-indigo-500 bg-indigo-600 text-white'
                  : 'border-slate-300 bg-white text-slate-700 dark:border-white/15 dark:bg-white/5 dark:text-white/80'
              }`}
            >
              Speed ({scrollSpeedPxPerSec} px/s)
            </button>
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-slate-200/80 bg-white p-2.5 font-mono text-[11px] dark:border-white/10 dark:bg-black/25 sm:grid-cols-4">
        <div>
          <div className="text-slate-500 dark:text-white/55">Total Time</div>
          <div className="font-semibold text-slate-900 dark:text-white">
            {formatSecondsClock(plan.totalDurationSec)} ({plan.totalDurationSec}s)
          </div>
        </div>
        <div>
          <div className="text-slate-500 dark:text-white/55">Scroll Span</div>
          <div className="font-semibold text-slate-900 dark:text-white">
            {plan.scrollDistancePx}px ({plan.effectiveSpeedPxPerSec} px/s)
          </div>
        </div>
        <div>
          <div className="text-slate-500 dark:text-white/55">Frames / Size</div>
          <div className="font-semibold text-slate-900 dark:text-white">
            {plan.totalFrames}f · ~{plan.totalEstimatedMb} MB
          </div>
        </div>
        <div>
          <div className="text-slate-500 dark:text-white/55">Hardware</div>
          <div className="font-semibold text-slate-900 dark:text-white">
            {safety.profile.logicalCores}c
            {safety.profile.memoryGb ? ` · ${safety.profile.memoryGb}GB` : ''} ·{' '}
            {safety.megapixelsPerFrame}MP
          </div>
        </div>
      </div>

      <div className="mt-3 rounded-lg border border-slate-200/80 bg-white p-2.5 dark:border-white/10 dark:bg-black/25">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="export-voice-select"
            className="text-[11px] font-medium text-slate-800 dark:text-white/90"
          >
            Export Narration Voice (Muted During Export)
          </label>
          <span className="rounded bg-indigo-500/10 px-2 py-0.5 font-mono text-[10px] text-indigo-700 dark:text-indigo-300">
            {silentExportTrack.enabled
              ? 'Voice Track Queued · Speaker Muted'
              : 'No Voice Track'}
          </span>
        </div>
        <select
          id="export-voice-select"
          value={exportVoice}
          onChange={(e) => setExportVoice(e.target.value as ExportVoiceChoice)}
          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] text-slate-900 dark:border-white/15 dark:bg-[#0b0b0f] dark:text-white"
        >
          {voiceOptions.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>
        <p className="mt-1 text-[10px] text-slate-500 dark:text-white/55">
          {silentExportTrack.enabled
            ? `Prepared ${narratedWordCount} narrated words for export track without playing audio aloud.`
            : 'Select a voice above to include narration in the export without playing sound through your speakers.'}
        </p>
      </div>

      <div className="mt-2.5 rounded-lg border border-slate-200/80 bg-white/80 p-2.5 dark:border-white/10 dark:bg-white/[0.03]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-medium text-slate-800 dark:text-white/90">
            {safety.summary}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {safety.level !== 'optimal' && (
              <button
                type="button"
                onClick={applySafeHardwareSettings}
                className="rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-amber-500"
              >
                Use Safe Hardware Profile ({safety.recommendedSegments} segs)
              </button>
            )}
            {paceMode === 'speed' &&
              Math.round(plan.totalDurationSec) !== durationSec && (
                <button
                  type="button"
                  onClick={syncDurationToCalculatedPlan}
                  className="rounded-md border border-indigo-400/50 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-200"
                >
                  Apply {Math.round(plan.totalDurationSec)}s to Duration
                </button>
              )}
          </div>
        </div>
        {safety.reasons.length > 0 && (
          <ul className="mt-1.5 list-disc pl-4 text-[11px] text-slate-600 dark:text-white/70">
            {safety.reasons.map((r, idx) => (
              <li key={idx}>{r}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-3 max-h-52 overflow-y-auto rounded-lg border border-slate-200 bg-white dark:border-white/10 dark:bg-black/20">
        <table className="w-full border-collapse text-left font-mono text-[11px]">
          <thead className="sticky top-0 bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-white/80">
            <tr>
              <th className="px-2.5 py-1.5">Part</th>
              <th className="px-2.5 py-1.5">Time Span</th>
              <th className="px-2.5 py-1.5">Duration</th>
              <th className="px-2.5 py-1.5">Scroll (px)</th>
              <th className="px-2.5 py-1.5">Frames / Est.</th>
              <th className="px-2.5 py-1.5">KF Snap</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-white/10">
            {plan.segments.map((seg) => (
              <tr key={seg.index} className="text-slate-800 dark:text-white/85">
                <td className="px-2.5 py-1.5 font-semibold">
                  #{seg.index}
                  <div className="font-sans text-[10px] font-normal text-slate-500 dark:text-white/55">
                    {seg.previewExcerpt}
                  </div>
                </td>
                <td className="px-2.5 py-1.5 whitespace-nowrap">
                  {formatSecondsClock(seg.startSec)} – {formatSecondsClock(seg.endSec)}
                </td>
                <td className="px-2.5 py-1.5 whitespace-nowrap font-semibold">
                  {seg.durationSec.toFixed(2)}s
                </td>
                <td className="px-2.5 py-1.5 whitespace-nowrap">
                  {seg.startScrollPx}–{seg.endScrollPx} ({seg.scrollDistancePx}px)
                </td>
                <td className="px-2.5 py-1.5 whitespace-nowrap">
                  {seg.frameCount}f · ~{seg.estimatedSizeMb}MB
                </td>
                <td className="px-2.5 py-1.5 whitespace-nowrap">
                  {seg.keyframeAlignedSec}s
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
