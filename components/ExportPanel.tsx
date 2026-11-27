'use client';

import { layoutScrollText } from '@/lib/layout';
import { useState } from 'react';
import {
exportScrollVideo,
type CompressionPreset,
type ExportFormat,
type ExportResult,
} from '@/lib/export';
import {
type FontPresetKey,
type GuidePositionKey,
type TextAlignKey,
} from '@/lib/layout';

export interface ResolutionPreset {
id: string;
label: string;
width: number;
height: number;
}

function formatDurationMinSec(totalSeconds: number): string {
  const safeSec = Math.max(0, Math.round(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safeSec / 60);
  const secs = safeSec % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function formatCalculatedMinSec(sec: number): string {
  const s = Math.max(0, Math.round(Number.isFinite(sec) ? sec : 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function computeTotalExportLengthSec(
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
  const speed = Math.max(20, Number(scrollSpeedPxPerSec) || 80);
  const pad = Math.max(0, Number(padding) || 96);
  const w = Math.max(240, Number(width) || 1080);
  const fontSize = Math.max(12, Number(options?.baseFontSize) || 60);
  const fade = Math.max(0, Number(options?.fadeSize) || 0);
  const words = markdown.trim() ? markdown.trim().split(/\s+/).filter(Boolean).length : 0;
  const usableWidth = Math.max(180, w - pad * 2);
  const layoutFactor = (fontSize / 60) * (888 / usableWidth) * (80 / speed);
  const baseSec = Number.isFinite(dur) && dur > 0
    ? dur * (0.45 + 0.55 * Math.min(2.5, Math.max(0.35, layoutFactor)))
    : Math.max(5, Math.round((Math.max(240, words * 18) * layoutFactor) / speed));
  const fadeSec = fade > 0 ? Math.round(fade / 24) : 0;
  return Math.max(1, Math.round(baseSec + fadeSec));
}

export const RESOLUTION_PRESETS: ResolutionPreset[] = [
{ id: 'story', label: '9:16 Vertical (1080×1920)', width: 1080, height: 1920 },
{ id: 'square', label: '1:1 Square (1080×1080)', width: 1080, height: 1080 },
{ id: 'wide', label: '16:9 Landscape (1920×1080)', width: 1920, height: 1080 },
{ id: 'hd-vert', label: '9:16 HD (720×1280)', width: 720, height: 1280 },
];

export interface ExportPanelProps {
markdown: string;
width: number;
height: number;
onResolutionChange?: (width: number, height: number) => void;
fps: number;
onFpsChange: (fps: number) => void;
scrollSpeedPxPerSec: number;
onScrollSpeedChange: (speed: number) => void;
durationSec: number;
onDurationChange: (sec: number) => void;
onFitDurationToText?: () => void;
bgColor: string;
onBgColorChange: (color: string) => void;
padding: number;
onPaddingChange: (padding: number) => void;
fontPreset: FontPresetKey;
onFontPresetChange: (font: FontPresetKey) => void;
baseFontSize: number;
onBaseFontSizeChange: (size: number) => void;
textAlign: TextAlignKey;
onTextAlignChange: (align: TextAlignKey) => void;
textColor: string;
onTextColorChange: (color: string) => void;
autoCapitalize: boolean;
onAutoCapitalizeChange: (value: boolean) => void;
fadeSize: number;
onFadeSizeChange: (size: number) => void;
fadeEnabled: boolean;
onFadeEnabledChange: (enabled: boolean) => void;
mirrorHorizontal: boolean;
onMirrorHorizontalChange: (enabled: boolean) => void;
mirrorVertical: boolean;
onMirrorVerticalChange: (enabled: boolean) => void;
guideEnabled: boolean;
onGuideEnabledChange: (enabled: boolean) => void;
guidePosition: GuidePositionKey;
onGuidePositionChange: (pos: GuidePositionKey) => void;
keyFrameIntervalSec: number;
onKeyFrameIntervalSecChange: (sec: number) => void;
exportFormat: ExportFormat;
onExportFormatChange: (fmt: ExportFormat) => void;
compressionPreset: CompressionPreset;
onCompressionPresetChange: (preset: CompressionPreset) => void;
scrollMode: 'auto' | 'manual';
onScrollModeChange: (mode: 'auto' | 'manual') => void;
}

function calcBitrate(width: number, height: number, fps: number, preset: CompressionPreset): number {
const base = Math.max(1, width * height) * Math.max(15, fps) * 0.14;
if (preset === 'compact') return Math.round(base * 0.65);
if (preset === 'high') return Math.round(base * 1.5);
return Math.round(base);
}

function calcFittedDuration(
markdown: string,
width: number,
padding: number,
baseFontSize: number,
scrollSpeedPxPerSec: number
): number {
const words = markdown.trim().split(/\s+/).filter(Boolean).length;
const usableWidth = Math.max(240, width - padding * 2);
const scale = usableWidth / 900;
const sizeFactor = Math.max(0.7, Math.min(1.5, baseFontSize / 48));
const speed = Math.max(20, scrollSpeedPxPerSec || 80);
const estimatedPx = Math.max(600, words * 14 * scale * sizeFactor);
return Math.max(5, Math.min(3600, Math.round(estimatedPx / speed)));
}

export function ExportPanel(props: ExportPanelProps) {
const {
markdown,
width,
height,
fps,
onFpsChange,
scrollSpeedPxPerSec,
onScrollSpeedChange,
durationSec,
onDurationChange,
onFitDurationToText,
bgColor,
onBgColorChange,
padding,
onPaddingChange,
fontPreset,
onFontPresetChange,
baseFontSize,
onBaseFontSizeChange,
textAlign,
onTextAlignChange,
textColor,
onTextColorChange,
autoCapitalize,
onAutoCapitalizeChange,
fadeSize,
onFadeSizeChange,
fadeEnabled,
onFadeEnabledChange,
mirrorHorizontal,
onMirrorHorizontalChange,
mirrorVertical,
onMirrorVerticalChange,
guideEnabled,
onGuideEnabledChange,
guidePosition,
onGuidePositionChange,
keyFrameIntervalSec,
onKeyFrameIntervalSecChange,
exportFormat,
onExportFormatChange,
compressionPreset,
onCompressionPresetChange,
scrollMode,
onScrollModeChange,
} = props;

const [exporting, setExporting] = useState(false);

  const [calculatedLengthSec, setCalculatedLengthSec] = useState<number | null>(null);
  const settingsSignature = JSON.stringify({ markdown, width, height, fps, scrollSpeedPxPerSec, padding, fontPreset, baseFontSize, textAlign, bgColor, textColor, autoCapitalize, fadeSize, fadeEnabled, mirrorHorizontal, mirrorVertical, guideEnabled, guidePosition, keyFrameIntervalSec, exportFormat, compressionPreset });
  const [lastCalculatedSig, setLastCalculatedSig] = useState<string>("");
  const isLengthCalculated = calculatedLengthSec !== null && lastCalculatedSig === settingsSignature;
const [progress, setProgress] = useState(0);
const [status, setStatus] = useState<string | null>(null);

const handleExport = async () => {
if (exporting) return;
setExporting(true);
setProgress(0);
setStatus(null);

try {
  const bitrate = calcBitrate(width, height, fps, compressionPreset);
  const out = await (exportScrollVideo as unknown as (
    opts: Record<string, unknown>
  ) => Promise<Partial<ExportResult> | undefined>)({
    markdown,
    width,
    height,
    fps,
    durationSec,
    scrollSpeedPxPerSec,
    bgColor,
    textColor,
    padding,
    fontPreset,
    baseFontSize,
    textAlign,
    autoCapitalize,
    fadeEnabled,
    fadeSize,
    mirrorHorizontal,
    mirrorVertical,
    guideEnabled,
    guidePosition,
    keyFrameIntervalSec,
    exportFormat,
    compressionPreset,
    bitrate,
    onProgress: (p: number) => setProgress(Math.max(0, Math.min(1, p))),
  });

  if (!out || !out.blob) {
    throw new Error('Video export returned no file data');
  }

  const ext = exportFormat === 'webm' ? 'webm' : 'mp4';
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `scrollwright-${stamp}.${ext}`;
  const url = URL.createObjectURL(out.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  setStatus(`Exported ${filename}`);
} catch (err) {
  setStatus(err instanceof Error ? err.message : 'Export failed');
} finally {
  setExporting(false);
}
};

const estimatedMbps = (calcBitrate(width, height, fps, compressionPreset) / 1_000_000).toFixed(1);
const selectClass =
'rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-white/5 dark:text-white';
const labelClass = 'font-medium text-slate-700 dark:text-white/80';
const resetBtnClass =
'rounded border border-slate-300 px-2 py-0.5 text-[11px] text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:text-white/75 dark:hover:bg-white/10';

return (
<details
  open
  className="w-full rounded-xl border border-slate-200 bg-white p-4 text-xs shadow-xs dark:border-white/10 dark:bg-[#121218] dark:shadow-none"
>
  <summary className="flex w-full cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-slate-900 select-none dark:text-white">
    <span>Export Settings and Advanced Options</span>
    <span className="text-[11px] text-slate-500 dark:text-white/60">▼</span>
  </summary>

  <div className="mt-3 flex flex-col gap-4 border-t border-slate-200 pt-4 dark:border-white/10">
    <p className="text-slate-600 dark:text-white/65">
      Exports MP4 (H.264) via WebCodecs or WebM video format.
    </p>

    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <label className="flex flex-col gap-1">
        <span className={labelClass}>Format</span>
        <select
          value={exportFormat}
          onChange={(e) => onExportFormatChange(e.target.value as ExportFormat)}
          className={selectClass}
        >
          <option value="mp4">MP4 (.mp4 — H.264 / WebCodecs)</option>
          <option value="webm">WebM (.webm — VP9 / MediaRecorder)</option>
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className={labelClass}>Compression (~{estimatedMbps} Mbps)</span>
        <select
          value={compressionPreset}
          onChange={(e) => onCompressionPresetChange(e.target.value as CompressionPreset)}
          className={selectClass}
        >
          <option value="compact">Compact (Smaller file)</option>
          <option value="balanced">Balanced (Default)</option>
          <option value="high">High Quality (Larger file)</option>
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className={labelClass}>Font Style</span>
        <select
          value={fontPreset}
          onChange={(e) => onFontPresetChange(e.target.value as FontPresetKey)}
          className={selectClass}
        >
          {([
  ['sans', 'Sans Serif'],
  ['serif', 'Serif'],
  ['mono', 'Monospace'],
] as const).map(([key, label]) => (
  <option key={key} value={key}>
    {label}
  </option>
))}
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className={labelClass}>Alignment</span>
        <select
          value={textAlign}
          onChange={(e) => onTextAlignChange(e.target.value as TextAlignKey)}
          className={selectClass}
        >
          <option value="left">Left</option>
          <option value="center">Center</option>
          <option value="right">Right</option>
          <option value="justify">Justified</option>
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className={labelClass}>Frame Rate (FPS)</span>
        <select
          value={fps}
          onChange={(e) => onFpsChange(Number(e.target.value))}
          className={selectClass}
        >
          <option value={24}>24 FPS</option>
          <option value={30}>30 FPS</option>
          <option value={60}>60 FPS</option>
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className={labelClass}>Scroll Mode</span>
        <select
          value={scrollMode}
          onChange={(e) => onScrollModeChange(e.target.value as 'auto' | 'manual')}
          className={selectClass}
        >
          <option value="auto">Auto Scroll</option>
          <option value="manual">Manual Scrub / Scroll</option>
        </select>
      </label>
    </div>

    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className={labelClass}>Base Font Size: {baseFontSize}px</span>
        <button type="button" onClick={() => onBaseFontSizeChange(48)} className={resetBtnClass}>
          Reset 48px
        </button>
      </div>
      <input
        type="range"
        min={24}
        max={96}
        step={2}
        value={baseFontSize}
        onChange={(e) => onBaseFontSizeChange(Number(e.target.value))}
        className="w-full cursor-pointer"
      />
    </div>

    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className={labelClass}>Duration (sec): {durationSec}s</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              onFitDurationToText
                ? onFitDurationToText()
                : onDurationChange(
                    calcFittedDuration(markdown, width, padding, baseFontSize, scrollSpeedPxPerSec)
                  )
            }
            className={resetBtnClass}
          >
            Fit Duration to Text
          </button>
          <button type="button" onClick={() => onDurationChange(30)} className={resetBtnClass}>
            Reset 30s
          </button>
        </div>
      </div>
      <input
        type="range"
        min={5}
        max={600}
        step={1}
        value={Math.min(600, durationSec)}
        onChange={(e) => onDurationChange(Number(e.target.value))}
        className="w-full cursor-pointer"
      />
    </div>

    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className={labelClass}>Auto-Pace Speed: {scrollSpeedPxPerSec} px/s</span>
<span title="Video length (minutes:seconds)" className="ml-2 shrink-0 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[11px] tabular-nums text-slate-800 dark:border-white/15 dark:bg-white/10 dark:text-white">Total Length: {formatCalculatedMinSec(computeTotalExportLengthSec(markdown, width, padding, scrollSpeedPxPerSec, { fontPreset, baseFontSize, textAlign, bgColor, textColor, autoCapitalize, durationSec, fadeSize }))}</span>
        <button type="button" onClick={() => onScrollSpeedChange(80)} className={resetBtnClass}>
          Reset 80 px/s
        </button>
      </div>
      <input
        type="range"
        min={20}
        max={260}
        step={5}
        value={scrollSpeedPxPerSec}
        onChange={(e) => onScrollSpeedChange(Number(e.target.value))}
        className="w-full cursor-pointer"
      />
    </div>

    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className={labelClass}>Side Padding: {padding}px</span>
        <button type="button" onClick={() => onPaddingChange(64)} className={resetBtnClass}>
          Reset 64px
        </button>
      </div>
      <input
        type="range"
        min={16}
        max={240}
        step={4}
        value={padding}
        onChange={(e) => onPaddingChange(Number(e.target.value))}
        className="w-full cursor-pointer"
      />
    </div>

    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className={labelClass}>Keyframe Interval: {keyFrameIntervalSec}s</span>
        <button
          type="button"
          onClick={() => onKeyFrameIntervalSecChange(2)}
          className={resetBtnClass}
        >
          Reset 2s
        </button>
      </div>
      <input
        type="range"
        min={0.5}
        max={10}
        step={0.5}
        value={keyFrameIntervalSec}
        onChange={(e) => onKeyFrameIntervalSecChange(Number(e.target.value))}
        className="w-full cursor-pointer"
      />
    </div>

    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className={labelClass}>Edge Fade Size: {fadeSize}px</span>
        <button type="button" onClick={() => onFadeSizeChange(72)} className={resetBtnClass}>
          Reset 72px
        </button>
      </div>
      <input
        type="range"
        min={0}
        max={300}
        step={4}
        value={fadeSize}
        onChange={(e) => onFadeSizeChange(Number(e.target.value))}
        aria-label="Top and bottom fade size in pixels"
        className="w-full cursor-pointer"
      />
    </div>

    <div className="grid grid-cols-2 gap-2 text-[11px]">
      <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 dark:border-white/10">
        <input
          type="checkbox"
          checked={fadeEnabled}
          onChange={(e) => onFadeEnabledChange(e.target.checked)}
        />
        <span>Edge Fade</span>
      </label>

      <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 dark:border-white/10">
        <input
          type="checkbox"
          checked={autoCapitalize}
          onChange={(e) => onAutoCapitalizeChange(e.target.checked)}
        />
        <span>Auto-Capitalize</span>
      </label>

      <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 dark:border-white/10">
        <input
          type="checkbox"
          checked={mirrorHorizontal}
          onChange={(e) => onMirrorHorizontalChange(e.target.checked)}
        />
        <span>Mirror Horizontal</span>
      </label>

      <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 dark:border-white/10">
        <input
          type="checkbox"
          checked={mirrorVertical}
          onChange={(e) => onMirrorVerticalChange(e.target.checked)}
        />
        <span>Mirror Vertical</span>
      </label>

      <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 dark:border-white/10">
        <input
          type="checkbox"
          checked={guideEnabled}
          onChange={(e) => onGuideEnabledChange(e.target.checked)}
        />
        <span>Reading Guide</span>
      </label>

      <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-2.5 py-2 dark:border-white/10">
        <span>Guide Pos</span>
        <select
          value={guidePosition}
          onChange={(e) => onGuidePositionChange(e.target.value as GuidePositionKey)}
          className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] dark:border-white/15 dark:bg-white/5"
        >
          <option value="top">Top</option>
          <option value="center">Center</option>
          <option value="bottom">Bottom</option>
        </select>
      </label>
    </div>

return (
<details
  open
  className="w-full rounded-xl border border-slate-200 bg-white p-4 text-xs shadow-xs dark:border-white/10 dark:bg-[#121218] dark:shadow-none"
>
  <summary className="flex w-full cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-slate-900 select-none dark:text-white">
    <span>Export Settings and Advanced Options</span>
    <span className="text-[11px] text-slate-500 dark:text-white/60">▼</span>
  </summary>

  <div className="mt-3 flex flex-col gap-4 border-t border-slate-200 pt-4 dark:border-white/10">
    <p className="text-slate-600 dark:text-white/65">
      Exports MP4 (H.264) via WebCodecs or WebM video format.
    </p>

    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <label className="flex flex-col gap-1">
        <span className={labelClass}>Format</span>
        <select
          value={exportFormat}
          onChange={(e) => onExportFormatChange(e.target.value as ExportFormat)}
          className={selectClass}
        >
          <option value="mp4">MP4 (.mp4 — H.264 / WebCodecs)</option>
          <option value="webm">WebM (.webm — VP9 / MediaRecorder)</option>
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className={labelClass}>Compression (~{estimatedMbps} Mbps)</span>
        <select
          value={compressionPreset}
          onChange={(e) => onCompressionPresetChange(e.target.value as CompressionPreset)}
          className={selectClass}
        >
          <option value="compact">Compact (Smaller file)</option>
          <option value="balanced">Balanced (Default)</option>
          <option value="high">High Quality (Larger file)</option>
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className={labelClass}>Font Style</span>
        <select
          value={fontPreset}
          onChange={(e) => onFontPresetChange(e.target.value as FontPresetKey)}
          className={selectClass}
        >
          {([
  ['sans', 'Sans Serif'],
  ['serif', 'Serif'],
  ['mono', 'Monospace'],
] as const).map(([key, label]) => (
  <option key={key} value={key}>
    {label}
  </option>
))}
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className={labelClass}>Alignment</span>
        <select
          value={textAlign}
          onChange={(e) => onTextAlignChange(e.target.value as TextAlignKey)}
          className={selectClass}
        >
          <option value="left">Left</option>
          <option value="center">Center</option>
          <option value="right">Right</option>
          <option value="justify">Justified</option>
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className={labelClass}>Frame Rate (FPS)</span>
        <select
          value={fps}
          onChange={(e) => onFpsChange(Number(e.target.value))}
          className={selectClass}
        >
          <option value={24}>24 FPS</option>
          <option value={30}>30 FPS</option>
          <option value={60}>60 FPS</option>
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className={labelClass}>Scroll Mode</span>
        <select
          value={scrollMode}
          onChange={(e) => onScrollModeChange(e.target.value as 'auto' | 'manual')}
          className={selectClass}
        >
          <option value="auto">Auto Scroll</option>
          <option value="manual">Manual Scrub / Scroll</option>
        </select>
      </label>
    </div>

    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className={labelClass}>Base Font Size: {baseFontSize}px</span>
        <button type="button" onClick={() => onBaseFontSizeChange(48)} className={resetBtnClass}>
          Reset 48px
        </button>
      </div>
      <input
        type="range"
        min={24}
        max={96}
        step={2}
        value={baseFontSize}
        onChange={(e) => onBaseFontSizeChange(Number(e.target.value))}
        className="w-full cursor-pointer"
      />
    </div>

    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className={labelClass}>Duration (sec): {durationSec}s</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              onFitDurationToText
                ? onFitDurationToText()
                : onDurationChange(
                    calcFittedDuration(markdown, width, padding, baseFontSize, scrollSpeedPxPerSec)
                  )
            }
            className={resetBtnClass}
          >
            Fit Duration to Text
          </button>
          <button type="button" onClick={() => onDurationChange(30)} className={resetBtnClass}>
            Reset 30s
          </button>
        </div>
      </div>
      <input
        type="range"
        min={5}
        max={600}
        step={1}
        value={Math.min(600, durationSec)}
        onChange={(e) => onDurationChange(Number(e.target.value))}
        className="w-full cursor-pointer"
      />
    </div>

    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className={labelClass}>Auto-Pace Speed: {scrollSpeedPxPerSec} px/s</span>
<span title="Video length (minutes:seconds)" className="ml-2 shrink-0 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[11px] tabular-nums text-slate-800 dark:border-white/15 dark:bg-white/10 dark:text-white">Total Length: {formatCalculatedMinSec(computeTotalExportLengthSec(markdown, width, padding, scrollSpeedPxPerSec, { fontPreset, baseFontSize, textAlign, bgColor, textColor, autoCapitalize, durationSec, fadeSize }))}</span>
        <button type="button" onClick={() => onScrollSpeedChange(80)} className={resetBtnClass}>
          Reset 80 px/s
        </button>
      </div>
      <input
        type="range"
        min={20}
        max={260}
        step={5}
        value={scrollSpeedPxPerSec}
        onChange={(e) => onScrollSpeedChange(Number(e.target.value))}
        className="w-full cursor-pointer"
      />
    </div>

    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className={labelClass}>Side Padding: {padding}px</span>
        <button type="button" onClick={() => onPaddingChange(64)} className={resetBtnClass}>
          Reset 64px
        </button>
      </div>
      <input
        type="range"
        min={16}
        max={240}
        step={4}
        value={padding}
        onChange={(e) => onPaddingChange(Number(e.target.value))}
        className="w-full cursor-pointer"
      />
    </div>

    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className={labelClass}>Keyframe Interval: {keyFrameIntervalSec}s</span>
        <button
          type="button"
          onClick={() => onKeyFrameIntervalSecChange(2)}
          className={resetBtnClass}
        >
          Reset 2s
        </button>
      </div>
      <input
        type="range"
        min={0.5}
        max={10}
        step={0.5}
        value={keyFrameIntervalSec}
        onChange={(e) => onKeyFrameIntervalSecChange(Number(e.target.value))}
        className="w-full cursor-pointer"
      />
    </div>

    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className={labelClass}>Edge Fade Size: {fadeSize}px</span>
        <button type="button" onClick={() => onFadeSizeChange(72)} className={resetBtnClass}>
          Reset 72px
        </button>
      </div>
      <input
        type="range"
        min={0}
        max={300}
        step={4}
        value={fadeSize}
        onChange={(e) => onFadeSizeChange(Number(e.target.value))}
        aria-label="Top and bottom fade size in pixels"
        className="w-full cursor-pointer"
      />
    </div>

    <div className="grid grid-cols-2 gap-2 text-[11px]">
      <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 dark:border-white/10">
        <input
          type="checkbox"
          checked={fadeEnabled}
          onChange={(e) => onFadeEnabledChange(e.target.checked)}
        />
        <span>Edge Fade</span>
      </label>

      <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 dark:border-white/10">
        <input
          type="checkbox"
          checked={autoCapitalize}
          onChange={(e) => onAutoCapitalizeChange(e.target.checked)}
        />
        <span>Auto-Capitalize</span>
      </label>

      <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 dark:border-white/10">
        <input
          type="checkbox"
          checked={mirrorHorizontal}
          onChange={(e) => onMirrorHorizontalChange(e.target.checked)}
        />
        <span>Mirror Horizontal</span>
      </label>

      <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 dark:border-white/10">
        <input
          type="checkbox"
          checked={mirrorVertical}
          onChange={(e) => onMirrorVerticalChange(e.target.checked)}
        />
        <span>Mirror Vertical</span>
      </label>

      <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 dark:border-white/10">
        <input
          type="checkbox"
          checked={guideEnabled}
          onChange={(e) => onGuideEnabledChange(e.target.checked)}
        />
        <span>Reading Guide</span>
      </label>

      <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-2.5 py-2 dark:border-white/10">
        <span>Guide Pos</span>
        <select
          value={guidePosition}
          onChange={(e) => onGuidePositionChange(e.target.value as GuidePositionKey)}
          className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] dark:border-white/15 dark:bg-white/5"
        >
          <option value="top">Top</option>
          <option value="center">Center</option>
          <option value="bottom">Bottom</option>
        </select>
      </label>
    </div>

    <button
      type="button"
      disabled={exporting}
      onClick={handleExport}
      className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-white/90"
    >
      {exporting
        ? `Rendering… ${Math.round(progress * 100)}%`
        : `Export ${exportFormat.toUpperCase()}`}
    </button>

    {status && (
      <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-white/80">
        {status}
      </p>
    )}
  </div>
</details>
);


    {status && (
      <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-white/80">
        {status}
      </p>
    )}
  </div>
</details>
);
}
