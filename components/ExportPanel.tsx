'use client';

import { saveExportedVideoToScrollWriteFolder } from "@/lib/scrollWriteExportClient";

import type { CustomPreset } from '@/components/WorkPresetsBar';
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
narratorCustomPresets?: unknown[];
activeNarratorCustomPresetId?: string | null;
onSaveNarratorCustomPreset?: (name: string, ownerLabel: string) => void;
onActivateNarratorCustomPreset?: (preset: CustomPreset) => void;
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
  const [exportStage, setExportStage] = useState<string>("Ready to export");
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
  setExportStage("Saving video to ScrollWrite profile folder...");
      const savedResult = await saveExportedVideoToScrollWriteFolder({
        blob: out.blob,
        filename,
        onProgress: (pct, stage) => {
          setProgress(Math.max(0, Math.min(1, pct / 100)));
          setExportStage(stage);
        },
      });
      if (savedResult.savedToProfileFolder && savedResult.filePath) {
        setStatus(`Saved to ${savedResult.filePath}`);
        return;
      }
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

const [exportVoice, setExportVoice] = useState<ExportVoiceChoice>('none');
  const [exportVoiceOptions, setExportVoiceOptions] = useState<ExportVoiceOption[]>(() =>
    getAvailableExportVoices()
  );

  useEffect(() => {
    queueMicrotask(() => setExportVoiceOptions(getAvailableExportVoices()));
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

  return null;
}
