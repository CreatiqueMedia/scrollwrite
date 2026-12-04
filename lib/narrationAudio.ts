'use client';

import { CURATED_FOUR_VOICES, MAX_NARRATION_RATE, type CuratedVoiceId } from '@/lib/narration';
import { synthesizeWithKokoro } from '@/lib/neuralTts';
import type { ExportAudio } from '@/lib/export';

/** One spoken passage and where it sits in the narration (seconds from the start of the narration). */
export type NarrationSegment = { text: string; startSec: number; endSec: number };

export type NarrationTrack = {
  samples: Float32Array;
  sampleRate: number;
  durationSec: number;
  segments: NarrationSegment[];
};

const PAUSE_SEC = 0.45;
const MIX_RATE = 48000;

/** Paragraph-sized passages of plain speakable text (markdown stripped, a trailing Sources section dropped). */
export function narrationPassages(markdown: string): string[] {
  const body = markdown
    .replace(/\r\n/g, '\n')
    .replace(/(?:^|\n)(?:#{1,6}\s*|\*\*|__)?(?:sources?|references?|works\s+cited|bibliography)(?::|\*\*\s*:?|\s*$)\s*\n[\s\S]*$/im, '');
  const out: string[] = [];
  for (const block of body.split(/\n{2,}/)) {
    const text = block
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/^\s*[-*+]\s+/gm, '')
      .replace(/^\s*\d+\.\s+/gm, '')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/_([^_]+)_/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;
    // Kokoro reads best in passages of a few sentences; split long paragraphs at sentence ends.
    if (text.length <= 420) {
      out.push(text);
      continue;
    }
    let cur = '';
    for (const s of text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [text]) {
      if ((cur + s).length > 420 && cur) {
        out.push(cur.trim());
        cur = s;
      } else {
        cur += s;
      }
    }
    if (cur.trim()) out.push(cur.trim());
  }
  return out;
}

/** Speaks the whole text with the local Kokoro neural voice and returns the joined samples with passage timings. */
export async function synthesizeNarration(params: {
  markdown: string;
  voiceId: CuratedVoiceId;
  rate: number;
  onProgress?: (fraction: number, status: string) => void;
  signal?: AbortSignal;
}): Promise<NarrationTrack> {
  const passages = narrationPassages(params.markdown);
  if (passages.length === 0) throw new Error('There is no text to narrate.');
  const preset = CURATED_FOUR_VOICES.find((v) => v.id === params.voiceId) ?? CURATED_FOUR_VOICES[0];
  const rate = Math.max(0.7, Math.min(MAX_NARRATION_RATE, params.rate));

  const pieces: Float32Array[] = [];
  const segments: NarrationSegment[] = [];
  let sampleRate = 24000;
  let cursor = 0;
  for (let i = 0; i < passages.length; i++) {
    if (params.signal?.aborted) throw new DOMException('Narration cancelled.', 'AbortError');
    params.onProgress?.(i / passages.length, `Narrating passage ${i + 1} of ${passages.length}...`);
    const { samples, sampleRate: sr } = await synthesizeWithKokoro({
      text: passages[i],
      preset,
      rate,
      onStatus: (m) => m && params.onProgress?.(i / passages.length, m),
    });
    sampleRate = sr;
    const start = cursor / sr;
    pieces.push(samples);
    cursor += samples.length;
    segments.push({ text: passages[i], startSec: start, endSec: cursor / sr });
    const gap = new Float32Array(Math.round(PAUSE_SEC * sr));
    pieces.push(gap);
    cursor += gap.length;
  }
  const joined = new Float32Array(cursor);
  let at = 0;
  for (const p of pieces) {
    joined.set(p, at);
    at += p.length;
  }
  params.onProgress?.(1, 'Narration ready.');
  return { samples: joined, sampleRate, durationSec: cursor / sampleRate, segments };
}

/** Decodes a music file (mp3, wav, m4a, ogg...) chosen by the user. */
export async function decodeAudioFile(file: Blob): Promise<AudioBuffer> {
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  try {
    return await ctx.decodeAudioData(await file.arrayBuffer());
  } finally {
    void ctx.close();
  }
}

function resampleLinear(ch: Float32Array, from: number, to: number): Float32Array {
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
 * Lays the narration and an optional looping music bed onto the video's timeline, as 48 kHz stereo.
 * With ducking, the music drops under the voice and comes back up in the pauses.
 */
export function mixTimeline(params: {
  totalSec: number;
  narration?: NarrationTrack | null;
  narrationStartSec?: number;
  music?: AudioBuffer | null;
  musicVolume?: number;
  ducking?: boolean;
  fadeOutSec?: number;
}): ExportAudio {
  const n = Math.max(1, Math.round(params.totalSec * MIX_RATE));
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  let voice: Float32Array | null = null;
  const voiceStart = Math.round((params.narrationStartSec ?? 0) * MIX_RATE);

  if (params.narration) {
    voice = resampleLinear(params.narration.samples, params.narration.sampleRate, MIX_RATE);
    for (let i = 0; i < voice.length && voiceStart + i < n; i++) {
      left[voiceStart + i] += voice[i];
      right[voiceStart + i] += voice[i];
    }
  }

  if (params.music) {
    const vol = Math.max(0, Math.min(1, params.musicVolume ?? 0.25));
    const mL = resampleLinear(params.music.getChannelData(0), params.music.sampleRate, MIX_RATE);
    const mR = params.music.numberOfChannels > 1 ? resampleLinear(params.music.getChannelData(1), params.music.sampleRate, MIX_RATE) : mL;
    const attack = Math.exp(-1 / (0.05 * MIX_RATE));
    const release = Math.exp(-1 / (0.6 * MIX_RATE));
    const fadeOut = Math.round((params.fadeOutSec ?? 2) * MIX_RATE);
    let env = 0;
    for (let i = 0; i < n; i++) {
      let gain = vol;
      if (params.ducking && voice) {
        const vi = i - voiceStart;
        const level = vi >= 0 && vi < voice.length ? Math.abs(voice[vi]) : 0;
        env = level > env ? attack * env + (1 - attack) * level : release * env + (1 - release) * level;
        gain *= 1 - 0.75 * Math.min(1, env * 8);
      }
      if (i > n - fadeOut) gain *= (n - i) / fadeOut;
      const k = i % mL.length;
      left[i] += mL[k] * gain;
      right[i] += mR[k] * gain;
    }
  }

  for (let i = 0; i < n; i++) {
    left[i] = Math.max(-1, Math.min(1, left[i]));
    right[i] = Math.max(-1, Math.min(1, right[i]));
  }
  return { channels: [left, right], sampleRate: MIX_RATE };
}
