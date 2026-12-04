import { Muxer, ArrayBufferTarget, FileSystemWritableFileStreamTarget } from 'mp4-muxer';
import {
  layoutScrollText,
  type FontPresetKey,
  type GuidePositionKey,
  type MeasureContext,
  type TextAlignKey,
} from './layout';
import { drawScroll } from './draw';
import { clipAudio, clipFrames, type ClipSource } from './clips';
import { validIntroOutroDuration } from './clipDuration';

export type ExportFormat = 'mp4' | 'webm';
export type CompressionPreset = 'balanced' | 'high' | 'compact';

/** A title card drawn on the canvas before or after the scroll (no FFmpeg needed). */
export type TitleCard = {
  title: string;
  subtitle?: string;
  durationSec: number;
  bgColor?: string;
  textColor?: string;
};

/** Mixed audio for the whole video timeline: one Float32Array per channel at sampleRate. */
export type ExportAudio = {
  channels: Float32Array[];
  sampleRate: number;
};

export type ExportOptions = {
  markdown: string;
  width: number;
  height: number;
  fps: number;
  /** Length of the scroll itself; intro and outro cards are added around it. */
  durationSec: number;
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
  keyFrameIntervalSec?: number;
  exportFormat?: ExportFormat;
  compressionPreset?: CompressionPreset;
  intro?: TitleCard | null;
  outro?: TitleCard | null;
  /** A headline banner over the first seconds of the scroll (social hooks). */
  hook?: { text: string; seconds: number } | null;
  /** Real video clips joined before and after everything else, decoded in the browser (lib/clips.ts). */
  introClip?: ClipSource | null;
  outroClip?: ClipSource | null;
  /** Existing video in place of the rendered scroll. */
  mainClip?: ClipSource | null;
  /** Optional music mixed over the intro/outro clip, or the corresponding title card if no clip is selected. */
  introMusic?: { buffer: AudioBuffer; volume: number } | null;
  outroMusic?: { buffer: AudioBuffer; volume: number } | null;
  /** Audio laid out on the card-and-scroll timeline (intro card included, clips not). Leave out for a silent video. */
  audio?: ExportAudio | null;
  /** Stream the MP4 straight into this file (File System Access API): no length limit, flat memory. */
  writable?: FileSystemWritableFileStream | null;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
};

export type ExportResult = {
  /** Present for in-memory exports; null when the video was streamed into `writable`. */
  blob: Blob | null;
  extension: 'mp4' | 'webm';
  hasAudio: boolean;
  totalSec: number;
  bytes: number;
};

/** In-memory exports above this size risk crashing the tab; longer videos must stream to a file. */
export const MAX_IN_MEMORY_BYTES = 1.5 * 1024 ** 3;

export function computeBitrate(width: number, height: number, fps: number, preset: CompressionPreset): number {
  const pixelsPerSec = width * height * Math.max(15, fps);
  const factor = preset === 'high' ? 0.14 : preset === 'compact' ? 0.05 : 0.09;
  return Math.max(1_200_000, Math.min(24_000_000, Math.round(pixelsPerSec * factor)));
}

/** Intro card + scroll + outro card: the part drawn on the canvas, which `audio` is laid out on. */
export function coreTimelineSec(o: Pick<ExportOptions, 'durationSec' | 'intro' | 'outro' | 'mainClip'>): number {
  return (o.mainClip?.durationSec ?? Math.max(1, o.durationSec)) + (o.intro ? Math.max(0, o.intro.durationSec) : 0) + (o.outro ? Math.max(0, o.outro.durationSec) : 0);
}

/** The whole video: intro clip + the card-and-scroll timeline + outro clip. */
export function totalTimelineSec(o: Pick<ExportOptions, 'durationSec' | 'intro' | 'outro' | 'introClip' | 'outroClip' | 'mainClip'>): number {
  return (o.introClip?.durationSec ?? 0) + coreTimelineSec(o) + (o.outroClip?.durationSec ?? 0);
}

/** Estimated size of an export, to decide whether it can be held in memory. */
export function estimateExportBytes(
  o: Pick<ExportOptions, 'width' | 'height' | 'fps' | 'durationSec' | 'intro' | 'outro' | 'introClip' | 'outroClip' | 'mainClip' | 'compressionPreset'>
): number {
  const fps = Math.max(15, Math.min(60, o.fps));
  return ((computeBitrate(o.width, o.height, fps, o.compressionPreset ?? 'balanced') + 192_000) / 8) * totalTimelineSec(o);
}

export function canStreamToFile(): boolean {
  return typeof window !== 'undefined' && 'showSaveFilePicker' in window;
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException('Export cancelled.', 'AbortError');
}

type Ctx2D = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

function wrapLines(ctx: Ctx2D, text: string, maxWidth: number): string[] {
  const out: string[] = [];
  for (const para of text.split(/\n/)) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        out.push(line);
        line = word;
      } else {
        line = test;
      }
    }
    out.push(line);
  }
  return out;
}

const SANS = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

export function drawTitleCard(ctx: Ctx2D, card: TitleCard, width: number, height: number, fallbackBg: string, fallbackText: string, t: number): void {
  const fade = Math.min(1, t / 0.4, (card.durationSec - t) / 0.4);
  ctx.save();
  ctx.fillStyle = card.bgColor || fallbackBg;
  ctx.fillRect(0, 0, width, height);
  ctx.globalAlpha = Math.max(0, fade);
  ctx.fillStyle = card.textColor || fallbackText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const minDim = Math.min(width, height);
  const titleSize = Math.round(minDim * 0.085);
  const subSize = Math.round(minDim * 0.042);
  ctx.font = `700 ${titleSize}px ${SANS}`;
  const titleLines = wrapLines(ctx, card.title, width * 0.84);
  ctx.font = `400 ${subSize}px ${SANS}`;
  const subLines = card.subtitle ? wrapLines(ctx, card.subtitle, width * 0.8) : [];
  const titleBlock = titleLines.length * titleSize * 1.18;
  const subBlock = subLines.length ? subSize * 0.9 + subLines.length * subSize * 1.3 : 0;
  let y = height / 2 - (titleBlock + subBlock) / 2 + titleSize * 0.59;
  ctx.font = `700 ${titleSize}px ${SANS}`;
  for (const l of titleLines) {
    ctx.fillText(l, width / 2, y);
    y += titleSize * 1.18;
  }
  if (subLines.length) {
    y += subSize * 0.9 - titleSize * 0.59 + subSize * 0.65;
    ctx.font = `400 ${subSize}px ${SANS}`;
    ctx.globalAlpha = Math.max(0, fade) * 0.82;
    for (const l of subLines) {
      ctx.fillText(l, width / 2, y);
      y += subSize * 1.3;
    }
  }
  ctx.restore();
}

export function drawHook(ctx: Ctx2D, text: string, width: number, height: number, t: number, seconds: number): void {
  const alpha = Math.max(0, Math.min(1, t / 0.25, (seconds - t) / 0.35));
  if (alpha <= 0) return;
  const size = Math.round(Math.min(width, height) * 0.06);
  ctx.save();
  ctx.font = `800 ${size}px ${SANS}`;
  const lines = wrapLines(ctx, text, width * 0.82);
  const padY = size * 0.6;
  const boxH = lines.length * size * 1.2 + padY * 2;
  const top = Math.round(height * 0.08);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(0,0,0,0.72)';
  ctx.fillRect(width * 0.05, top, width * 0.9, boxH);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, width / 2, top + padY + i * size * 1.2));
  ctx.restore();
}

/** Returns a function that draws the frame at time t (seconds) of the whole timeline: intro card, scroll, outro card. */
export function makeFrameRenderer(ctx: Ctx2D, options: ExportOptions): (timeSec: number) => void {
  ctx.textBaseline = 'top';
  const layout = layoutScrollText(options.markdown, ctx as unknown as MeasureContext, options.width, options.padding, {
    fontPreset: options.fontPreset,
    baseFontSize: options.baseFontSize,
    textAlign: options.textAlign,
    textColor: options.textColor,
    bgColor: options.bgColor,
    autoCapitalize: options.autoCapitalize,
  });
  const introSec = options.intro ? Math.max(0, options.intro.durationSec) : 0;
  const scrollSec = Math.max(1, options.durationSec);
  const textColor = options.textColor || '#f8fafc';

  return (t: number) => {
    if (options.intro && t < introSec) {
      drawTitleCard(ctx, options.intro, options.width, options.height, options.bgColor, textColor, t);
      return;
    }
    const st = t - introSec;
    if (options.outro && st >= scrollSec) {
      drawTitleCard(ctx, options.outro, options.width, options.height, options.bgColor, textColor, st - scrollSec);
      return;
    }
    drawScroll(ctx, layout, Math.min(1, st / scrollSec), options.width, options.height, options.bgColor, {
      fadeSize: options.fadeSize,
      fadeEnabled: options.fadeEnabled,
      mirrorHorizontal: options.mirrorHorizontal,
      mirrorVertical: options.mirrorVertical,
      guideEnabled: options.guideEnabled,
      guidePosition: options.guidePosition,
    });
    if (options.hook?.text && st < options.hook.seconds) {
      drawHook(ctx, options.hook.text, options.width, options.height, st, options.hook.seconds);
    }
  };
}

async function pickAudioConfig(sampleRate: number, numberOfChannels: number): Promise<{ codec: 'aac' | 'opus'; config: AudioEncoderConfig } | null> {
  if (typeof AudioEncoder === 'undefined') return null;
  const candidates: { codec: 'aac' | 'opus'; config: AudioEncoderConfig }[] = [
    { codec: 'aac', config: { codec: 'mp4a.40.2', sampleRate, numberOfChannels, bitrate: 192_000 } },
    { codec: 'opus', config: { codec: 'opus', sampleRate: 48000, numberOfChannels, bitrate: 160_000 } },
  ];
  for (const c of candidates) {
    try {
      if ((await AudioEncoder.isConfigSupported(c.config)).supported) return c;
    } catch {
      // try the next codec
    }
  }
  return null;
}

/** Linear resample, only needed when Opus forces 48 kHz. */
function resample(ch: Float32Array, from: number, to: number): Float32Array {
  if (from === to) return ch;
  const out = new Float32Array(Math.round((ch.length * to) / from));
  const ratio = from / to;
  for (let i = 0; i < out.length; i++) {
    const x = i * ratio;
    const i0 = Math.floor(x);
    const i1 = Math.min(ch.length - 1, i0 + 1);
    out[i] = ch[i0] + (ch[i1] - ch[i0]) * (x - i0);
  }
  return out;
}

/**
 * The sound for the whole video at `rate`: the intro clip's, then `audio` (the cards and scroll), then the outro
 * clip's. Null when nothing in the video has sound.
 */
async function timelineAudio(options: ExportOptions, rate: number, channelCount: number): Promise<Float32Array[] | null> {
  const core = options.audio && options.audio.channels.length > 0 && options.audio.channels[0].length > 0 ? options.audio : null;
  if (!core && !options.mainClip?.hasAudio && !options.introClip?.hasAudio && !options.outroClip?.hasAudio && !options.introMusic && !options.outroMusic) return null;
  const pre = options.introClip?.durationSec ?? 0;
  const coreSec = coreTimelineSec(options);
  const total = Math.round(totalTimelineSec(options) * rate);
  const out = Array.from({ length: channelCount }, () => new Float32Array(total));
  const place = (chs: Float32Array[], atSec: number) => {
    const at = Math.round(atSec * rate);
    out.forEach((dst, c) => {
      const src = chs[Math.min(c, chs.length - 1)];
      if (src && at < total) dst.set(src.subarray(0, Math.max(0, Math.min(src.length, total - at))), at);
    });
  };
  if (options.introClip) place(await clipAudio(options.introClip, rate, channelCount, pre), 0);
  if (core) place(core.channels.map((c) => resample(c, core.sampleRate, rate).subarray(0, Math.round(coreSec * rate))), pre);
  if (options.mainClip) place(await clipAudio(options.mainClip, rate, channelCount, options.mainClip.durationSec), pre + (options.intro?.durationSec ?? 0));
  if (options.outroClip) place(await clipAudio(options.outroClip, rate, channelCount, options.outroClip.durationSec), pre + coreSec);
  const addMusic = (music: NonNullable<ExportOptions['introMusic']>, startSec: number, lengthSec: number) => {
    const sources = Array.from({ length: channelCount }, (_, c) =>
      resample(music.buffer.getChannelData(Math.min(c, music.buffer.numberOfChannels - 1)), music.buffer.sampleRate, rate));
    const start = Math.round(startSec * rate);
    const length = Math.min(Math.round(lengthSec * rate), total - start);
    const volume = Math.max(0, Math.min(1, music.volume));
    for (let c = 0; c < channelCount; c++) {
      const src = sources[c];
      for (let i = 0; i < length; i++) {
        const fade = Math.min(1, i / (rate * 0.1), (length - i) / (rate * 0.1));
        out[c][start + i] = Math.max(-1, Math.min(1, out[c][start + i] + src[i % src.length] * volume * fade));
      }
    }
  };
  if (options.introMusic) addMusic(options.introMusic, options.introClip ? 0 : pre, options.introClip?.durationSec ?? options.intro?.durationSec ?? 0);
  if (options.outroMusic) {
    const duration = options.outroClip?.durationSec ?? options.outro?.durationSec ?? 0;
    addMusic(options.outroMusic, options.outroClip ? pre + coreSec : pre + coreSec - duration, duration);
  }
  return out;
}

/** Draws frame i of the whole video: intro clip, cards and scroll, outro clip. Call `close()` when done. */
function makeTimelinePainter(ctx: Ctx2D, options: ExportOptions, fps: number) {
  const render = makeFrameRenderer(ctx, options);
  const pre = options.introClip?.durationSec ?? 0;
  const coreSec = coreTimelineSec(options);
  const { width, height } = options;
  const gens: AsyncGenerator<CanvasImageSource | null>[] = [];
  const open = (clip: ClipSource | null | undefined) => {
    if (!clip) return null;
    const g = clipFrames(clip, width, height, fps, Math.ceil(clip.durationSec * fps) + 2);
    gens.push(g);
    return g;
  };
  const intro = open(options.introClip);
  const main = open(options.mainClip);
  const outro = open(options.outroClip);
  const drawClip = async (g: AsyncGenerator<CanvasImageSource | null> | null) => {
    const img = g ? (await g.next()).value : null;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
    if (img) ctx.drawImage(img, 0, 0, width, height);
  };
  return {
    async paint(i: number) {
      const t = i / fps;
      if (t < pre) return drawClip(intro);
      if (t >= pre + coreSec && options.outroClip) return drawClip(outro);
      if (main) return drawClip(main);
      render(Math.min(t - pre, coreSec - 1 / fps));
    },
    async close() {
      await Promise.all(gens.map((g) => g.return(undefined).catch(() => undefined)));
    },
  };
}

async function encodeMp4WithWebCodecs(options: ExportOptions): Promise<ExportResult | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined' || typeof OffscreenCanvas === 'undefined') {
    return null;
  }

  const fps = Math.max(15, Math.min(60, options.fps));
  const totalSec = totalTimelineSec(options);
  const totalFrames = Math.max(1, Math.round(fps * totalSec));
  const bitrate = computeBitrate(options.width, options.height, fps, options.compressionPreset ?? 'balanced');
  const keyFrameEvery = Math.max(1, Math.round((options.keyFrameIntervalSec ?? 2) * fps));

  let chosenCodec: string | null = null;
  for (const codec of ['avc1.640028', 'avc1.4d401f', 'avc1.42001f', 'avc1.640033']) {
    try {
      const support = await VideoEncoder.isConfigSupported({ codec, width: options.width, height: options.height, bitrate, framerate: fps });
      if (support.supported) {
        chosenCodec = codec;
        break;
      }
    } catch {
      // try next codec
    }
  }
  if (!chosenCodec) return null;

  const coreAudio = options.audio && options.audio.channels.length > 0 && options.audio.channels[0].length > 0 ? options.audio : null;
  const wantsAudio = Boolean(coreAudio || options.mainClip?.hasAudio || options.introClip?.hasAudio || options.outroClip?.hasAudio || options.introMusic || options.outroMusic);
  const channelCount = coreAudio ? coreAudio.channels.length : 2;
  const audioPick = wantsAudio ? await pickAudioConfig(coreAudio?.sampleRate ?? 48000, channelCount) : null;
  if (wantsAudio && !audioPick) {
    throw new Error('This browser cannot encode audio for MP4 (no AAC or Opus encoder). Use Chrome or Edge, or turn narration off.');
  }

  const canvas = new OffscreenCanvas(options.width, options.height);
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return null;
  const painter = makeTimelinePainter(ctx, options, fps);

  const memoryTarget = options.writable ? null : new ArrayBufferTarget();
  const target = options.writable ? new FileSystemWritableFileStreamTarget(options.writable) : memoryTarget!;
  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width: options.width, height: options.height, frameRate: fps },
    ...(audioPick ? { audio: { codec: audioPick.codec, numberOfChannels: channelCount, sampleRate: audioPick.config.sampleRate } } : {}),
    fastStart: options.writable ? false : 'in-memory',
    firstTimestampBehavior: 'offset',
  });

  let encoderError: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });
  encoder.configure({ codec: chosenCodec, width: options.width, height: options.height, bitrate, framerate: fps, latencyMode: 'quality' });

  // The audio for the whole timeline is encoded first; it is small next to the video.
  if (audioPick) {
    const rate = audioPick.config.sampleRate;
    const channels = (await timelineAudio(options, rate, channelCount)) ?? [];
    const totalSamples = Math.round(totalSec * rate);
    let audioError: Error | null = null;
    const aenc = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (err) => {
        audioError = err instanceof Error ? err : new Error(String(err));
      },
    });
    aenc.configure(audioPick.config);
    const block = 4096;
    for (let start = 0; start < totalSamples; start += block) {
      throwIfAborted(options.signal);
      const n = Math.min(block, totalSamples - start);
      const planar = new Float32Array(n * channels.length);
      channels.forEach((ch, c) => {
        if (start < ch.length) planar.set(ch.subarray(start, Math.min(start + n, ch.length)), c * n);
      });
      const data = new AudioData({
        format: 'f32-planar',
        sampleRate: rate,
        numberOfFrames: n,
        numberOfChannels: channels.length,
        timestamp: Math.round((start / rate) * 1_000_000),
        data: planar,
      });
      aenc.encode(data);
      data.close();
      if (aenc.encodeQueueSize > 32) await new Promise((r) => setTimeout(r, 0));
    }
    await aenc.flush();
    aenc.close();
    if (audioError) throw audioError;
  }

  const frameDurationUs = Math.round(1_000_000 / fps);
  try {
    for (let i = 0; i < totalFrames; i++) {
      throwIfAborted(options.signal);
      if (encoderError) break;
      await painter.paint(i);
      const frame = new VideoFrame(canvas, { timestamp: i * frameDurationUs, duration: frameDurationUs });
      try {
        encoder.encode(frame, { keyFrame: i % keyFrameEvery === 0 });
      } finally {
        frame.close();
      }
      while (encoder.encodeQueueSize > 12 && !encoderError) {
        await new Promise((r) => setTimeout(r, 4));
      }
      if (i % 10 === 0 || i === totalFrames - 1) {
        options.onProgress?.((i + 1) / totalFrames);
        await new Promise((r) => setTimeout(r, 0)); // let the page repaint
      }
    }
  } finally {
    await painter.close();
  }
  if (encoderError) {
    encoder.close();
    throw encoderError;
  }

  await encoder.flush();
  encoder.close();
  muxer.finalize();

  if (options.writable) {
    await options.writable.close();
    return { blob: null, extension: 'mp4', hasAudio: Boolean(audioPick), totalSec, bytes: 0 };
  }
  const blob = new Blob([memoryTarget!.buffer], { type: 'video/mp4' });
  if (blob.size === 0) throw new Error('MP4 muxer produced an empty file (0 bytes).');
  return { blob, extension: 'mp4', hasAudio: Boolean(audioPick), totalSec, bytes: blob.size };
}

async function recordWithMediaRecorder(options: ExportOptions): Promise<ExportResult> {
  if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') {
    throw new Error('Video encoding is not supported in this browser.');
  }
  const fps = Math.max(15, Math.min(60, options.fps));
  const totalSec = totalTimelineSec(options);
  const totalFrames = Math.max(1, Math.round(fps * totalSec));

  const canvas = document.createElement('canvas');
  canvas.width = options.width;
  canvas.height = options.height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Could not initialize 2D export canvas.');
  const painter = makeTimelinePainter(ctx, options, fps);

  const stream = canvas.captureStream(fps);
  // play the mixed audio into the recording, so the WebM fallback is not silent either
  let audioCtx: AudioContext | null = null;
  let source: AudioBufferSourceNode | null = null;
  const rate = options.audio?.sampleRate ?? 48000;
  const mixed = await timelineAudio(options, rate, options.audio?.channels.length || 2);
  if (mixed && mixed[0].length) {
    audioCtx = new AudioContext({ sampleRate: rate });
    const buf = audioCtx.createBuffer(mixed.length, mixed[0].length, rate);
    mixed.forEach((c, i) => buf.copyToChannel(new Float32Array(c), i));
    source = audioCtx.createBufferSource();
    source.buffer = buf;
    const dest = audioCtx.createMediaStreamDestination();
    source.connect(dest);
    dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  }

  const mimeType = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
  const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };
  const stopped = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || 'video/webm' }));
    recorder.onerror = () => reject(new Error('MediaRecorder failed during export.'));
  });

  recorder.start(1000);
  source?.start();
  const t0 = performance.now();
  try {
    for (let i = 0; i < totalFrames; i++) {
      throwIfAborted(options.signal);
      await painter.paint(i);
      options.onProgress?.((i + 1) / totalFrames);
      const due = t0 + ((i + 1) * 1000) / fps;
      await new Promise((r) => setTimeout(r, Math.max(0, due - performance.now())));
    }
  } finally {
    await painter.close();
    recorder.stop();
    stream.getTracks().forEach((t) => t.stop());
    try {
      source?.stop();
    } catch {
      // already stopped
    }
    await audioCtx?.close();
  }
  const blob = await stopped;
  if (!blob || blob.size === 0) throw new Error('MediaRecorder produced an empty video file (0 bytes).');
  return { blob, extension: 'webm', hasAudio: Boolean(mixed), totalSec, bytes: blob.size };
}

/**
 * Renders the video. MP4 uses WebCodecs (faster than real time); WebM, or a browser without H.264 encoding, records in
 * real time with MediaRecorder. With `writable`, the MP4 streams into a file and has no length limit; without it,
 * the video is held in memory and capped at MAX_IN_MEMORY_BYTES.
 */
export async function exportScrollVideo(options: ExportOptions): Promise<ExportResult> {
  if (options.intro && !validIntroOutroDuration(options.intro.durationSec)) {
    throw new Error('The intro title card must be between 5 and 30 seconds. Update it in Intro / Outro Clips.');
  }
  if (options.outro && !validIntroOutroDuration(options.outro.durationSec)) {
    throw new Error('The outro title card must be between 5 and 30 seconds. Update it in Intro / Outro Clips.');
  }
  if (options.introMusic && !options.introClip && !options.intro) {
    throw new Error('Intro audio needs an intro clip or title card. Add one or remove the intro audio.');
  }
  if (options.outroMusic && !options.outroClip && !options.outro) {
    throw new Error('Outro audio needs an outro clip or title card. Add one or remove the outro audio.');
  }
  const format = options.exportFormat ?? 'mp4';
  if (!options.writable && estimateExportBytes(options) > MAX_IN_MEMORY_BYTES) {
    throw new Error(
      'This video is too long to build in memory. Choose "Save directly to a file" (Chrome or Edge), or lower the resolution or quality.'
    );
  }
  if (format === 'mp4') {
    const mp4 = await encodeMp4WithWebCodecs(options);
    if (mp4) {
      options.onProgress?.(1);
      return mp4;
    }
    if (options.writable) {
      throw new Error('This browser cannot encode H.264 MP4. Use Chrome or Edge, or export WebM.');
    }
  }
  const fallback = await recordWithMediaRecorder(options);
  options.onProgress?.(1);
  return fallback;
}
