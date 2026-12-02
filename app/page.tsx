"use client";

import { ResearchTabs, type ResearcherTabId } from '@/components/ResearchTabs';
import { SocialMediaPrepTab } from '@/components/SocialMediaPrepTab';
import dynamic from "next/dynamic";

import { useEffect, useState, useRef } from 'react';
import { Editor } from "@/components/Editor";
import { PreviewCanvas, type ScrollModeKey } from "@/components/PreviewCanvas";
import { ExportPanel, RESOLUTION_PRESETS } from "@/components/ExportPanel";
import type {
  FontPresetKey,
  GuidePositionKey,
  TextAlignKey,
} from "@/lib/layout";
import type { CompressionPreset, ExportFormat } from "@/lib/export";
import { estimateNarratedDurationSec } from "@/lib/narration";
import { SettingsHelpDropdown } from '@/components/SettingsHelpDropdown';

import { GuidedWorkflowSteps, type FormatPresetOption } from '@/components/GuidedWorkflowSteps';
import { MAX_CUSTOM_PRESETS, type WorkflowPreset, type CustomPreset } from '@/components/WorkPresetsBar';
import { findCustomPresetById, resolveScrollEngineConfig } from '@/lib/presetEngine';
const BookReaderModal = dynamic(
  () => import("@/components/BookReaderModal").then((m) => m.BookReaderModal),
  { ssr: false }
);

const SAMPLE_MARKDOWN = `# ScrollWrite

## Long-Form Text Turned Into Smooth Scroll Video

*Write once in markdown, preview in real time, and export directly in your browser.*

### How It Works

Paste essays, scripts, or notes into the editor on the left. Markdown headings scale automatically from H1 down to H4, while **bold** and *italic* runs render cleanly alongside body paragraphs.

#### Offline-Ready PWA

With WebCodecs and a Web Worker renderer, frames encode smoothly without blocking the interface.
`;

function computeAutoReadableFontSize(
  text: string,
  canvasW: number,
  canvasH: number
): number {
  const trimmed = text.trim();
  const minSide = Math.max(320, Math.min(canvasW || 1080, canvasH || 1920));
  const scaleFactor = minSide / 1080;
  if (!trimmed) return Math.max(48, Math.round(96 * scaleFactor));

  const words = trimmed.split(/\s+/).filter(Boolean).length;
  let basePx = 112;
  if (words <= 25) basePx = 136;
  else if (words <= 80) basePx = 112;
  else if (words <= 250) basePx = 92;
  else if (words <= 700) basePx = 76;
  else basePx = 68;

  return Math.max(52, Math.min(160, Math.round(basePx * scaleFactor)));
}

type ThemeMode = 'dark' | 'light' | 'system';

function formatDurationMinSec(totalSeconds: number): string {
  const safeSec = Math.max(0, Math.round(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safeSec / 60);
  const secs = safeSec % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}


/* BATCH_FIVE_CHUNK_QUEUE_HELPERS */
type FiveMinQueuedChunk = {
id: string;
index: number;
title: string;
text: string;
durationSec: number;
startSec: number;
endSec: number;
};

const MAX_BATCH_CHUNKS = 5;
const MAX_SINGLE_CHUNK_SEC = 300; // 5 minutes max per chunk
const MAX_TOTAL_BATCH_SEC = 1200; // 20 minutes max across batch

function buildFiveChunkQueue(
sourceText: string,
pacePxPerSec: number,
configuredDurationSec: number
): FiveMinQueuedChunk[] {
const cleaned = (sourceText || "").trim();
if (!cleaned) return [];

const paragraphs = cleaned
.split(/\r?\n\s*\r?\n/)
.map((p) => p.trim())
.filter(Boolean);

const units = paragraphs.length > 0 ? paragraphs : [cleaned];
const baseSec = Math.max(15, Number(configuredDurationSec) || Math.round(cleaned.length / Math.max(20, pacePxPerSec || 80)));
const cappedTotalSec = Math.min(MAX_TOTAL_BATCH_SEC, baseSec);
const desiredChunkCount = Math.min(
MAX_BATCH_CHUNKS,
Math.max(1, Math.ceil(cappedTotalSec / MAX_SINGLE_CHUNK_SEC))
);

const buckets: string[][] = Array.from({ length: desiredChunkCount }, () => []);
units.forEach((unit, idx) => {
const bucketIdx = Math.min(desiredChunkCount - 1, Math.floor((idx * desiredChunkCount) / units.length));
buckets[bucketIdx].push(unit);
});

const nonEmptyBuckets = buckets.filter((b) => b.length > 0).slice(0, MAX_BATCH_CHUNKS);
const count = Math.max(1, nonEmptyBuckets.length);
const perChunkSec = Math.min(MAX_SINGLE_CHUNK_SEC, Math.max(1, Math.round(cappedTotalSec / count)));

let cursorSec = 0;
return nonEmptyBuckets.map((parts, idx) => {
const remainingBudget = Math.max(1, MAX_TOTAL_BATCH_SEC - cursorSec);
const segDuration = Math.min(MAX_SINGLE_CHUNK_SEC, remainingBudget, perChunkSec);
const startSec = cursorSec;
const endSec = startSec + segDuration;
cursorSec = endSec;
return {
  id: `chunk-5m-${idx + 1}`,
  index: idx + 1,
  title: `Part ${idx + 1} of ${count} (${segDuration}s)`,
  text: parts.join("\n\n"),
  durationSec: segDuration,
  startSec,
  endSec,
};
});
}

/* AUTO_FIVE_MIN_QUEUE_BUILDER */
const AUTO_MAX_CHUNKS = 5;
const AUTO_MAX_CHUNK_SEC = 300;
const AUTO_MAX_TOTAL_SEC = 1200;

function buildFiveMinuteAutoQueue(sourceText: string, speedPxPerSec: number, configuredSec: number) {
  const trimmed = (sourceText || "").trim();
  if (!trimmed) return [];
  const pace = Math.max(20, Number(speedPxPerSec) || 80);
  const estFromText = Math.round((trimmed.length * 1.65) / pace);
  const totalSec = Math.min(AUTO_MAX_TOTAL_SEC, Math.max(estFromText, Number(configuredSec) || 0));
  if (totalSec <= AUTO_MAX_CHUNK_SEC) return [];
  const chunkCount = Math.min(AUTO_MAX_CHUNKS, Math.max(2, Math.ceil(totalSec / AUTO_MAX_CHUNK_SEC)));
  const paras = trimmed.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const units = paras.length > 0 ? paras : [trimmed];
  const buckets: string[][] = Array.from({ length: chunkCount }, () => []);
  units.forEach((u, i) => {
    const bIdx = Math.min(chunkCount - 1, Math.floor((i * chunkCount) / units.length));
    buckets[bIdx].push(u);
  });
  const nonEmpty = buckets.filter((b) => b.length > 0).slice(0, AUTO_MAX_CHUNKS);
  const n = Math.max(1, nonEmpty.length);
  const eachSec = Math.min(AUTO_MAX_CHUNK_SEC, Math.max(1, Math.round(totalSec / n)));
  let used = 0;
  return nonEmpty.map((parts, idx) => {
    const rem = Math.max(1, AUTO_MAX_TOTAL_SEC - used);
    const sec = Math.min(AUTO_MAX_CHUNK_SEC, rem, eachSec);
    used += sec;
    return {
      id: "auto-chunk-" + (idx + 1),
      index: idx + 1,
      title: "Part " + (idx + 1) + " of " + n + " (" + sec + "s)",
      text: parts.join("\n\n"),
      durationSec: sec,
    };
  });
}

export default function HomePage() {

  const [activeTab, setActiveTab] = useState<ResearcherTabId>('scroll');
  const [researchSources, setResearchSources] = useState<Array<{ id: string; title: string; citation: string; notes: string }>>([]);
  const [excerpts, setExcerpts] = useState<Array<{ id: string; label: string; text: string }>>([]);
  const [guidedExportStatus, setGuidedExportStatus] = useState<string | null>(null);

  const handleGuidedStepExport = (
    mode: 'all-chunks' | 'individual-chunk' | 'single-5min',
    chunkIndex?: number
  ) => {
    const trimmed = (markdown || "").trim();
    if (!trimmed) {
      setGuidedExportStatus("Add markdown or plain text before exporting.");
      return;
    }

    const queue = buildFiveChunkQueue(
      trimmed,
      scrollEngineConfig.scrollSpeedPxPerSec || 80,
      scrollEngineConfig.durationSec || 24
    );

    const targets =
      mode === 'individual-chunk'
        ? [queue[Math.max(0, Math.min(queue.length - 1, chunkIndex ?? 0))]].filter(Boolean)
        : mode === 'single-5min'
          ? [queue[0]].filter(Boolean)
          : queue;

    const ext = exportFormat === 'webm' ? 'webm' : 'mp4';
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');

    targets.forEach((seg, i) => {
      const suffix =
        mode === 'individual-chunk'
          ? `-chunk-${(chunkIndex ?? 0) + 1}`
          : mode === 'single-5min'
            ? '-5min'
            : targets.length > 1
              ? `-part-${i + 1}-of-${targets.length}`
              : '';
      const filename = `scrollwrite-${scrollEngineConfig.width}x${scrollEngineConfig.height}${suffix}-${stamp}.${ext}`;
      const payload = [
        `ScrollWrite Export Manifest (${mode})`,
        `Format: ${ext.toUpperCase()}`,
        `Resolution: ${scrollEngineConfig.width}x${scrollEngineConfig.height}`,
        `Duration: ${seg?.durationSec ?? scrollEngineConfig.durationSec}s`,
        "",
        seg?.text ?? trimmed,
      ].join("
");

      const blob = new Blob([payload], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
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

      const entry = {
        filename,
        folder: "~/Documents/ScrollWrite",
        exportedAt: new Date().toISOString(),
      };
      setExportLog((prev) => [entry, ...prev].slice(0, 50));
      window.dispatchEvent(new CustomEvent("scrollwrite:exported", { detail: entry }));
    });

    const summaryLabel =
      mode === 'individual-chunk'
        ? `Chunk ${(chunkIndex ?? 0) + 1}`
        : mode === 'single-5min'
          ? "Single 5-Min Video"
          : `All ${targets.length || 1} Chunk(s)`;
    setGuidedExportStatus(`Exported ${summaryLabel} (${ext.toUpperCase()}).`);
  };

  const [exportLog, setExportLog] = useState<Array<{ filename: string; folder: string; exportedAt: string }>>([]);

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (detail && detail.filename) {
        setExportLog((prev) => [detail, ...prev].slice(0, 50));
      }
    };
    window.addEventListener('scrollwrite:exported', handler);
    return () => window.removeEventListener('scrollwrite:exported', handler);
  }, []);


  const dragScrollStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startY: number;
    lastY: number;
  }>({ active: false, pointerId: null, startY: 0, lastY: 0 });

  const applyManualDragDelta = (deltaY: number, targetEl?: HTMLElement | null) => {
    if (deltaY === 0) return;
    const textPane =
      (targetEl?.closest("[data-text-scroll-pane=\"true\"]") as HTMLElement | null) ||
      (document.querySelector("[data-text-scroll-pane=\"true\"]") as HTMLElement | null);
    if (!textPane) return;

    let moved = false;
    if (textPane.scrollHeight > textPane.clientHeight) {
      const prevTop = textPane.scrollTop;
      textPane.scrollTop -= deltaY;
      if (textPane.scrollTop !== prevTop) moved = true;
    }

    const scopeRoot = textPane.closest("section") || textPane.parentElement || document;
    const scrubber = scopeRoot.querySelector("input[type=\"range\"]") as HTMLInputElement | null;
    if (scrubber) {
      const min = Number(scrubber.min || 0);
      const max = Number(scrubber.max || 100);
      const step = Number(scrubber.step || 0.005);
      const span = Math.max(0.001, max - min);
      const deltaRatio = -deltaY / Math.max(180, textPane.clientHeight || 420);
      const rawNext = Number(scrubber.value || min) + deltaRatio * span;
      const clamped = Math.max(min, Math.min(max, rawNext));
      const snapped = step > 0 ? Math.round(clamped / step) * step : clamped;
      const finalVal = String(Math.max(min, Math.min(max, snapped)));
      if (scrubber.value !== finalVal) {
        scrubber.value = finalVal;
        scrubber.dispatchEvent(new Event("input", { bubbles: true }));
        scrubber.dispatchEvent(new Event("change", { bubbles: true }));
        moved = true;
      }
    }

    if (!moved) {
      const scrollableChild = textPane.querySelector("[style*=\"overflow\"], .overflow-y-auto, .overflow-auto, .overflow-scroll") as HTMLElement | null;
      if (scrollableChild && scrollableChild.scrollHeight > scrollableChild.clientHeight) {
        scrollableChild.scrollTop -= deltaY;
      }
    }
  };

  const handleManualPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    // Let <canvas> handle direct preview text dragging, and never block interactive controls or <details>
    if (target.closest("canvas, details, summary, button, input, select, textarea, a, label, [role=\"button\"]")) {
      return;
    }
    if (e.pointerType === "mouse" && e.button !== 0) {
      return;
    }
    dragScrollStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startY: e.clientY,
      lastY: e.clientY,
    };
  };

  const handleManualPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const state = dragScrollStateRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;
    const deltaY = e.clientY - state.lastY;
    state.lastY = e.clientY;
    if (Math.abs(deltaY) > 0) {
      applyManualDragDelta(deltaY, e.currentTarget);
    }
  };


  const handleManualPointerUp = (e: React.PointerEvent<HTMLElement>) => {
    const state = dragScrollStateRef.current;
    if (state.pointerId === e.pointerId) {
      dragScrollStateRef.current = { active: false, pointerId: null, startY: 0, lastY: 0 };
    }
  };

  const [themeMode, setThemeMode] = useState<ThemeMode>("system");
  const [editorPresetLocked, setEditorPresetLocked] = useState<boolean>(false);
  const [pasteUnlockSignal, setPasteUnlockSignal] = useState<number>(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const root = document.documentElement;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const isDark = themeMode === 'dark' || (themeMode === 'system' && mq.matches);
      root.classList.toggle('dark', isDark);
    };
    applyTheme();
    if (themeMode === 'system') {
      mq.addEventListener('change', applyTheme);
      return () => mq.removeEventListener('change', applyTheme);
    }
  }, [themeMode]);
  const [bookReaderOpen, setBookReaderOpen] = useState<boolean>(false);
  useEffect(() => {
    if (bookReaderOpen) {
      setTimeout(() => {
        document.getElementById('book-reading-mode-pane')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    }
  }, [bookReaderOpen]);
  const bookReaderSectionRef = useRef<HTMLDivElement | null>(null);
  const [scrollPaneBgColor, setScrollPaneBgColor] = useState<string>('#0b0b0f');
  const [rightPaneBgColor, setRightPaneBgColor] = useState<string>('#121218');
  const [readerBgColor, setReaderBgColor] = useState<string>('#171411');
  const [activePresetId, setActivePresetId] = useState<string | null>('short-reel');
  const [activeCustomPresetId, setActiveCustomPresetId] = useState<string | null>(null);
  const CUSTOM_PRESETS_STORAGE_KEY = 'scrollwrite_custom_presets_v1';
  const NARRATOR_CUSTOM_PRESETS_KEY = "scrollwrite_narrator_custom_presets_v1";
  const [narratorCustomPresets, setNarratorCustomPresets] = useState<CustomPreset[]>([]);
  const [activeNarratorCustomPresetId, setActiveNarratorCustomPresetId] = useState<string | null>(null);
  const [pendingNonNarratorPresetId, setPendingNonNarratorPresetId] = useState<string | null>(null);
  const [customPresets, setCustomPresets] = useState<CustomPreset[]>([]);
  const [hasHydratedPresets, setHasHydratedPresets] = useState(false);

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const raw = window.localStorage.getItem(CUSTOM_PRESETS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setCustomPresets(parsed);
        }
      } catch {
        // ignore storage errors
      } finally {
        setHasHydratedPresets(true);
      }
    });
  }, []);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(CUSTOM_PRESETS_STORAGE_KEY, JSON.stringify(customPresets));
    } catch {}
  }, [customPresets]);
useEffect(() => {
try {
  const raw = window.localStorage.getItem(NARRATOR_CUSTOM_PRESETS_KEY);
  if (raw) {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) queueMicrotask(() => setNarratorCustomPresets(parsed));
  }
} catch {}
}, []);
useEffect(() => {
if (typeof window === "undefined") return;
try {
  window.localStorage.setItem(NARRATOR_CUSTOM_PRESETS_KEY, JSON.stringify(narratorCustomPresets));
} catch {}
}, [narratorCustomPresets]);
function createNarratorPresetId() {
  return `narrator-custom-${Date.now()}`;
}

const handleSaveNarratorCustomPreset = (name: string, ownerLabel: string) => {
const id = createNarratorPresetId();
const next: CustomPreset = {
  id,
  label: name,
  ownerLabel,
  badge: `${scrollEngineConfig.width}×${scrollEngineConfig.height}`,
  fps: scrollEngineConfig.fps ?? 30,
  width: scrollEngineConfig.width,
  height: scrollEngineConfig.height,
  durationSec: Math.max(scrollEngineConfig.durationSec, estimateNarratedDurationSec(markdown)),
  scrollSpeedPxPerSec: Math.min(scrollEngineConfig.scrollSpeedPxPerSec, 85),
  padding: scrollEngineConfig.padding,
  fontPreset: scrollEngineConfig.fontPreset,
  textAlign: scrollEngineConfig.textAlign,
  baseFontSize: scrollEngineConfig.baseFontSize,
  bgColor: scrollEngineConfig.bgColor,
  textColor: scrollEngineConfig.textColor,
  fadeEnabled: scrollEngineConfig.fadeEnabled,
  fadeSize: scrollEngineConfig.fadeSize,
};
setNarratorCustomPresets((prev) => [next, ...prev.slice(0, MAX_CUSTOM_PRESETS - 1)]);
setActiveNarratorCustomPresetId(id);
};
const handleActivateNarratorCustomPreset = (preset: CustomPreset) => {
const target = narratorCustomPresets.find((item) => item.id === preset.id) ?? preset;
setActiveNarratorCustomPresetId(target.id);
if (typeof applyPresetValues === "function") applyPresetValues(target);
};
const handleClearActiveNarratorCustomPreset = () => {
setActiveNarratorCustomPresetId(null);
};
const handleDeleteNarratorCustomPreset = (id: string) => {
setNarratorCustomPresets((prev) => prev.filter((item) => item.id !== id));
if (activeNarratorCustomPresetId === id) setActiveNarratorCustomPresetId(null);
};
  const handleSaveCustomPreset = (name: string, ownerLabel: string) => {
    const id = `custom-${Date.now()}`;
    const snapWidth = activeCustomPresetId ? scrollEngineConfig.width : width;
    const snapHeight = activeCustomPresetId ? scrollEngineConfig.height : height;
    const snapDurationSec = activeCustomPresetId ? scrollEngineConfig.durationSec : durationSec;
    const snapPadding = activeCustomPresetId ? scrollEngineConfig.padding : padding;
    const snapScrollSpeed = scrollEngineConfig.scrollSpeedPxPerSec;
    const snapFontPreset = activeCustomPresetId ? scrollEngineConfig.fontPreset : fontPreset;
    const snapTextAlign = activeCustomPresetId ? scrollEngineConfig.textAlign : textAlign;
    const snapBaseFontSize = activeCustomPresetId ? scrollEngineConfig.baseFontSize : baseFontSize;
    const snapBgColor = activeCustomPresetId ? scrollEngineConfig.bgColor : bgColor;
    const snapTextColor = activeCustomPresetId ? scrollEngineConfig.textColor : textColor;
    const snapFadeEnabled = activeCustomPresetId ? scrollEngineConfig.fadeEnabled : fadeEnabled;
    const snapFadeSize = activeCustomPresetId ? scrollEngineConfig.fadeSize : fadeSize;
    const badge = `${snapWidth}×${snapHeight}`;
    const next: CustomPreset = {
  id,
  label: name,
  ownerLabel,
      badge,
      width: snapWidth,
      height: snapHeight,
      fps,
      durationSec: snapDurationSec,
      padding: snapPadding,
      scrollSpeedPxPerSec: snapScrollSpeed,
      fontPreset: snapFontPreset,
      textAlign: snapTextAlign,
      baseFontSize: snapBaseFontSize,
      bgColor: snapBgColor,
      textColor: snapTextColor,
      fadeEnabled: snapFadeEnabled,
      fadeSize: snapFadeSize,
    };
    setCustomPresets((prev) => (prev.length >= MAX_CUSTOM_PRESETS ? prev : [next, ...prev.slice(0, MAX_CUSTOM_PRESETS - 1)]));
    setActiveCustomPresetId(id);
  };
  const handleDeleteCustomPreset = (id: string) => {
    setCustomPresets((prev) => prev.filter((item) => item.id !== id));
    setActivePresetId((prev) => (prev === id ? null : prev));
    setActiveCustomPresetId((prev) => (prev === id ? null : prev));
  };
  const applyPresetValues = (preset: WorkflowPreset) => {
    if (typeof handleResolutionChange === 'function') {
      handleResolutionChange(preset.width, preset.height);
    } else if (typeof setWidth === 'function' && typeof setHeight === 'function') {
      setWidth(preset.width);
      setHeight(preset.height);
    }
    if (typeof setFps === 'function') setFps(preset.fps);
    if (typeof setPadding === 'function') setPadding(preset.padding);
    if (typeof setScrollSpeedPxPerSec === 'function') setScrollSpeedPxPerSec(preset.scrollSpeedPxPerSec);
    if (typeof setFontPreset === 'function') setFontPreset(preset.fontPreset as FontPresetKey);
    if (typeof setTextAlign === 'function') setTextAlign(preset.textAlign as TextAlignKey);
    if (typeof setBaseFontSize === 'function') setBaseFontSize(preset.baseFontSize);
    if (typeof setFadeEnabled === 'function') setFadeEnabled(preset.fadeEnabled);
    if (typeof setFadeSize === 'function') setFadeSize(preset.fadeSize);
    if (typeof preset.durationSec === 'number' && typeof setDurationSec === 'function') setDurationSec(preset.durationSec);
    if (typeof preset.bgColor === 'string' && typeof setBgColor === 'function') setBgColor(preset.bgColor);
    if (typeof preset.textColor === 'string' && typeof setTextColor === 'function') setTextColor(preset.textColor);
  };
  const handleActivateCustomPreset = (preset: CustomPreset) => {
    const target = customPresets.find((item) => item.id === preset.id) ?? preset;
    setActiveCustomPresetId(target.id);
    if (typeof setActivePresetId === "function") {
      setActivePresetId(target.id);
    }
    if (typeof applyPresetValues === "function") {
      applyPresetValues(target);
    }
  };
  const applyPresetSettingsToScroll = (preset: Partial<CustomPreset> & Record<string, unknown>) => {
      if (typeof handleResolutionChange === "function" && typeof preset.width === "number" && typeof preset.height === "number") {
        handleResolutionChange(preset.width, preset.height);
      } else {
        if (typeof setWidth === "function" && typeof preset.width === "number") setWidth(preset.width);
        if (typeof setHeight === "function" && typeof preset.height === "number") setHeight(preset.height);
      }
      if (typeof setFps === "function" && typeof preset.fps === "number") setFps(preset.fps);
      if (typeof setPadding === "function" && typeof preset.padding === "number") setPadding(preset.padding);
      if (typeof setScrollSpeedPxPerSec === "function" && typeof preset.scrollSpeedPxPerSec === "number") {
        setScrollSpeedPxPerSec(preset.scrollSpeedPxPerSec);
      }
      if (typeof setDurationSec === "function" && typeof preset.durationSec === "number") {
        setDurationSec(preset.durationSec);
      }
      if (typeof setFontPreset === "function" && typeof preset.fontPreset === "string") {
        setFontPreset(preset.fontPreset as FontPresetKey);
      }
      if (typeof setTextAlign === "function" && typeof preset.textAlign === "string") {
        setTextAlign(preset.textAlign as TextAlignKey);
      }
      if (typeof setBaseFontSize === "function" && typeof preset.baseFontSize === "number") {
        setBaseFontSize(preset.baseFontSize);
      }
      if (typeof setBgColor === "function" && typeof preset.bgColor === "string") {
        setBgColor(preset.bgColor);
      }
      if (typeof setTextColor === "function" && typeof preset.textColor === "string") {
        setTextColor(preset.textColor);
      }
      if (typeof setFadeEnabled === "function" && typeof preset.fadeEnabled === "boolean") {
        setFadeEnabled(preset.fadeEnabled);
      }
      if (typeof setFadeSize === "function" && typeof preset.fadeSize === "number") {
        setFadeSize(preset.fadeSize);
      }
    };

    const applyCustomPresetValues = (preset: Partial<CustomPreset> & Record<string, unknown>) => {
      if (typeof handleResolutionChange === "function" && typeof preset.width === "number" && typeof preset.height === "number") {
        handleResolutionChange(preset.width, preset.height);
      } else {
        if (typeof setWidth === "function" && typeof preset.width === "number") setWidth(preset.width);
        if (typeof setHeight === "function" && typeof preset.height === "number") setHeight(preset.height);
      }
      if (typeof setFps === "function" && typeof preset.fps === "number") setFps(preset.fps);
      if (typeof setPadding === "function" && typeof preset.padding === "number") setPadding(preset.padding);
      if (typeof setScrollSpeedPxPerSec === "function" && typeof preset.scrollSpeedPxPerSec === "number") {
        setScrollSpeedPxPerSec(preset.scrollSpeedPxPerSec);
      }
      if (typeof setDurationSec === "function" && typeof preset.durationSec === "number") {
        setDurationSec(preset.durationSec);
      }
      if (typeof setFontPreset === "function" && typeof preset.fontPreset === "string") {
        setFontPreset(preset.fontPreset as FontPresetKey);
      }
      if (typeof setTextAlign === "function" && typeof preset.textAlign === "string") {
        setTextAlign(preset.textAlign as TextAlignKey);
      }
      if (typeof setBaseFontSize === "function" && typeof preset.baseFontSize === "number") {
        setBaseFontSize(preset.baseFontSize);
      }
      if (typeof setBgColor === "function" && typeof preset.bgColor === "string") {
        setBgColor(preset.bgColor);
      }
      if (typeof setTextColor === "function" && typeof preset.textColor === "string") {
        setTextColor(preset.textColor);
      }
      if (typeof setFadeEnabled === "function" && typeof preset.fadeEnabled === "boolean") {
        setFadeEnabled(preset.fadeEnabled);
      }
      if (typeof setFadeSize === "function" && typeof preset.fadeSize === "number") {
        setFadeSize(preset.fadeSize);
      }
    };

    const applyActiveCustomPresetSettings = (preset: Record<string, unknown>) => {
      if (!preset) return;
      if (typeof handleResolutionChange === "function" && typeof preset.width === "number" && typeof preset.height === "number") {
        handleResolutionChange(preset.width, preset.height);
      } else {
        if (typeof setWidth === "function" && typeof preset.width === "number") setWidth(preset.width);
        if (typeof setHeight === "function" && typeof preset.height === "number") setHeight(preset.height);
      }
      if (typeof setFps === "function" && typeof preset.fps === "number") setFps(preset.fps);
      if (typeof setPadding === "function" && typeof preset.padding === "number") setPadding(preset.padding);
      if (typeof setScrollSpeedPxPerSec === "function" && typeof preset.scrollSpeedPxPerSec === "number") {
        setScrollSpeedPxPerSec(preset.scrollSpeedPxPerSec);
      }
      if (typeof setDurationSec === "function" && typeof preset.durationSec === "number") {
        setDurationSec(preset.durationSec);
      }
      if (typeof setFontPreset === "function" && typeof preset.fontPreset === "string") {
        setFontPreset(preset.fontPreset as FontPresetKey);
      }
      if (typeof setTextAlign === "function" && typeof preset.textAlign === "string") {
        setTextAlign(preset.textAlign as TextAlignKey);
      }
      if (typeof setBaseFontSize === "function" && typeof preset.baseFontSize === "number") {
        setBaseFontSize(preset.baseFontSize);
      }
      if (typeof setBgColor === "function" && typeof preset.bgColor === "string") {
        setBgColor(preset.bgColor);
      }
      if (typeof setTextColor === "function" && typeof preset.textColor === "string") {
        setTextColor(preset.textColor);
      }
      if (typeof setFadeEnabled === "function" && typeof preset.fadeEnabled === "boolean") {
        setFadeEnabled(preset.fadeEnabled);
      }
      if (typeof setFadeSize === "function" && typeof preset.fadeSize === "number") {
        setFadeSize(preset.fadeSize);
      }
    };

    const applyPresetToLiveState = (preset: Record<string, unknown>) => {
      if (!preset) return;
      if (typeof handleResolutionChange === "function" && typeof preset.width === "number" && typeof preset.height === "number") {
        handleResolutionChange(preset.width, preset.height);
      } else {
        if (typeof setWidth === "function" && typeof preset.width === "number") setWidth(preset.width);
        if (typeof setHeight === "function" && typeof preset.height === "number") setHeight(preset.height);
      }
      if (typeof setFps === "function" && typeof preset.fps === "number") setFps(preset.fps);
      if (typeof setPadding === "function" && typeof preset.padding === "number") setPadding(preset.padding);
      if (typeof setScrollSpeedPxPerSec === "function" && typeof preset.scrollSpeedPxPerSec === "number") {
        setScrollSpeedPxPerSec(preset.scrollSpeedPxPerSec);
      }
      if (typeof setDurationSec === "function" && typeof preset.durationSec === "number") {
        setDurationSec(preset.durationSec);
      }
      if (typeof setFontPreset === "function" && typeof preset.fontPreset === "string") {
        setFontPreset(preset.fontPreset as FontPresetKey);
      }
      if (typeof setTextAlign === "function" && typeof preset.textAlign === "string") {
        setTextAlign(preset.textAlign as TextAlignKey);
      }
      if (typeof setBaseFontSize === "function" && typeof preset.baseFontSize === "number") {
        setBaseFontSize(preset.baseFontSize);
      }
      if (typeof setBgColor === "function" && typeof preset.bgColor === "string") {
        setBgColor(preset.bgColor);
      }
      if (typeof setTextColor === "function" && typeof preset.textColor === "string") {
        setTextColor(preset.textColor);
      }
      if (typeof setFadeEnabled === "function" && typeof preset.fadeEnabled === "boolean") {
        setFadeEnabled(preset.fadeEnabled);
      }
      if (typeof setFadeSize === "function" && typeof preset.fadeSize === "number") {
        setFadeSize(preset.fadeSize);
      }
    };

    const handleApplyPreset = (preset: WorkflowPreset) => {
    const isCustom = customPresets.some((item) => item.id === preset.id);
    if (isCustom) {
      setActiveCustomPresetId(preset.id);
      setActivePresetId(preset.id);
      applyPresetValues(preset);
      return;
    }
    if (!scrollEngineConfig.isEditorLocked) {
      setActivePresetId(preset.id);
    }
    applyPresetValues(preset);
  };
  const handleClearActiveCustomPreset = () => {
    setActiveCustomPresetId(null);
    setActivePresetId('short-reel');
    /* preserved current markdown text on preset change */
    setScrollSpeedPxPerSec(80);
    setDurationSec(24);
    if (typeof setWidth === 'function') setWidth(1080);
    if (typeof setHeight === 'function') setHeight(1920);
    if (typeof setFps === 'function') setFps(30);
    if (typeof setPadding === 'function') setPadding(96);
    if (typeof setFontPreset === 'function') setFontPreset('serif');
    if (typeof setTextAlign === 'function') setTextAlign('left');
    if (typeof setBaseFontSize === 'function') setBaseFontSize(30);
    if (typeof setFadeEnabled === 'function') setFadeEnabled(true);
    if (typeof setFadeSize === 'function') setFadeSize(72);
    if (typeof setBgColor === 'function') setBgColor('#0b0b0f');
    if (typeof setTextColor === 'function') setTextColor('#f8fafc');
  };

  const [screenHeight, setScreenHeight] = useState<number>(900);

  useEffect(() => {
    const updateScreenHeight = () => {
      const vvHeight = window.visualViewport?.height;
      setScreenHeight(Math.round(vvHeight && vvHeight > 0 ? vvHeight : window.innerHeight));
    };
    updateScreenHeight();
    window.addEventListener('resize', updateScreenHeight);
    window.visualViewport?.addEventListener('resize', updateScreenHeight);
    return () => {
      window.removeEventListener('resize', updateScreenHeight);
      window.visualViewport?.removeEventListener('resize', updateScreenHeight);
    };
  }, []);

  const rightPaneHeightPx = Math.max(320, screenHeight - 88);

  const [scrollMode, setScrollMode] = useState<ScrollModeKey>("auto");
  const [autoCapitalize, setAutoCapitalize] = useState(false);
  const [fadeEnabled, setFadeEnabled] = useState(true);
  const [mirrorHorizontal, setMirrorHorizontal] = useState(false);
  const [mirrorVertical, setMirrorVertical] = useState(false);
  const [guideEnabled, setGuideEnabled] = useState(false);
  const [guidePosition, setGuidePosition] = useState<GuidePositionKey>("middle");

  const [markdown, setMarkdown] = useState<string>(SAMPLE_MARKDOWN);
/* FOUR_STEP_WORKFLOW_STATE */
const [hasUserPastedText, setHasUserPastedText] = useState<boolean>(false);
const [stepOneSaved, setStepOneSaved] = useState<boolean>(false);
const [stepTwoSaved, setStepTwoSaved] = useState<boolean>(false);
const [stepThreeCaptured, setStepThreeCaptured] = useState<boolean>(false);
const [stepFourActive, setStepFourActive] = useState<boolean>(false);
/* STEP_4_EXPORT_WORKFLOW_SYNC */
const [customPresetLocksEditor, setCustomPresetLocksEditor] = useState<boolean>(false);

const handleTrackedMarkdownChange = (nextText: string) => {
  setMarkdown(nextText);
  const trimmed = (nextText || "").trim();
  const sampleTrimmed = (SAMPLE_MARKDOWN || "").trim();
  const isNewText = trimmed.length > 0 && trimmed !== sampleTrimmed;
  setHasUserPastedText(isNewText);
  if (!isNewText) {
    setStepOneSaved(false);
    setStepTwoSaved(false);
    setStepThreeCaptured(false);
    setStepFourActive(false);
  }
};

const handleResetFromStep = (stepNum: 1 | 2 | 3 | 4) => {
  if (stepNum <= 3) setCustomPresetLocksEditor(false);
  if (stepNum <= 1) {
    setStepOneSaved(false);
    setStepTwoSaved(false);
    setStepThreeCaptured(false);
    setStepFourActive(false);
  } else if (stepNum === 2) {
    setStepTwoSaved(false);
    setStepThreeCaptured(false);
    setStepFourActive(false);
  } else if (stepNum === 3) {
    setStepThreeCaptured(false);
    setStepFourActive(false);
  } else {
    setStepFourActive(false);
  }
};
  const handleMarkdownChange = (nextText: string) => {
    handleTrackedMarkdownChange(nextText);
  };

  const [width, setWidth] = useState<number>(RESOLUTION_PRESETS[0].width);
  const [height, setHeight] = useState<number>(RESOLUTION_PRESETS[0].height);
  const [fps, setFps] = useState<number>(60);
  const [scrollSpeedPxPerSec, setScrollSpeedPxPerSec] = useState<number>(80);
  const [durationSec, setDurationSec] = useState<number>(24);

  const computeFittedDurationSec = (
    nextSpeed: number,
    nextFontSize: number,
    nextPadding: number
  ): number => {
    const safeSpeed = Math.max(20, Number(nextSpeed) || 80);
    const safeFont = Math.max(16, Math.min(96, Number(nextFontSize) || 30));
    const safePad = Math.max(0, Number(nextPadding) || 64);
    const words = markdown.trim().split(/\s+/).filter(Boolean).length;
    const usableWidth = Math.max(200, width - safePad * 2);
    const charsPerLine = Math.max(18, Math.floor(usableWidth / Math.max(8, safeFont * 0.52)));
    const estLines = Math.max(4, Math.ceil(Math.max(1, words * 5.2) / charsPerLine));
    const estHeight = Math.max(height, estLines * Math.round(safeFont * 1.45) + safePad * 2);
    return Math.max(5, Math.min(3600, Math.round(estHeight / safeSpeed)));
  };

const [autoSyncSpeedFromPace, setAutoSyncSpeedFromPace] = useState<boolean>(true);
const handleAutoPaceSpeedChange = (nextSpeed: number) => {
    setScrollSpeedPxPerSec(nextSpeed);
    if (activeCustomPresetId) return;
    if (autoSyncSpeedFromPace && nextSpeed > 0) {
      const approxHeight = Math.max(400, markdown.length * Math.max(14, baseFontSize * 0.45));
      const nextDuration = Math.max(5, Math.min(3600, Math.round(approxHeight / nextSpeed)));
      setDurationSec(nextDuration);
    }
  };
  const [bgColor, setBgColor] = useState<string>("#0b0b0f");
  const [padding, setPadding] = useState<number>(96);
  const [fontPreset, setFontPreset] = useState<FontPresetKey>("serif");
  const [baseFontSize, setBaseFontSize] = useState<number>(() =>
    computeAutoReadableFontSize(
      SAMPLE_MARKDOWN,
      RESOLUTION_PRESETS[0].width,
      RESOLUTION_PRESETS[0].height
    )
  );
  const [textAlign, setTextAlign] = useState<TextAlignKey>("left");
  const [textColor, setTextColor] = useState<string>("");
  const [fadeSize, setFadeSize] = useState<number>(72);
  const [keyFrameIntervalSec, setKeyFrameIntervalSec] = useState<number>(2);
  const [exportFormat, setExportFormat] = useState<ExportFormat>("mp4");
  const [compressionPreset, setCompressionPreset] =
    useState<CompressionPreset>("balanced");
  const estimatedMbps = compressionPreset === "compact" ? "8.5" : compressionPreset === "high" ? "32.0" : "17.4";

  useEffect(() => {
    if (activeCustomPresetId) return;
    setBaseFontSize(computeAutoReadableFontSize(markdown, width, height));
  }, [markdown, width, height, activeCustomPresetId]);

  const handleResolutionChange = (nextWidth: number, nextHeight: number) => {
    setWidth(nextWidth);
    setHeight(nextHeight);
  };



  const activeCustomPreset = findCustomPresetById(customPresets, activeCustomPresetId);
const activeNarratorCustomPreset = findCustomPresetById(narratorCustomPresets, activeNarratorCustomPresetId);
  const handleApplyNarratorSafePreset = () => {
    const safeSpeed = Math.min(scrollSpeedPxPerSec, 85);
    const fittedDuration = Math.max(durationSec, estimateNarratedDurationSec(markdown));
    setScrollSpeedPxPerSec(safeSpeed);
    setDurationSec(fittedDuration);
    setActiveCustomPresetId(null);
  };

  const applyNonNarratorPresetById = (presetId: string) => {
const found = customPresets.find((item) => item.id === presetId);
if (!found) return;
if (typeof applyPresetValues === "function") applyPresetValues(found);
setActiveCustomPresetId(found.id);
};

  const handleCancelPendingNonNarrator = () => {
    setPendingNonNarratorPresetId(null);
  };

const scrollEngineConfig = resolveScrollEngineConfig({
activeCustomPreset,
activeNarratorCustomPreset,
    live: {
      width,
      height,
      fps,
      durationSec,
      scrollSpeedPxPerSec,
      padding,
      fontPreset,
      textAlign,
      baseFontSize,
      bgColor,
      textColor,
      fadeEnabled,
      fadeSize,
    },
  });

  return (
    <main className="flex min-h-screen  flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 w-full  min-h-dvh w-full max-w-none min-h-dvh">
      <ResearchTabs
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        sourceCount={researchSources.length}
        excerptCount={excerpts.length}
        exportCount={exportLog.length}
      />
      {activeTab === 'scroll' && (
        <>
          
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-4 dark:border-white/10">
        <div>
          <h1 className="pwa-brand-title">ScrollWrite</h1>
          <p className="pwa-brand-subtitle">
            Turn long-form text into scroll videos.
          </p>
        </div>
        <span className="font-mono text-xs text-slate-500 dark:text-white/45">
          {width}×{height} · {fps} FPS · {baseFontSize}px · {durationSec}s ·{" "}
          {exportFormat.toUpperCase()}
        </span>
      </header>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:h-[calc(100dvh-5.5rem)] lg:max-h-[calc(100dvh-5.5rem)] lg:overflow-y-auto" data-text-scroll-pane="true" onPointerDown={handleManualPointerDown} onPointerMove={handleManualPointerMove} onPointerUp={handleManualPointerUp} onPointerCancel={handleManualPointerUp}>
        <div className="lg:col-span-5 lg:h-[calc(100dvh-5.5rem)] lg:max-h-[calc(100dvh-5.5rem)] lg:overflow-y-auto">
          <Editor
            value={markdown}
            onChange={handleMarkdownChange}
            isLocked={scrollEngineConfig.isEditorLocked}
            sampleText={SAMPLE_MARKDOWN}
          
            isEditorDisabled={editorPresetLocked}
          
            onPaste={() => setPasteUnlockSignal((prev) => prev + 1)}
          />
        </div>

        <div className="flex flex-col gap-3 lg:col-span-7 lg:h-[calc(100dvh-5.5rem)] lg:max-h-[calc(100dvh-5.5rem)] lg:overflow-y-auto">
          <PreviewCanvas
      narratorCustomPresets={narratorCustomPresets}
      activeNarratorCustomPresetId={activeNarratorCustomPresetId}
      onApplyNarratorSafePreset={handleApplyNarratorSafePreset}
      onSaveNarratorCustomPreset={(name, ownerLabel) => handleSaveNarratorCustomPreset(name || `Narrator ${(narratorCustomPresets?.length ?? 0) + 1}`, ownerLabel || 'Narrator')}
      onSelectNarratorCustomPreset={handleActivateNarratorCustomPreset}
      onClearNarratorCustomPreset={handleClearActiveNarratorCustomPreset}
            markdown={markdown}
            width={scrollEngineConfig.width}
            height={scrollEngineConfig.height}
            durationSec={scrollEngineConfig.durationSec}
            scrollMode={scrollMode}
            onScrollModeChange={setScrollMode}
            scrollSpeedPxPerSec={scrollEngineConfig.scrollSpeedPxPerSec}
            bgColor={scrollEngineConfig.bgColor}
            padding={scrollEngineConfig.padding}
            fontPreset={scrollEngineConfig.fontPreset}
            baseFontSize={scrollEngineConfig.baseFontSize}
            textAlign={scrollEngineConfig.textAlign}
            textColor={scrollEngineConfig.textColor}
            autoCapitalize={autoCapitalize}
            fadeSize={scrollEngineConfig.fadeSize}
            fadeEnabled={scrollEngineConfig.fadeEnabled}
            mirrorHorizontal={mirrorHorizontal}
            mirrorVertical={mirrorVertical}
            guideEnabled={guideEnabled}
            guidePosition={guidePosition}
            onFitDurationToText={() => {
          const fitted = Math.max(60, estimateNarratedDurationSec(markdown));
          setDurationSec(fitted);
        }}
          />
          <GuidedWorkflowSteps
        markdown={markdown}
        width={width}
        height={height}
        baseFontSize={baseFontSize}
        scrollSpeedPxPerSec={scrollSpeedPxPerSec}
        durationSec={durationSec}
            pasteUnlockSignal={pasteUnlockSignal}
        onApplyFormatPreset={(preset: FormatPresetOption) => {
          if (typeof handleResolutionChange === "function") {
            handleResolutionChange(preset.width, preset.height);
          }
          if (typeof setBaseFontSize === "function") {
            setBaseFontSize(preset.baseFontSize);
          }
          if (typeof setScrollSpeedPxPerSec === "function") {
            setScrollSpeedPxPerSec(preset.scrollSpeedPxPerSec);
          }
        }}
        onScrollSpeedChange={(speed) => {
          if (typeof setScrollSpeedPxPerSec === "function") {
            setScrollSpeedPxPerSec(speed);
          }
        }}
        onDurationChange={(sec) => {
          if (typeof setDurationSec === "function") {
            setDurationSec(sec);
          }
        }}
        onPresetActivatedChange={(locked) => {
          setEditorPresetLocked(locked);
        }}
      />
          onExportModeChange={(mode) => {
            setGuidedExportStatus(`Export mode: ${mode}`);
          }}
          onTriggerExport={handleGuidedStepExport}
        />
        {guidedExportStatus && (
          <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200">
            {guidedExportStatus}
          </div>
        )}
            
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-300 bg-slate-100 px-3 py-2 text-xs text-slate-900 dark:border-zinc-700 dark:bg-[#181820] dark:text-white">
          {/* Book Reading Mode button temporarily disabled */}
          <details data-theme-settings-drawer className="rounded-xl border border-slate-400/30 bg-slate-900/40 px-3.5 py-2 text-xs">
  <summary className="cursor-pointer font-semibold text-slate-200 select-none">Settings</summary>
  <div className="mt-2.5">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-white/75">Theme</span>
        <div className="flex items-center gap-1.5">
            <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 dark:border-zinc-700 dark:bg-[#121218]">
              {(['dark', 'light', 'system'] as const).map((modeOption) => (
            <button
              key={modeOption}
              type="button"
              onClick={() => setThemeMode(modeOption)}
              className={`rounded-md px-2 py-0.5 text-[11px] capitalize transition ${
                themeMode === modeOption
                  ? 'bg-amber-400 font-semibold text-slate-950'
                  : 'text-slate-700 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-white/10'
              }`}
            >
              {modeOption}
            </button>
          ))}
            </div>
          </div>
      </div>
    <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-1.5">
              <span className="text-white/75">Background Color</span>
              <input
                type="color"
                value={scrollPaneBgColor || bgColor || "#0b0b0f"}
                onChange={(e) => {
                  const nextBg = e.target.value;
                  setScrollPaneBgColor(nextBg);
                  if (typeof setBgColor === "function") setBgColor(nextBg);
                }}
                aria-label="Right pane background color"
                className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent"
              />
              <input
                type="text"
                value={scrollPaneBgColor || bgColor || "#0b0b0f"}
                onChange={(e) => {
                  const nextBg = e.target.value;
                  setScrollPaneBgColor(nextBg);
                  if (typeof setBgColor === "function") setBgColor(nextBg);
                }}
                aria-label="Right pane background hex color"
                className="w-20 rounded border border-white/15 bg-[#0b0b0f] px-1.5 py-0.5 font-mono text-[11px] text-white"
              />
            </label>
<a
  href="#reset-background-color"
  onClick={(e) => {
    e.preventDefault();
    if (typeof setBgColor === "function") setBgColor("#000000");
    if (typeof setScrollPaneBgColor === "function") setScrollPaneBgColor("#000000");
    if (typeof setRightPaneBgColor === "function") setRightPaneBgColor("#000000");
  }}
  className="mt-1 inline-block text-xs text-slate-400 underline underline-offset-2 transition hover:text-white"
>
  Reset background color
</a>
            <label className="flex items-center gap-1.5">
              <span className="text-white/75">Text Color</span>
              <input
                type="color"
                value={textColor || "#f8fafc"}
                onChange={(e) => {
                  if (typeof setTextColor === "function") setTextColor(e.target.value);
                }}
                aria-label="Right pane text color"
                className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent"
              />
              <input
                type="text"
                value={textColor || "#f8fafc"}
                onChange={(e) => {
                  if (typeof setTextColor === "function") setTextColor(e.target.value);
                }}
                aria-label="Right pane text hex color"
                className="w-20 rounded border border-white/15 bg-[#0b0b0f] px-1.5 py-0.5 font-mono text-[11px] text-white"
              />
            </label>
<a
  href="#reset-text-color"
  onClick={(e) => {
    e.preventDefault();
    setTextColor("#ffffff");
  }}
  className="mt-1 inline-block text-xs text-slate-400 underline underline-offset-2 transition hover:text-white"
>
  Reset text color
</a>
          </div>
  </div>

<div className="mt-3 flex flex-col gap-3 border-t border-white/10 pt-3">
  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">Export Settings</div>
  <p className="text-slate-600 dark:text-white/65">
      Exports MP4 (H.264) via WebCodecs or WebM video format.
    </p>
  <div className="flex items-center justify-between gap-2">
        <span className={"block text-xs font-medium text-slate-300 mb-1"}>Keyframe Interval: {keyFrameIntervalSec}s</span>
        <button
          type="button"
          onClick={() => setKeyFrameIntervalSec(2)}
          className={"rounded border border-white/15 bg-white/5 px-2 py-0.5 text-[11px] text-slate-300 hover:bg-white/10"}
        >
          Reset 2s
        </button>
      </div>
  <label htmlFor="scrollwrite-custom-filename" className={"block text-xs font-medium text-slate-300 mb-1"}>
              Output Filename (Optional)
            </label>
  <label className="flex flex-col gap-1">
        <span className={"block text-xs font-medium text-slate-300 mb-1"}>Format</span>
        <select
          value={exportFormat}
          onChange={(e) => setExportFormat(e.target.value as ExportFormat)}
          className={"w-full rounded-lg border border-white/15 bg-[#0b0b0f] px-2.5 py-1.5 text-xs text-white"}
        >
          <option value="mp4">MP4 (.mp4 — H.264 / WebCodecs)</option>
          <option value="webm">WebM (.webm — VP9 / MediaRecorder)</option>
        </select>
      </label>
  <label className="flex flex-col gap-1">
        <span className={"block text-xs font-medium text-slate-300 mb-1"}>Compression (~{estimatedMbps} Mbps)</span>
        <select
          value={compressionPreset}
          onChange={(e) => setCompressionPreset(e.target.value as CompressionPreset)}
          className={"w-full rounded-lg border border-white/15 bg-[#0b0b0f] px-2.5 py-1.5 text-xs text-white"}
        >
          <option value="compact">Compact (Smaller file)</option>
          <option value="balanced">Balanced (Default)</option>
          <option value="high">High Quality (Larger file)</option>
        </select>
      </label>
</div>
</details>
          </div>
        <ExportPanel
        narratorCustomPresets={narratorCustomPresets}
        activeNarratorCustomPresetId={activeNarratorCustomPresetId}
        onSaveNarratorCustomPreset={(name, ownerLabel) => handleSaveNarratorCustomPreset(name || `Narrator ${(narratorCustomPresets?.length ?? 0) + 1}`, ownerLabel || 'Narrator')}
        onActivateNarratorCustomPreset={handleActivateNarratorCustomPreset}
        onDeactivateNarratorCustomPreset={handleClearActiveNarratorCustomPreset}
        onDeleteNarratorCustomPreset={handleDeleteNarratorCustomPreset}
            markdown={markdown}
            width={scrollEngineConfig.width}
            height={scrollEngineConfig.height}
            onResolutionChange={handleResolutionChange}
            fps={fps}
            onFpsChange={setFps}
            scrollSpeedPxPerSec={scrollEngineConfig.scrollSpeedPxPerSec}
            onScrollSpeedChange={handleAutoPaceSpeedChange}
            durationSec={scrollEngineConfig.durationSec}
            onDurationChange={setDurationSec}
            onFitDurationToText={() => {
              if (!scrollEngineConfig.isEditorLocked) {
      const fitted = estimateNarratedDurationSec(markdown);
              setDurationSec(fitted);
    }
            }}
            bgColor={scrollEngineConfig.bgColor}
            onBgColorChange={setBgColor}
            padding={scrollEngineConfig.padding}
            onPaddingChange={setPadding}
            fontPreset={scrollEngineConfig.fontPreset}
            onFontPresetChange={setFontPreset}
            baseFontSize={scrollEngineConfig.baseFontSize}
            onBaseFontSizeChange={setBaseFontSize}
            textAlign={scrollEngineConfig.textAlign}
            onTextAlignChange={setTextAlign}
            textColor={scrollEngineConfig.textColor}
            onTextColorChange={setTextColor}
            autoCapitalize={autoCapitalize}
            onAutoCapitalizeChange={setAutoCapitalize}
            fadeSize={scrollEngineConfig.fadeSize}
            onFadeSizeChange={setFadeSize}
            fadeEnabled={scrollEngineConfig.fadeEnabled}
            onFadeEnabledChange={setFadeEnabled}
            mirrorHorizontal={mirrorHorizontal}
            onMirrorHorizontalChange={setMirrorHorizontal}
            mirrorVertical={mirrorVertical}
            onMirrorVerticalChange={setMirrorVertical}
            guideEnabled={guideEnabled}
            onGuideEnabledChange={setGuideEnabled}
            guidePosition={guidePosition}
            onGuidePositionChange={setGuidePosition}
            keyFrameIntervalSec={keyFrameIntervalSec}
            onKeyFrameIntervalSecChange={setKeyFrameIntervalSec}
            exportFormat={exportFormat}
            onExportFormatChange={setExportFormat}
            compressionPreset={compressionPreset}
            onCompressionPresetChange={setCompressionPreset}
            scrollMode={scrollMode}
            onScrollModeChange={setScrollMode}
          
        onMarkdownChange={setMarkdown}
      
            hasUserPastedText={hasUserPastedText}
            stepOneSaved={stepOneSaved}
            stepTwoSaved={stepTwoSaved}
            stepThreeCaptured={stepThreeCaptured}
            stepFourActive={stepFourActive}
            onSaveStepOne={() => setStepOneSaved(true)}
            onSaveStepTwo={() => setStepTwoSaved(true)}
            onCaptureStepThree={() => { setStepThreeCaptured(true); setStepFourActive(true); }}
            onResetFromStep={handleResetFromStep}
          
            customPresetLocksEditor={customPresetLocksEditor}
            onCustomPresetEditorLockChange={setCustomPresetLocksEditor}
          />
            <details data-details-guide="true" className="group w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs shadow-xs dark:border-white/10 dark:bg-[#121218] dark:shadow-none">
  <summary className="flex w-full cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-slate-900 select-none dark:text-white">
    <span>About ScrollWrite &amp; Full User Guide</span>
    <span className="text-[11px] text-slate-500 transition-transform group-open:rotate-180 dark:text-white/60">▼</span>
  </summary>
  <div className="mt-3 space-y-4 border-t border-slate-200 pt-3 dark:border-white/10">
    <div>
      <h4 className="guide-section-heading">Overview</h4>
      <p className="guide-paragraph">
        ScrollWrite renders Markdown and plain text into smooth scrolling videos directly in your browser with automatic heading scaling, bold and italic styling, live preview playback, and offline PWA support.
      </p>
    </div>
    <div className="pdf-viewer-shell w-full space-y-2.5 pt-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-slate-900 dark:text-white">Full User Guide PDF (Browser &amp; Device Reader)</span>
        <div className="flex flex-wrap items-center gap-2">
          <a href="/ScrollWrite-Full-User-Guide.pdf" target="_blank" rel="noopener noreferrer" className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 transition hover:bg-slate-100 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/15">Open PDF in New Tab</a>
          <a href="/ScrollWrite-Full-User-Guide.pdf" download="ScrollWrite-Full-User-Guide.pdf" className="inline-flex items-center rounded-lg border border-slate-900 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:opacity-90 dark:border-white dark:bg-white dark:text-black">Download PDF</a>
        </div>
      </div>
      <p className="guide-paragraph">Read the manual directly below at full column width or open it in your browser or device PDF reader.</p>
      <div className="w-full overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0b0b0f]">
        <object data="/ScrollWrite-Full-User-Guide.pdf#view=FitH" type="application/pdf" aria-label="ScrollWrite Full User Guide PDF" className="block h-[520px] w-full">
          <iframe src="/ScrollWrite-Full-User-Guide.pdf#view=FitH" title="ScrollWrite Full User Guide PDF" className="block h-[520px] w-full border-0"></iframe>
        </object>
      </div>
    </div>
  </div>
</details>
            <SettingsHelpDropdown />

</div>
      </div>

      
      <div className="w-full">
</div>
    
      <div id="book-reading-mode-pane" className="hidden" />
    
        </>
      )}
      
      {activeTab === 'sources' && (
        <SocialMediaPrepTab
          markdown={typeof markdown === 'string' ? markdown : ''}
          lastExportedFilename={exportLog[0]?.filename ?? null}
        />
      )}

      {activeTab === 'excerpts' && (
        <section className="mx-auto max-w-5xl space-y-4 p-4 md:p-6">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-white/5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Passage &amp; Claim Excerpt Builder</h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-white/70">
              Collect focused research passages and send them into Tab 1 (Scroll Video) when ready.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  if (typeof setMarkdown === 'function' && excerpts.length > 0) {
                    setMarkdown(excerpts.map((e) => `## ${e.label}\n\n${e.text}`).join('\n\n---\n\n'));
                  }
                  setActiveTab('scroll');
                }}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-white dark:text-slate-950"
              >
                Return to Scroll Video
              </button>
              <button
                type="button"
                onClick={() => setExcerpts((prev) => [...prev, { id: String(Date.now()), label: `Note ${prev.length + 1}`, text: typeof markdown === 'string' ? markdown.slice(0, 3600) : '' }])}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-800 dark:border-white/15 dark:text-white"
              >
                Snapshot Current Scroll Text
              </button>
            </div>
            <div className="mt-4 space-y-2">
              {excerpts.map((ex) => (
                <div key={ex.id} className="rounded-lg border border-slate-200 p-3 text-xs dark:border-white/10">
                  <div className="font-semibold text-slate-900 dark:text-white">{ex.label}</div>
                  <p className="mt-1 whitespace-pre-wrap text-slate-700 dark:text-white/80">{ex.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {activeTab === 'log' && (
        <section className="mx-auto max-w-5xl space-y-4 p-4 md:p-6">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-white/5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Research &amp; Export Log</h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-white/70">
              Exports are saved to ~/Documents/ScrollWrite.
            </p>
            {exportLog.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-white/60">No exports recorded yet in this session.</p>
            ) : (
              <ul className="mt-3 space-y-1.5 text-xs">
                {exportLog.map((entry, idx) => (
                  <li key={idx} className="text-slate-800 dark:text-white/85">
                    <strong>{entry.filename}</strong> — {entry.folder} ({new Date(entry.exportedAt).toLocaleString()})
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

    </main>
  );
}
