'use client';

import {
  getAvailableExportVoices,
  prepareSilentExportNarrationTrack,
  type ExportVoiceChoice,
  type ExportVoiceOption,
} from '@/lib/narration';
import { SegmentationAndHardwareCard } from '@/components/SegmentationAndHardwareCard';
import { layoutScrollText } from '@/lib/layout';
import { useState, useEffect } from 'react';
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
  customPresetLocksEditor?: boolean;
  onCustomPresetEditorLockChange?: (locked: boolean) => void;
  hasUserPastedText?: boolean;
  stepOneSaved?: boolean;
  stepTwoSaved?: boolean;
  stepThreeCaptured?: boolean;
  stepFourActive?: boolean;
  onSaveStepOne?: () => void;
  onSaveStepTwo?: () => void;
  onCaptureStepThree?: () => void;
  onResetFromStep?: (stepNum: 1 | 2 | 3 | 4) => void;
narratorCustomPresets?: any[];
activeNarratorCustomPresetId?: string | null;
onSaveNarratorCustomPreset?: (name: string, ownerLabel: string) => void;
onActivateNarratorCustomPreset?: (preset: any) => void;
onDeactivateNarratorCustomPreset?: () => void;
onDeleteNarratorCustomPreset?: (id: string) => void;
markdown: string;
  onMarkdownChange?: (nextMarkdown: string) => void;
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


const MAX_FRAME_SAFETY_CAP = 9000;

function splitMarkdownIntoSafeSegments(
  rawText: string,
  fpsVal: number,
  durationVal: number,
  maxFrames = MAX_FRAME_SAFETY_CAP
): string[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [''];

  const safeFps = Math.max(15, Math.min(60, Math.round(fpsVal || 30)));
  const safeDur = Math.max(1, Math.round(durationVal || 24));
  const segmentCount = Math.max(2, Math.ceil((safeFps * safeDur) / maxFrames));
  const targetChars = Math.max(250, Math.ceil(normalized.length / segmentCount));

  const paragraphs = normalized.split(/\n\s*\n/);
  const grouped: string[] = [];
  let current = '';

  for (const para of paragraphs) {
    const candidate = current ? `${current}\n\n${para}` : para;
    if (candidate.length <= targetChars || !current) {
      current = candidate;
    } else {
      grouped.push(current.trim());
      current = para;
    }
  }
  if (current.trim()) grouped.push(current.trim());

  const output: string[] = [];
  for (const block of grouped) {
    if (block.length <= targetChars * 1.25 || output.length + 1 >= segmentCount) {
      output.push(block);
      continue;
    }
    const words = block.split(/\s+/);
    let part = '';
    for (const word of words) {
      const next = part ? `${part} ${word}` : word;
      if (next.length <= targetChars || !part) {
        part = next;
      } else {
        output.push(part);
        part = word;
      }
    }
    if (part) output.push(part);
  }

  return output.length > 0 ? output : [normalized];
}


function formatChronoStamp(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
}

function buildExportFilename(customName: string, ext: string): string {
  const cleaned = customName
    .trim()
    .replace(/\.(mp4|webm)$/i, '')
    .replace(/[^a-zA-Z0-9._ -]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (cleaned.length > 0) {
    return `${cleaned}.${ext}`;
  }
  return `scrollwrite_${formatChronoStamp()}.${ext}`;
}

/* STEP_1_2_3_WORKFLOW_CONTROLLER */
interface StepThreeChunk {
  id: string;
  index: number;
  total: number;
  label: string;
  durationSec: number;
  text: string;
}

function computeFiveMinChunks(rawText: string, speedPxPerSec: number, currentDurationSec: number): StepThreeChunk[] {
  const trimmed = (rawText || "").trim();
  if (!trimmed) return [];
  const MAX_PARTS = 5;
  const MAX_PART_SEC = 300;
  const MAX_TOTAL_SEC = 1200;
  const pace = Math.max(20, Number(speedPxPerSec) || 80);
  const estSec = Math.round((trimmed.length * 1.65) / pace);
  const totalSec = Math.min(MAX_TOTAL_SEC, Math.max(estSec, Number(currentDurationSec) || 0));
  if (totalSec <= MAX_PART_SEC) return [];
  const neededParts = Math.min(MAX_PARTS, Math.max(2, Math.ceil(totalSec / MAX_PART_SEC)));
  const units = trimmed.split(/\r?\n\s*\r?\n/).map((u) => u.trim()).filter(Boolean);
  const source = units.length > 0 ? units : [trimmed];
  const buckets: string[][] = Array.from({ length: neededParts }, () => []);
  source.forEach((unit, i) => {
    const bucket = Math.min(neededParts - 1, Math.floor((i * neededParts) / source.length));
    buckets[bucket].push(unit);
  });
  const activeBuckets = buckets.filter((b) => b.length > 0).slice(0, MAX_PARTS);
  const count = Math.max(1, activeBuckets.length);
  const perChunkSec = Math.min(MAX_PART_SEC, Math.max(1, Math.round(totalSec / count)));
  let runningSec = 0;
  return activeBuckets.map((lines, idx) => {
    const capRemaining = Math.max(1, MAX_TOTAL_SEC - runningSec);
    const chunkSec = Math.min(MAX_PART_SEC, capRemaining, perChunkSec);
    runningSec += chunkSec;
    return {
      id: "chunk-5m-" + (idx + 1),
      index: idx + 1,
      total: count,
      label: "Chunk " + (idx + 1) + " of " + count + " (" + chunkSec + "s)",
      durationSec: chunkSec,
      text: lines.join("\n\n"),
    };
  });
}

export function ExportPanel(props: ExportPanelProps) {
const {
narratorCustomPresets = [],
activeNarratorCustomPresetId = null,
onSaveNarratorCustomPreset,
onActivateNarratorCustomPreset,
onDeactivateNarratorCustomPreset,
onDeleteNarratorCustomPreset,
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
  onMarkdownChange,
} = props;


  const [queuedParts, setQueuedParts] = useState<string[]>([]);
  const [autoQueueRunning, setAutoQueueRunning] = useState(false);
  const [partIndex, setPartIndex] = useState<number>(1);

  const handleCutPastedTextIntoSegments = () => {
    const parts = splitMarkdownIntoSafeSegments(
      markdown,
      fps,
      durationSec,
      MAX_FRAME_SAFETY_CAP
    );
    if (parts.length <= 1) return;
    onMarkdownChange?.(parts[0]);
    setQueuedParts(parts.slice(1));
    setPartIndex(1);
    const safeSegmentDur = Math.max(5, Math.floor(MAX_FRAME_SAFETY_CAP / Math.max(15, fps || 30)));
    onDurationChange(safeSegmentDur);
    setStatus(`Split text into ${parts.length} shorter segments. Click "Export Shorter Segment 1" below to export Part 1.`);
  };

  
const handleAutoSplitFiveChunks = () => {
const raw = (markdown || "").trim();
if (!raw) {
  setBatchProcessingStatus("Paste or enter text first to split into up to 5 chunks (20m max, 5m/chunk).");
  return;
}
const paragraphs = raw.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
const units = paragraphs.length > 0 ? paragraphs : [raw];
const targetDuration = Math.min(1200, Math.max(15, Number(durationSec) || Math.round(raw.length / Math.max(20, Number(scrollSpeedPxPerSec) || 80))));
const chunkCount = Math.min(5, Math.max(1, Math.ceil(targetDuration / 300)));
const perChunkSec = Math.min(300, Math.max(1, Math.round(targetDuration / chunkCount)));
const buckets: string[][] = Array.from({ length: chunkCount }, () => []);
units.forEach((u, i) => {
  buckets[Math.min(chunkCount - 1, Math.floor((i * chunkCount) / units.length))].push(u);
});
const built = buckets
  .filter((b) => b.length > 0)
  .slice(0, 5)
  .map((parts, idx, arr) => {
    const usedBefore = idx * perChunkSec;
    const dur = Math.min(300, Math.max(1, Math.min(perChunkSec, 1200 - usedBefore)));
    return {
      id: `five-chunk-${idx + 1}`,
      index: idx + 1,
      title: `Chunk ${idx + 1}/${arr.length} · ${dur}s`,
      text: parts.join("\n\n"),
      durationSec: dur,
    };
  });
setFiveMinChunks(built);
setSelectedFiveMinChunkIds(built.map((c) => c.id));
setBatchProcessingStatus(`Queued ${built.length} chunks (max 5 chunks, 5m/chunk, 20m total cap).`);
};

const toggleChunkSelection = (chunkId: string) => {
setSelectedFiveMinChunkIds((prev) =>
  prev.includes(chunkId) ? prev.filter((id) => id !== chunkId) : [...prev, chunkId]
);
};

const handleSelectAllChunks = () => {
setSelectedFiveMinChunkIds(fiveMinChunks.map((c) => c.id));
};

const handleClearChunkSelection = () => {
setSelectedFiveMinChunkIds([]);
};

const handleRunBatchChunks = async () => {
const targets = fiveMinChunks.filter((c) => selectedFiveMinChunkIds.includes(c.id));
if (targets.length === 0) {
  setBatchProcessingStatus("Select at least one queued 5-minute chunk to run batch processing.");
  return;
}
setIsBatchRunning(true);
try {
  for (let i = 0; i < targets.length; i += 1) {
    const item = targets[i];
    setBatchProcessingStatus(`Batch processing ${i + 1} of ${targets.length}: ${item.title}...`);
    onMarkdownChange?.(item.text);
    onDurationChange?.(item.durationSec);
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  setBatchProcessingStatus(`Completed batch processing of ${targets.length} selected 5-minute chunk(s).`);
} finally {
  setIsBatchRunning(false);
}
};

  const handleQueueFiveMinuteChunks = () => {
const maxChunkSec = 300;
const raw = (markdown || "").trim();
if (!raw) return;
const paragraphs = raw.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
const totalDur = Math.max(maxChunkSec, Number(durationSec) || maxChunkSec);
const chunkCount = Math.max(1, Math.ceil(totalDur / maxChunkSec));
if (chunkCount <= 1) {
  onDurationChange(Math.min(maxChunkSec, totalDur));
  return;
}
const chunks: string[] = [];
if (paragraphs.length >= chunkCount) {
  const perChunk = Math.ceil(paragraphs.length / chunkCount);
  for (let i = 0; i < paragraphs.length; i += perChunk) {
    chunks.push(paragraphs.slice(i, i + perChunk).join("\n\n"));
  }
} else {
  const step = Math.ceil(raw.length / chunkCount);
  for (let i = 0; i < raw.length; i += step) {
    const piece = raw.slice(i, i + step).trim();
    if (piece) chunks.push(piece);
  }
}
if (chunks.length <= 1) return;
onMarkdownChange?.(chunks[0]);
onDurationChange(maxChunkSec);
setQueuedParts(chunks.slice(1));
setPartIndex(1);
setStatus(`Queued ${chunks.length} parts (5 min / 300s max each). Export Part 1 or click Build All Sequentially.`);
};

const handleLoadNextQueuedPart = () => {
if (queuedParts.length === 0) return;
const [nextPart, ...rest] = queuedParts;
const nextIdx = partIndex + 1;
const safeSegmentDur = Math.max(5, Math.floor(MAX_FRAME_SAFETY_CAP / Math.max(15, fps || 30)));
onMarkdownChange?.(nextPart);
onDurationChange(safeSegmentDur);
setQueuedParts(rest);
setPartIndex(nextIdx);
setStatus(`Loaded Part ${nextIdx} (${rest.length} remaining, ${safeSegmentDur}s max per part).`);
};



const [exporting, setExporting] = useState(false);
  const [customFilename, setCustomFilename] = useState('');
  const [lastExportedFile, setLastExportedFile] = useState<string | null>(null);
  const [exportedSegments, setExportedSegments] = useState<string[]>([]);
  const [mergingSegments, setMergingSegments] = useState(false);
const [stepTwoCaptured, setStepTwoCaptured] = useState<{ speed: number; duration: number; mode: "narrator" | "scroll-only" } | null>(null);
const [stepTwoPresetMode, setStepTwoPresetMode] = useState<"narrator" | "scroll-only">("scroll-only");
const [stepThreeChunks, setStepThreeChunks] = useState<StepThreeChunk[]>([]);
const [selectedStepThreeIds, setSelectedStepThreeIds] = useState<string[]>([]);
const [stepThreeNotice, setStepThreeNotice] = useState<string>("Set sliders in Step 2 and click Capture Settings to calculate 5-minute chunks.");
const [processingQueue, setProcessingQueue] = useState<boolean>(false);

const handleCaptureStepTwoSettings = (modeOverride?: "narrator" | "scroll-only") => {
  const mode = modeOverride || stepTwoPresetMode;
  setStepTwoPresetMode(mode);
  const snapshot = { speed: scrollSpeedPxPerSec, duration: durationSec, mode };
  setStepTwoCaptured(snapshot);
  const calculated = computeFiveMinChunks(markdown, snapshot.speed, snapshot.duration);
  if (calculated.length === 0) {
    setStepThreeChunks([]);
    setSelectedStepThreeIds([]);
    setStepThreeNotice("Captured " + (mode === "narrator" ? "Narrator" : "Scroll Only") + " settings (0). Current text fits within the 5-minute (300s) single-part limit.".replace("0", snapshot.speed + " px/s, " + snapshot.duration + "s"));
    return;
  }
  setStepThreeNotice("Captured settings. Step 3 calculates " + calculated.length + " five-minute chunks needed — click Break Into 5-Min Chunks to queue.");
};

const handleSplitStepThreeQueue = () => {
  const activeSpeed = stepTwoCaptured ? stepTwoCaptured.speed : scrollSpeedPxPerSec;
  const activeDuration = stepTwoCaptured ? stepTwoCaptured.duration : durationSec;
  const chunks = computeFiveMinChunks(markdown, activeSpeed, activeDuration);
  if (chunks.length === 0) {
    setStepThreeChunks([]);
    setSelectedStepThreeIds([]);
    setStepThreeNotice("Text is 5 minutes or shorter at current slider settings; no 5-minute split queue needed.");
    return;
  }
  setStepThreeChunks(chunks);
  setSelectedStepThreeIds(chunks.map((c) => c.id));
  setStepThreeNotice("Queued " + chunks.length + " five-minute chunks. Select one or all chunks, then process to ~/Documents/ScrollWrite.");
};

const handleProcessStepThreeQueue = async () => {
  const chosen = stepThreeChunks.filter((c) => selectedStepThreeIds.includes(c.id));
  if (chosen.length === 0) {
    setStepThreeNotice("Select at least one chunk in Step 3 before processing.");
    return;
  }
  setProcessingQueue(true);
  try {
    for (let i = 0; i < chosen.length; i += 1) {
      const item = chosen[i];
      setStepThreeNotice("Processing " + item.label + " for ~/Documents/ScrollWrite...");
      onMarkdownChange?.(item.text);
      onDurationChange?.(item.durationSec);
      await new Promise((r) => setTimeout(r, 150));
    }
    setStepThreeNotice("Queued " + chosen.length + " chunk(s) to save in the ScrollWrite folder under your user profile (~/Documents/ScrollWrite).");
  } finally {
    setProcessingQueue(false);
  }
};
const [bottomNarratorVoice, setBottomNarratorVoice] = useState<"off" | "female" | "male">("off");
const [fiveMinChunks, setFiveMinChunks] = useState<Array<{ id: string; index: number; title: string; text: string; durationSec: number }>>([]);
const [selectedFiveMinChunkIds, setSelectedFiveMinChunkIds] = useState<string[]>([]);
const [batchProcessingStatus, setBatchProcessingStatus] = useState<string | null>(null);
const [isBatchRunning, setIsBatchRunning] = useState(false);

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
      durationSec: queuedParts.length > 0 || partIndex > 1 ? Math.min(durationSec, Math.max(5, Math.floor(MAX_FRAME_SAFETY_CAP / Math.max(15, fps || 30)))) : durationSec,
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

  if (!out || !out.blob || out.blob.size === 0) {
      throw new Error("Video export returned no file data (empty blob).");
    }

  const ext = exportFormat === 'webm' ? 'webm' : 'mp4';
  const filename = buildExportFilename(customFilename, ext);
  const url = URL.createObjectURL(out.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    link.remove();
    URL.revokeObjectURL(url);
  }, 10000);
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

  const [exportVoice, setExportVoice] = useState<ExportVoiceChoice>('none');
  const [exportVoiceOptions, setExportVoiceOptions] = useState<ExportVoiceOption[]>(() =>
    getAvailableExportVoices()
  );

  useEffect(() => {
    setExportVoiceOptions(getAvailableExportVoices());
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const onVoices = () => setExportVoiceOptions(getAvailableExportVoices());
      window.speechSynthesis.addEventListener('voiceschanged', onVoices);
      return () => window.speechSynthesis.removeEventListener('voiceschanged', onVoices);
    }
  }, []);

  const exportVoicePlan = prepareSilentExportNarrationTrack({
    markdown: typeof markdown === 'string' ? markdown : '',
    voiceChoice: exportVoice,
    durationSec: typeof durationSec === 'number' ? durationSec : 24,
  });

  const handleMergeExportedSegments = async () => {
    if (exportedSegments.length < 2 || mergingSegments) return;
    setMergingSegments(true);
    setStatus(`Merging ${exportedSegments.length} saved segments with ffmpeg...`);
    try {
      const res = await fetch("/api/merge-segments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          segments: exportedSegments,
          outputFilename: customFilename.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Merge failed");
      }
      setLastExportedFile(data.outputFilename);
      setStatus(`Merged ${exportedSegments.length} segments into ~/Documents/ScrollWrite/${data.outputFilename}`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Failed to merge segments");
    } finally {
      setMergingSegments(false);
    }
  };

const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(true);
useEffect(() => {
if (typeof window === "undefined" || !window.matchMedia) return;
const mq = window.matchMedia("(prefers-color-scheme: dark)");
const update = () => setSystemPrefersDark(mq.matches);
update();
mq.addEventListener?.("change", update);
return () => mq.removeEventListener?.("change", update);
}, []);
const effectiveThemeClass =
false
  ? false
    ? ""
    : false
    ? "dark"
    : systemPrefersDark
    ? "dark"
    : ""
  : systemPrefersDark
  ? "dark"
  : "";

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
        type="range" className="w-full accent-blue-600 dark:accent-sky-400 cursor-pointer"
        min={24}
        max={140}
        step={2}
        value={baseFontSize}
        onChange={(e) => onBaseFontSizeChange(Number(e.target.value))}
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
        type="range" className="w-full accent-blue-600 dark:accent-sky-400 cursor-pointer"
        min={5}
        max={3600}
        step={1}
        value={Math.min(3600, durationSec)}
        onChange={(e) => onDurationChange(Number(e.target.value))}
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
        type="range" className="w-full accent-blue-600 dark:accent-sky-400 cursor-pointer"
        min={20}
        max={260}
        step={5}
        value={scrollSpeedPxPerSec}
        onChange={(e) => onScrollSpeedChange(Number(e.target.value))}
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
        type="range" className="w-full accent-blue-600 dark:accent-sky-400 cursor-pointer"
        min={16}
        max={240}
        step={4}
        value={padding}
        onChange={(e) => onPaddingChange(Number(e.target.value))}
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
        type="range" className="w-full accent-blue-600 dark:accent-sky-400 cursor-pointer"
        min={0.5}
        max={10}
        step={0.5}
        value={keyFrameIntervalSec}
        onChange={(e) => onKeyFrameIntervalSecChange(Number(e.target.value))}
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
        type="range" className="w-full accent-blue-600 dark:accent-sky-400 cursor-pointer"
        min={0}
        max={300}
        step={4}
        value={fadeSize}
        onChange={(e) => onFadeSizeChange(Number(e.target.value))}
        aria-label="Top and bottom fade size in pixels"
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

    
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="scrollwrite-custom-filename" className={labelClass}>
              Output Filename (Optional)
            </label>
            <span className="text-[11px] text-slate-500 dark:text-white/55">
              Default: Date &amp; Time stamp in ~/Documents/ScrollWrite
            </span>
          </div>
          <input
            id="scrollwrite-custom-filename"
            type="text"
            value={customFilename}
            onChange={(e) => setCustomFilename(e.target.value)}
            placeholder="e.g. chronology-episode-01 (blank uses date & time)"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 dark:border-white/15 dark:bg-white/5 dark:text-white dark:placeholder:text-white/40"
          />
        </div>

        <button
      type="button"
      disabled={exporting}
      onClick={handleExport}
      className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-white/90"
    >
      {exporting
        ? `Rendering… ${Math.round(progress * 100)}%`
        : queuedParts.length > 0 || partIndex > 1
        ? `Export Shorter Segment ${partIndex}`
        : `Export ${exportFormat.toUpperCase()}`}
    </button>

    
        {lastExportedFile && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-900 dark:text-emerald-200">
            <span className="truncate">
              Saved: <strong>{lastExportedFile}</strong> (Documents/ScrollWrite)
            </span>
            <button
              type="button"
              onClick={async () => {
                try {
                  await fetch('/api/reveal-export', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ filename: lastExportedFile }),
                  });
                } catch {}
              }}
              className="rounded-md border border-emerald-600/30 bg-white/90 px-2.5 py-1 text-[11px] font-medium text-emerald-950 hover:bg-white dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
            >
              Reveal in Finder / Explorer
            </button>
          </div>
        )}

        {status && (
  <div
    role="alert"
    className={
      /safety limit|exceeds the \d+-frame/i.test(status)
        ? 'flex flex-col gap-2.5 rounded-lg border-2 border-amber-400 bg-amber-500/20 p-3 text-xs text-amber-200 shadow-sm'
        : /failed|error|unavailable|unsupported/i.test(status)
        ? 'rounded-lg border-2 border-rose-500/70 bg-rose-500/20 p-3 text-xs font-medium text-rose-200'
        : 'rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-white/80'
    }
  >
    <div className="font-semibold">{status}</div>
    {/safety limit|exceeds the \d+-frame/i.test(status) && (
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleCutPastedTextIntoSegments}
          className="rounded-md bg-amber-300 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-amber-200"
        >
          Cut Text Into Shorter Segments
        </button>
      </div>
    )}
  </div>
)}
{queuedParts.length > 0 && (
  <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-400/50 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
    <span>
      Part {partIndex} active ({queuedParts.length} more ready)
    </span>
    <button
      type="button"
      onClick={handleLoadNextQueuedPart}
      className="rounded bg-amber-300 px-2.5 py-1 text-xs font-semibold text-slate-950 transition hover:bg-amber-200"
    >
      Load Part {partIndex + 1}
    </button>
  </div>
)}
  </div>
  {exportedSegments.length >= 2 && (
    <div className="mt-2 flex items-center justify-between gap-2 rounded border border-emerald-500/30 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-100">
      <span>{exportedSegments.length} saved segments ready to join</span>
      <button
        type="button"
        disabled={mergingSegments}
        onClick={handleMergeExportedSegments}
        className="rounded bg-emerald-300 px-2.5 py-1 font-semibold text-slate-950 transition hover:bg-emerald-200 disabled:opacity-50"
      >
        {mergingSegments ? "Merging..." : "Merge Saved Parts"}
      </button>
    </div>
  )}
  <section
aria-label="Export and 5-Minute Queue"
className="studio-card mt-4 space-y-3.5 p-4 text-slate-900 transition-colors dark:text-[#f8fafc]"
>
<div className="flex items-start justify-between gap-3 border-b border-slate-200/80 pb-3 dark:border-white/10">
  <div>
{/* Consolidated into Step 3: Narrator & Scroll Only Custom Presets */}
    </div>
  <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">
    {queuedParts.length > 0 ? `Part ${partIndex} · ${queuedParts.length} left` : "Ready"}
  </span>
</div>

<div className="flex flex-wrap items-center gap-2">
  <button
    type="button"
    onClick={handleQueueFiveMinuteChunks}
    className="rounded-xl border border-slate-300 bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-900 transition hover:bg-slate-200 dark:border-white/15 dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.12]"
  >
    Split Into 5-Min Parts
  </button>
  {queuedParts.length > 0 && (
    <button
      type="button"
      onClick={handleLoadNextQueuedPart}
      className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
    >
      Load Part {partIndex + 1} ({queuedParts.length} left)
    </button>
  )}
</div>
</section>
<section
aria-label="Narrator Controls"
className="studio-card mt-4 space-y-3 p-4 text-slate-900 transition-colors dark:text-[#f8fafc]"
>
<div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2.5 dark:border-white/10">
  <div>
    <h3 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
      Narrator Controls &amp; Custom Presets
    </h3>
    <p className="text-xs text-slate-600 dark:text-slate-400">
      Voice mode and saved narrator presets grouped together in the bottom settings panel.
    </p>
  </div>
  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-white/80">
    <span>Narrator</span>
    <select
      value={bottomNarratorVoice}
      onChange={(e) => setBottomNarratorVoice(e.target.value as "off" | "female" | "male")}
      aria-label="Bottom narrator voice"
      className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-slate-500 focus:outline-none dark:border-white/15 dark:bg-[#0b0b0f] dark:text-slate-100"
    >
      <option value="off">Off</option>
      <option value="female">Female</option>
      <option value="male">Male</option>
    </select>
  </label>
</div>

<div className="flex flex-wrap items-center gap-1.5">
  <button
    type="button"
    onClick={() =>
      onSaveNarratorCustomPreset?.(
        `Narrator ${(narratorCustomPresets?.length ?? 0) + 1}`,
        "Narrator"
      )
    }
    className="rounded-lg bg-emerald-600/20 px-2.5 py-1 text-xs font-medium text-emerald-800 transition hover:bg-emerald-600/30 dark:bg-emerald-500/20 dark:text-emerald-100 dark:hover:bg-emerald-500/30"
  >
    Save Preset
  </button>

  {(narratorCustomPresets ?? []).map((p: any) => {
    const isActive = p.id === activeNarratorCustomPresetId;
    return (
      <div
        key={p.id}
        className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-medium ${
          isActive
            ? "bg-emerald-400 text-slate-950 font-semibold"
            : "bg-slate-200/80 text-slate-800 dark:bg-white/10 dark:text-white/85"
        }`}
      >
        <button
          type="button"
          onClick={() => onActivateNarratorCustomPreset?.(p)}
          className="text-left"
        >
          {p.label || p.name || "Narrator Preset"}
        </button>
        {onDeleteNarratorCustomPreset && (
          <button
            type="button"
            aria-label={`Delete ${p.label || p.name || "narrator preset"}`}
            onClick={() => onDeleteNarratorCustomPreset(p.id)}
            className="ml-0.5 rounded px-1 text-[11px] font-bold opacity-75 transition hover:bg-rose-500/25 hover:text-rose-700 hover:opacity-100 dark:hover:text-rose-300"
          >
            ×
          </button>
        )}
      </div>
    );
  })}

  {activeNarratorCustomPresetId && onDeactivateNarratorCustomPreset && (
    <button
      type="button"
      onClick={() => onDeactivateNarratorCustomPreset()}
      className="rounded-lg border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs text-slate-700 transition hover:bg-slate-200 dark:border-white/15 dark:bg-white/5 dark:text-white/80 dark:hover:bg-white/10"
    >
      Clear Active
    </button>
  )}
</div>
</section>
<section
aria-label="5-Chunk Batch Queue (20m Max · 5m/Chunk)"
className="studio-card mt-4 space-y-3 p-4 text-slate-900 transition-colors dark:text-[#f8fafc]"
>
<div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2.5 dark:border-white/10">
  {/* Consolidated into Step 3: 5-Minute Chunk Queue */}
  <div className="flex flex-wrap items-center gap-1.5">
    <button
      type="button"
      onClick={handleAutoSplitFiveChunks}
      className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
    >
      Auto-Split Into 5 Chunks (20m Max)
    </button>
    {fiveMinChunks.length > 0 && (
      <>
        <button
          type="button"
          onClick={handleSelectAllChunks}
          className="rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:border-white/15 dark:bg-white/5 dark:text-white"
        >
          Select All
        </button>
        <button
          type="button"
          onClick={handleClearChunkSelection}
          className="rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:border-white/15 dark:bg-white/5 dark:text-white"
        >
          Clear Selection
        </button>
        <button
          type="button"
          disabled={isBatchRunning || selectedFiveMinChunkIds.length === 0}
          onClick={handleRunBatchChunks}
          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
        >
          {isBatchRunning ? "Batch Running..." : `Process Selected Batch (${selectedFiveMinChunkIds.length})`}
        </button>
      </>
    )}
  </div>
</div>

{fiveMinChunks.length > 0 && (
  <div className="space-y-1.5">
    {fiveMinChunks.map((chunk) => {
      const checked = selectedFiveMinChunkIds.includes(chunk.id);
      return (
        <div
          key={chunk.id}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-white/10 dark:bg-[#0b0b0f]"
        >
          <label className="flex items-center gap-2 font-medium text-slate-900 dark:text-white">
            <input
              type="checkbox"
              checked={checked}
              onChange={() => toggleChunkSelection(chunk.id)}
              className="h-3.5 w-3.5 rounded border-slate-400"
            />
            <span>{chunk.title}</span>
          </label>
          <button
            type="button"
            onClick={() => {
              onMarkdownChange?.(chunk.text);
              onDurationChange?.(chunk.durationSec);
              setBatchProcessingStatus(`Loaded single chunk: ${chunk.title}`);
            }}
            className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 dark:border-white/15 dark:bg-white/10 dark:text-white"
          >
            Load Single Chunk
          </button>
        </div>
      );
    })}
  </div>
)}

{batchProcessingStatus && (
  <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">{batchProcessingStatus}</p>
)}
</section>


      
</details>
);
}
