import type { NarrationSegment } from '@/lib/narrationAudio';

export type CaptionCue = { startSec: number; endSec: number; text: string };

function stamp(sec: number, sep: ',' | '.'): string {
  const ms = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const r = ms % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${sep}${String(r).padStart(3, '0')}`;
}

/** Splits a passage into caption-sized lines (about 2 short lines each), spread over its time by length. */
function splitCue(text: string, startSec: number, endSec: number, maxChars = 84): CaptionCue[] {
  const words = text.split(/\s+/).filter(Boolean);
  const chunks: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > maxChars && cur) {
      chunks.push(cur);
      cur = w;
    } else {
      cur = (cur + ' ' + w).trim();
    }
  }
  if (cur) chunks.push(cur);
  const total = chunks.reduce((s, c) => s + c.length, 0) || 1;
  let t = startSec;
  return chunks.map((c) => {
    const d = ((endSec - startSec) * c.length) / total;
    const cue = { startSec: t, endSec: t + d, text: c };
    t += d;
    return cue;
  });
}

/** Cues from real narration timings, shifted by where the narration starts in the video. */
export function cuesFromNarration(segments: NarrationSegment[], offsetSec: number): CaptionCue[] {
  return segments.flatMap((s) => splitCue(s.text, s.startSec + offsetSec, s.endSec + offsetSec));
}

/** Without narration: cues spread over the scroll by text length (an estimate, labelled as such in the UI). */
export function cuesFromText(passages: string[], startSec: number, durationSec: number): CaptionCue[] {
  const total = passages.reduce((s, p) => s + p.length, 0) || 1;
  let t = startSec;
  return passages.flatMap((p) => {
    const d = (durationSec * p.length) / total;
    const cues = splitCue(p, t, t + d);
    t += d;
    return cues;
  });
}

export function toSrt(cues: CaptionCue[]): string {
  return cues.map((c, i) => `${i + 1}\n${stamp(c.startSec, ',')} --> ${stamp(c.endSec, ',')}\n${c.text}\n`).join('\n');
}

export function toVtt(cues: CaptionCue[]): string {
  return 'WEBVTT\n\n' + cues.map((c) => `${stamp(c.startSec, '.')} --> ${stamp(c.endSec, '.')}\n${c.text}\n`).join('\n');
}
