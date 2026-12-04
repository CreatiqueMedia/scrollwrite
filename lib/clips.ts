'use client';

import { ALL_FORMATS, AudioBufferSink, BlobSource, CanvasSink, Input } from 'mediabunny';

/**
 * A video clip (intro, outro, sponsor spot) joined to the scroll video entirely in the browser: Mediabunny decodes it
 * with WebCodecs, its frames are fitted to the project size and its sound is resampled to the export's rate, and the
 * whole timeline goes through one encoder. No FFmpeg and no server: the file never leaves the computer.
 */
export type ClipSource = {
  file: Blob;
  name: string;
  durationSec: number;
  width: number;
  height: number;
  hasAudio: boolean;
};

function open(file: Blob): Input {
  return new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
}

/** Reads a clip's length, size and sound; throws a plain-language error when this browser cannot decode it. */
export async function probeClip(file: File): Promise<ClipSource> {
  const input = open(file);
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) throw new Error(`${file.name} has no video track.`);
    if (!(await video.canDecode())) {
      throw new Error(`This browser cannot decode the video in ${file.name} (${video.codec ?? 'unknown codec'}). Use an H.264 MP4, or try Chrome or Edge.`);
    }
    const audio = await input.getPrimaryAudioTrack();
    if (audio && !(await audio.canDecode())) {
      throw new Error(`This browser cannot decode the audio in ${file.name} (${audio.codec ?? 'unknown codec'}). Try another browser or a clip with AAC audio.`);
    }
    const hasAudio = Boolean(audio);
    const start = await video.getFirstTimestamp();
    const durationSec = (await input.computeDuration()) - Math.max(0, start);
    if (!(durationSec > 0)) throw new Error(`${file.name} has no playable length.`);
    return { file, name: file.name, durationSec, width: await video.getDisplayWidth(), height: await video.getDisplayHeight(), hasAudio };
  } finally {
    input.dispose();
  }
}

/**
 * Yields the clip's frame for every output frame (frame i at i / fps seconds), fitted inside width x height
 * (letterboxed, never stretched). The caller draws each canvas before asking for the next.
 */
export async function* clipFrames(clip: ClipSource, width: number, height: number, fps: number, frameCount: number): AsyncGenerator<CanvasImageSource | null> {
  const input = open(clip.file);
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) return;
    const start = Math.max(0, await video.getFirstTimestamp());
    const sink = new CanvasSink(video, { width, height, fit: 'contain', poolSize: 2 });
    const times = (function* () {
      for (let i = 0; i < frameCount; i++) yield start + i / fps;
    })();
    let last: CanvasImageSource | null = null;
    for await (const wrapped of sink.canvasesAtTimestamps(times)) {
      if (wrapped) last = wrapped.canvas;
      yield last;
    }
  } finally {
    input.dispose();
  }
}

/** The clip's sound at `sampleRate`, as `channels` planar Float32Arrays exactly `lengthSec` long (silence if none). */
export async function clipAudio(clip: ClipSource, sampleRate: number, channels: number, lengthSec: number): Promise<Float32Array[]> {
  const total = Math.max(0, Math.round(lengthSec * sampleRate));
  const out = Array.from({ length: channels }, () => new Float32Array(total));
  if (!clip.hasAudio || total === 0) return out;
  const input = open(clip.file);
  try {
    const audio = await input.getPrimaryAudioTrack();
    const video = await input.getPrimaryVideoTrack();
    if (!audio) return out;
    const start = Math.max(0, video ? await video.getFirstTimestamp() : await audio.getFirstTimestamp());
    const sink = new AudioBufferSink(audio);
    for await (const { buffer, timestamp } of sink.buffers()) {
      const ratio = buffer.sampleRate / sampleRate;
      const at = Math.round((timestamp - start) * sampleRate);
      const n = Math.floor(buffer.length / ratio);
      for (let c = 0; c < channels; c++) {
        // mono clips feed every channel; extra source channels beyond the export's are dropped
        const src = buffer.getChannelData(Math.min(c, buffer.numberOfChannels - 1));
        const dst = out[c];
        for (let i = 0; i < n; i++) {
          const o = at + i;
          if (o < 0) continue;
          if (o >= total) break;
          const x = i * ratio;
          const i0 = Math.floor(x);
          const i1 = Math.min(src.length - 1, i0 + 1);
          dst[o] = src[i0] + (src[i1] - src[i0]) * (x - i0);
        }
      }
      if (at >= total) break;
    }
  } finally {
    input.dispose();
  }
  return out;
}
