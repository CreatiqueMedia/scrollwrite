/// <reference lib="webworker" />

import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import {
  layoutScrollText,
  type FontPresetKey,
  type GuidePositionKey,
  type MeasureContext,
  type TextAlignKey,
} from '../lib/layout';
import { drawScroll } from '../lib/draw';
import type { CompressionPreset, ExportFormat } from '../lib/export';

export type WorkerExportRequest = {
  type: 'export';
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
};

declare const self: DedicatedWorkerGlobalScope;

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

self.onmessage = async (event: MessageEvent<WorkerExportRequest>) => {
  const msg = event.data;
  if (!msg || msg.type !== 'export') return;

  try {
    if (
      typeof VideoEncoder === 'undefined' ||
      typeof VideoFrame === 'undefined' ||
      typeof OffscreenCanvas === 'undefined'
    ) {
      self.postMessage({ type: 'fallback-main-thread' });
      return;
    }

    const fps = Math.max(15, Math.min(60, msg.fps));
    const durationSec = Math.max(1, msg.durationSec);
    const totalFrames = Math.max(1, Math.round(fps * durationSec));
    const bitrate = computeBitrate(
      msg.width,
      msg.height,
      fps,
      msg.compressionPreset ?? 'balanced'
    );
    const keyFrameEvery = Math.max(
      1,
      Math.round((msg.keyFrameIntervalSec ?? 2) * fps)
    );

    const codecs = ['avc1.42001f', 'avc1.4d401f', 'avc1.640028'];
    let chosenCodec: string | null = null;
    for (const codec of codecs) {
      const check = await VideoEncoder.isConfigSupported({
        codec,
        width: msg.width,
        height: msg.height,
        bitrate,
        framerate: fps,
      });
      if (check.supported) {
        chosenCodec = codec;
        break;
      }
    }

    if (!chosenCodec) {
      self.postMessage({ type: 'fallback-main-thread' });
      return;
    }

    const canvas = new OffscreenCanvas(msg.width, msg.height);
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      self.postMessage({ type: 'fallback-main-thread' });
      return;
    }

    ctx.textBaseline = 'top';
    const layout = layoutScrollText(
      msg.markdown,
      ctx as unknown as MeasureContext,
      msg.width,
      msg.padding,
      {
        fontPreset: msg.fontPreset,
        baseFontSize: msg.baseFontSize,
        textAlign: msg.textAlign,
        textColor: msg.textColor,
        bgColor: msg.bgColor,
        autoCapitalize: msg.autoCapitalize,
      }
    );

    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: {
        codec: 'avc',
        width: msg.width,
        height: msg.height,
      },
      fastStart: 'in-memory',
    });

    const encoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (err) => {
        self.postMessage({
          type: 'error',
          error: err instanceof Error ? err.message : String(err),
        });
      },
    });

    encoder.configure({
      codec: chosenCodec,
      width: msg.width,
      height: msg.height,
      bitrate,
      framerate: fps,
    });

    const frameDurationUs = Math.round(1_000_000 / fps);

    for (let i = 0; i < totalFrames; i++) {
      const progress = totalFrames > 1 ? i / (totalFrames - 1) : 0;
      drawScroll(ctx, layout, progress, msg.width, msg.height, msg.bgColor, {
        fadeSize: msg.fadeSize,
        fadeEnabled: msg.fadeEnabled,
        mirrorHorizontal: msg.mirrorHorizontal,
        mirrorVertical: msg.mirrorVertical,
        guideEnabled: msg.guideEnabled,
        guidePosition: msg.guidePosition,
      });

      const frame = new VideoFrame(canvas, {
        timestamp: i * frameDurationUs,
        duration: frameDurationUs,
      });
      while (encoder.encodeQueueSize > 2) {
      await new Promise((r) => setTimeout(r, 12));
    }
      try {
      encoder.encode(frame, { keyFrame: i % keyFrameEvery === 0 });
    } finally {
      frame.close();
    }
    await new Promise((r) => setTimeout(r, 2));

      if (i % 6 === 0 || i === totalFrames - 1) {
        self.postMessage({ type: 'progress', progress: (i + 1) / totalFrames });
      }
    }

    await encoder.flush();
    encoder.close();
    muxer.finalize();

    const blob = new Blob([target.buffer], { type: 'video/mp4' });
    self.postMessage({ type: 'done', blob, extension: 'mp4' });
  } catch (err) {
    self.postMessage({
      type: 'error',
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
