import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import {
  layoutScrollText,
  type FontPresetKey,
  type GuidePositionKey,
  type MeasureContext,
  type TextAlignKey,
} from './layout';
import { drawScroll } from './draw';

export type ExportFormat = 'mp4' | 'webm';
export type CompressionPreset = 'balanced' | 'high' | 'compact';

export type ExportOptions = {
  markdown: string;
  width: number;
  height: number;
  fps: number;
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
  onProgress?: (fraction: number) => void;
};

export type ExportResult = {
  blob: Blob;
  extension: 'mp4' | 'webm';
};

function computeBitrate(
  width: number,
  height: number,
  fps: number,
  preset: CompressionPreset
): number {
  const pixelsPerSec = width * height * Math.max(15, fps);
  const factor =
    preset === 'high' ? 0.14 : preset === 'compact' ? 0.05 : 0.09;
  return Math.max(1_200_000, Math.min(24_000_000, Math.round(pixelsPerSec * factor)));
}

async function encodeMp4WithWebCodecs(
  options: ExportOptions
): Promise<ExportResult | null> {
  if (
    typeof VideoEncoder === 'undefined' ||
    typeof VideoFrame === 'undefined' ||
    typeof OffscreenCanvas === 'undefined'
  ) {
    return null;
  }

  const fps = Math.max(15, Math.min(60, options.fps));
  const durationSec = Math.max(1, options.durationSec);
  const totalFrames = Math.max(1, Math.round(fps * durationSec));
  const bitrate = computeBitrate(
    options.width,
    options.height,
    fps,
    options.compressionPreset ?? 'balanced'
  );
  const keyFrameEvery = Math.max(
    1,
    Math.round((options.keyFrameIntervalSec ?? 2) * fps)
  );

  const codecCandidates = ['avc1.42001f', 'avc1.4d401f', 'avc1.640028'];
  let chosenCodec: string | null = null;

  for (const codec of codecCandidates) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec,
        width: options.width,
        height: options.height,
        bitrate,
        framerate: fps,
      });
      if (support.supported) {
        chosenCodec = codec;
        break;
      }
    } catch {
      // try next codec
    }
  }

  if (!chosenCodec) return null;

  const canvas = new OffscreenCanvas(options.width, options.height);
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return null;

  ctx.textBaseline = 'top';
  const layout = layoutScrollText(
    options.markdown,
    ctx as unknown as MeasureContext,
    options.width,
    options.padding,
    {
      fontPreset: options.fontPreset,
      baseFontSize: options.baseFontSize,
      textAlign: options.textAlign,
      textColor: options.textColor,
      bgColor: options.bgColor,
      autoCapitalize: options.autoCapitalize,
    }
  );

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width: options.width,
      height: options.height,
    },
    fastStart: 'in-memory',
  });

  let encoderError: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      muxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });

  encoder.configure({
    codec: chosenCodec,
    width: options.width,
    height: options.height,
    bitrate,
    framerate: fps,
  });

  const frameDurationUs = Math.round(1_000_000 / fps);

  for (let i = 0; i < totalFrames; i++) {
    if (encoderError) {
      encoder.close();
      throw encoderError;
    }

    const progress = totalFrames > 1 ? i / (totalFrames - 1) : 0;
    drawScroll(ctx, layout, progress, options.width, options.height, options.bgColor, {
      fadeSize: options.fadeSize,
      fadeEnabled: options.fadeEnabled,
      mirrorHorizontal: options.mirrorHorizontal,
      mirrorVertical: options.mirrorVertical,
      guideEnabled: options.guideEnabled,
      guidePosition: options.guidePosition,
    });

    const frame = new VideoFrame(canvas, {
      timestamp: i * frameDurationUs,
      duration: frameDurationUs,
    });

    try {
      encoder.encode(frame, { keyFrame: i % keyFrameEvery === 0 });
    } finally {
      frame.close();

  while (encoder.encodeQueueSize > 8) {
    if (encoderError) {
      encoder.close();
      throw encoderError;
    }
    await new Promise((r) => setTimeout(r, 8));
  }

  if ((i + 1) % 120 === 0 && i < totalFrames - 1) {
    await encoder.flush();
  }    }
    await new Promise((r) => setTimeout(r, 2));

    if (i % 6 === 0 || i === totalFrames - 1) {
      options.onProgress?.((i + 1) / totalFrames);
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  await Promise.race([
    encoder.flush(),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("VideoEncoder flush timed out.")), 15000)
    ),
  ]);
  encoder.close();
  muxer.finalize();

  const mp4Blob = new Blob([target.buffer], { type: "video/mp4" });
  if (!mp4Blob || mp4Blob.size === 0) {
    throw new Error("MP4 muxer produced an empty file (0 bytes).");
  }

  return {
    blob: mp4Blob,
    extension: "mp4",
  };
}

async function recordWithMediaRecorder(
  options: ExportOptions
): Promise<ExportResult> {
  if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') {
    throw new Error('Video encoding is not supported in this browser.');
  }

  const fps = Math.max(15, Math.min(60, options.fps));
  const durationSec = Math.max(1, options.durationSec);
  const totalFrames = Math.max(1, Math.round(fps * durationSec));

  const canvas = document.createElement('canvas');
  canvas.width = options.width;
  canvas.height = options.height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Could not initialize 2D export canvas.');

  ctx.textBaseline = 'top';
  const layout = layoutScrollText(
    options.markdown,
    ctx as MeasureContext,
    options.width,
    options.padding,
    {
      fontPreset: options.fontPreset,
      baseFontSize: options.baseFontSize,
      textAlign: options.textAlign,
      textColor: options.textColor,
      bgColor: options.bgColor,
      autoCapitalize: options.autoCapitalize,
    }
  );

  const mimeTypes = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  const mimeType =
    mimeTypes.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';

  const stream = canvas.captureStream(fps);
  const recorder = mimeType
    ? new MediaRecorder(stream, { mimeType })
    : new MediaRecorder(stream);

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const stopped = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: recorder.mimeType || 'video/webm' }));
    };
    recorder.onerror = () => {
      reject(new Error('MediaRecorder failed during export.'));
    };
  });

  recorder.start();
  const stepMs = 1000 / fps;

  for (let i = 0; i < totalFrames; i++) {
    const progress = totalFrames > 1 ? i / (totalFrames - 1) : 0;
    drawScroll(ctx, layout, progress, options.width, options.height, options.bgColor, {
      fadeSize: options.fadeSize,
      fadeEnabled: options.fadeEnabled,
      mirrorHorizontal: options.mirrorHorizontal,
      mirrorVertical: options.mirrorVertical,
      guideEnabled: options.guideEnabled,
      guidePosition: options.guidePosition,
    });
    options.onProgress?.((i + 1) / totalFrames);
    await new Promise((r) => setTimeout(r, stepMs));
  }

  recorder.stop();
  stream.getTracks().forEach((t) => t.stop());
  const blob = await Promise.race([
    stopped,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("MediaRecorder stop timed out.")), 10000)
    ),
  ]);
  if (!blob || blob.size === 0) {
    throw new Error("MediaRecorder produced an empty video file (0 bytes).");
  }
  return { blob, extension: "webm" };
}

const MAX_SAFE_EXPORT_FRAMES = 9000;

export async function exportScrollVideo(
  options: ExportOptions
): Promise<ExportResult> {
  const format = options.exportFormat ?? 'mp4';
  const safeFps = Math.max(15, Math.min(60, options.fps ?? 30));
  const safeDur = Math.max(1, options.durationSec ?? 24);
  const estimatedFrames = Math.round(safeFps * safeDur);
  if (estimatedFrames > MAX_SAFE_EXPORT_FRAMES) {
    throw new Error(
      `Export requested ${estimatedFrames} frames (${safeDur}s at ${safeFps} FPS), which exceeds the ${MAX_SAFE_EXPORT_FRAMES}-frame safety limit to prevent system memory/GPU crashes. Lower Duration (sec) or FPS and try again.`
    );
  }

  if (format === 'mp4') {
    const mp4 = await encodeMp4WithWebCodecs(options);
    if (mp4) {
      options.onProgress?.(1);
      return mp4;
    }
  }

  const fallback = await recordWithMediaRecorder(options);
  options.onProgress?.(1);
  return fallback;
}
