'use client';

import { coreTimelineSec, exportScrollVideo, estimateExportBytes, makeFrameRenderer, MAX_IN_MEMORY_BYTES, type ExportOptions, type ExportResult } from '@/lib/export';
import type { ClipSource } from '@/lib/clips';
import { layoutScrollText, type MeasureContext } from '@/lib/layout';
import { mixTimeline, synthesizeNarration, type NarrationTrack } from '@/lib/narrationAudio';
import { narrationKey } from '@/lib/narrationKey';
import { aspectSize, type AspectId, type StudioProject } from '@/lib/project';
import { downloadBlob, uploadToLocalFolder } from '@/lib/scrollWriteExportClient';

export type Destination = 'download' | 'file' | 'local-folder';

export type RenderOverrides = {
  aspect?: AspectId;
  markdown?: string;
  hookText?: string | null;
  filenameStem?: string;
  /** null = no narration even in Narrator mode */
  forceNoNarration?: boolean;
};

export type RenderOutcome = {
  filename: string;
  result: ExportResult;
  narration: NarrationTrack | null;
  savedTo: Destination;
  path?: string;
  durationSec: number;
  aspect: AspectId;
  /** Where the scroll starts on the timeline (after an intro card); captions are offset by this. */
  scrollStartSec: number;
  scrollSec: number;
  markdown: string;
};

const narrationCache = new Map<string, NarrationTrack>();

export async function getNarration(
  markdown: string,
  voiceId: StudioProject['voiceId'],
  rate: number,
  onProgress?: (f: number, s: string) => void,
  signal?: AbortSignal
): Promise<NarrationTrack> {
  const key = narrationKey(markdown, voiceId, rate);
  const hit = narrationCache.get(key);
  if (hit) return hit;
  const track = await synthesizeNarration({ markdown, voiceId, rate, onProgress, signal });
  narrationCache.set(key, track);
  return track;
}

/** Scroll travel (text height plus one screen) divided by speed: the reference app's "Fit Duration to Text". */
export function fitDurationSec(markdown: string, project: StudioProject, aspect: AspectId = project.aspect): number {
  if (typeof document === 'undefined' || !markdown.trim()) return project.durationSec;
  const { width, height } = aspectSize(aspect);
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return project.durationSec;
  const layout = layoutScrollText(markdown, ctx as unknown as MeasureContext, width, project.padding, {
    fontPreset: project.fontPreset,
    baseFontSize: project.baseFontSize ?? undefined,
    textAlign: project.textAlign,
    textColor: project.textColor,
    bgColor: project.bgColor,
    autoCapitalize: project.autoCapitalize,
  });
  const travel = height + layout.totalHeight;
  return Math.max(5, Math.min(4 * 3600, Math.round(travel / Math.max(10, project.scrollSpeed))));
}

export function stemFromProject(project: StudioProject): string {
  const base = (project.filename || project.source || 'scrollwrite')
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return base || 'scrollwrite';
}

export function timestampTag(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

export function buildExportOptions(project: StudioProject, o: RenderOverrides, scrollSec: number): ExportOptions {
  const aspect = o.aspect ?? project.aspect;
  const { width, height } = aspectSize(aspect);
  const hookText = o.hookText !== undefined ? o.hookText : project.hook.enabled ? project.hook.text : null;
  return {
    markdown: o.markdown ?? project.markdown,
    width,
    height,
    fps: project.fps,
    durationSec: scrollSec,
    bgColor: project.bgColor,
    textColor: project.textColor,
    padding: project.padding,
    fontPreset: project.fontPreset,
    baseFontSize: project.baseFontSize ?? undefined,
    textAlign: project.textAlign,
    autoCapitalize: project.autoCapitalize,
    fadeEnabled: project.fadeEnabled,
    fadeSize: project.fadeSize,
    guideEnabled: project.guideEnabled,
    guidePosition: project.guidePosition,
    exportFormat: project.exportFormat,
    compressionPreset: project.compression,
    intro: project.intro.enabled && project.intro.title.trim() ? { title: project.intro.title, subtitle: project.intro.subtitle, durationSec: project.intro.durationSec } : null,
    outro: project.outro.enabled && project.outro.title.trim() ? { title: project.outro.title, subtitle: project.outro.subtitle, durationSec: project.outro.durationSec } : null,
    hook: hookText && hookText.trim() ? { text: hookText.trim(), seconds: Math.max(1, project.hook.seconds) } : null,
  };
}

/** Must be called straight from a click: browsers only open the save dialog during a user gesture. */
export async function pickSaveFile(suggestedName: string, ext: 'mp4' | 'webm'): Promise<FileSystemFileHandle | null> {
  const w = window as unknown as {
    showSaveFilePicker?: (o: unknown) => Promise<FileSystemFileHandle>;
  };
  if (!w.showSaveFilePicker) return null;
  return w.showSaveFilePicker({
    suggestedName,
    types: [{ description: ext === 'mp4' ? 'MP4 video' : 'WebM video', accept: { [ext === 'mp4' ? 'video/mp4' : 'video/webm']: [`.${ext}`] } }],
  });
}

export async function renderVideo(params: {
  project: StudioProject;
  overrides?: RenderOverrides;
  destination: Destination;
  fileHandle?: FileSystemFileHandle | null;
  music?: AudioBuffer | null;
  /** Intro / outro video clips joined in the browser (session only, like music). */
  clips?: { intro: ClipSource | null; outro: ClipSource | null };
  bookendAudio?: { intro: { buffer: AudioBuffer } | null; outro: { buffer: AudioBuffer } | null };
  onProgress: (fraction: number, stage: string) => void;
  signal?: AbortSignal;
}): Promise<RenderOutcome> {
  const { project, destination, music, onProgress, signal } = params;
  const o = params.overrides ?? {};
  const markdown = (o.markdown ?? project.markdown).trim();
  if (!markdown) throw new Error('There is no text to render. Add text in Step 1.');
  const aspect = o.aspect ?? project.aspect;

  const wantsVoice = project.presetMode === 'narrator' && !o.forceNoNarration;
  let narration: NarrationTrack | null = null;
  if (wantsVoice) {
    narration = await getNarration(markdown, project.voiceId, project.voiceRate, (f, s) => onProgress(f * 0.3, s), signal);
  }

  // With a narrator, the scroll lasts as long as the reading (plus a breath at each end), so voice and text finish together.
  // Without one, a different text or a different frame (social re-renders) changes the text's height, so refit.
  const refit = Boolean(o.markdown) || aspect !== project.aspect;
  const scrollSec = narration ? Math.ceil(narration.durationSec + 2) : refit ? fitDurationSec(markdown, project, aspect) : project.durationSec;
  const options = buildExportOptions(project, o, scrollSec);
  const introSec = options.intro ? options.intro.durationSec : 0;
  const total = coreTimelineSec(options);

  if (narration || music) {
    onProgress(0.3, 'Mixing the audio track...');
    options.audio = mixTimeline({
      totalSec: total,
      narration,
      narrationStartSec: introSec + 1,
      music: music ?? null,
      musicVolume: project.musicVolume,
      ducking: project.ducking,
    });
  }
  options.introClip = params.clips?.intro ?? null;
  options.outroClip = params.clips?.outro ?? null;
  options.introMusic = params.bookendAudio?.intro ? { buffer: params.bookendAudio.intro.buffer, volume: project.introMusicVolume } : null;
  options.outroMusic = params.bookendAudio?.outro ? { buffer: params.bookendAudio.outro.buffer, volume: project.outroMusicVolume } : null;
  const introClipSec = options.introClip?.durationSec ?? 0;

  const ext = project.exportFormat === 'webm' ? 'webm' : 'mp4';
  const filename = `${o.filenameStem ?? stemFromProject(project)}-${aspect.replace(':', 'x')}-${timestampTag()}.${ext}`;

  let handle = params.fileHandle ?? null;
  if (destination === 'file' && !handle) {
    throw new Error('Choose where to save the file first (the save dialog was cancelled or is not supported).');
  }
  if (destination !== 'file' && estimateExportBytes(options) > MAX_IN_MEMORY_BYTES) {
    throw new Error('This video is too long to build in memory. Use "Save directly to a file" (Chrome or Edge).');
  }
  if (handle && ext !== 'mp4') handle = null;

  const writable = handle ? await (handle as unknown as { createWritable: () => Promise<FileSystemWritableFileStream> }).createWritable() : null;
  const base = narration || music ? 0.32 : 0;
  options.writable = writable;
  options.signal = signal;
  options.onProgress = (f) => onProgress(base + f * (0.95 - base), `Rendering ${Math.round(f * 100)}%`);

  let result: ExportResult;
  try {
    result = await exportScrollVideo(options);
  } catch (err) {
    if (writable) {
      try {
        await writable.abort();
      } catch {
        // already closed
      }
    }
    throw err;
  }

  let savedTo: Destination = destination;
  let path: string | undefined;
  if (result.blob) {
    if (destination === 'local-folder') {
      onProgress(0.96, 'Saving to ~/Documents/ScrollWrite...');
      try {
        const saved = await uploadToLocalFolder(result.blob, filename);
        path = saved.filePath;
      } catch (err) {
        downloadBlob(result.blob, filename);
        savedTo = 'download';
        path = undefined;
        onProgress(1, `Local folder unavailable (${err instanceof Error ? err.message : 'error'}); downloaded instead.`);
      }
    } else {
      downloadBlob(result.blob, filename);
      savedTo = 'download';
    }
  } else if (handle) {
    path = handle.name;
    result.bytes = (await handle.getFile()).size;
  }
  onProgress(1, 'Done.');
  return {
    filename: handle ? handle.name : filename,
    result,
    narration,
    savedTo,
    path,
    durationSec: result.totalSec,
    aspect,
    scrollStartSec: introClipSec + introSec,
    scrollSec,
    markdown,
  };
}

/** A still frame (thumbnail) of the video at a point in time. */
export async function renderStill(project: StudioProject, aspect: AspectId, timeSec: number, hookText?: string | null): Promise<Blob> {
  const options = buildExportOptions(project, { aspect, hookText }, project.durationSec);
  const canvas = document.createElement('canvas');
  canvas.width = options.width;
  canvas.height = options.height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas unavailable.');
  makeFrameRenderer(ctx, options)(timeSec);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not draw the thumbnail.'))), 'image/png'));
}
