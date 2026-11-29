import { speakWithKokoro, stopKokoroPlayback } from '@/lib/neuralTts';
export type NarratorGender = 'female' | 'male';
export type NarratorLocale = 'en-GB' | 'en-US';
export type CuratedVoiceId = 'uk-female' | 'uk-male' | 'us-female' | 'us-male';
export type ExportVoiceChoice = 'none' | CuratedVoiceId;
export type NarrationEngineMode = 'browser' | 'neural';

export interface CuratedVoicePreset {
  id: CuratedVoiceId;
  label: string;
  shortLabel: string;
  locale: NarratorLocale;
  gender: NarratorGender;
}

export interface ExportVoiceOption {
  id: ExportVoiceChoice;
  label: string;
  locale?: NarratorLocale;
  gender?: NarratorGender;
}

export type NeuralSynthesizedAudio =
  | string
  | AudioBuffer
  | HTMLAudioElement
  | { audioUrl?: string; audioBuffer?: AudioBuffer; audioElement?: HTMLAudioElement };

export type NeuralNarrationSynthesizer = (params: {
  text: string;
  preset: CuratedVoicePreset;
  rate: number;
  signal: AbortSignal;
}) => Promise<NeuralSynthesizedAudio | null | undefined> | NeuralSynthesizedAudio | null | undefined;

export type NarrationEngineChoice = 'browser' | 'neural';

export type NarrationOptions = {
  voiceId?: CuratedVoiceId;
  gender?: NarratorGender;
  locale?: NarratorLocale;
  rate?: number;
  engine?: NarrationEngineChoice;
  onStatus?: (message: string) => void;
};

export const MAX_NARRATION_RATE = 1.15;
export const MAX_NARRATED_SCROLL_SPEED_PX = 120;

export const CURATED_FOUR_VOICES: CuratedVoicePreset[] = [
  {
    id: 'uk-female',
    label: 'UK English · Female (Best Free)',
    shortLabel: 'UK Female',
    locale: 'en-GB',
    gender: 'female',
  },
  {
    id: 'uk-male',
    label: 'UK English · Male (Best Free)',
    shortLabel: 'UK Male',
    locale: 'en-GB',
    gender: 'male',
  },
  {
    id: 'us-female',
    label: 'US English · Female (Best Free)',
    shortLabel: 'US Female',
    locale: 'en-US',
    gender: 'female',
  },
  {
    id: 'us-male',
    label: 'US English · Male (Best Free)',
    shortLabel: 'US Male',
    locale: 'en-US',
    gender: 'male',
  },
];

const US_FEMALE_PRIORITY = [
  'ava',
  'aria',
  'jenny',
  'allison',
  'samantha',
  'zoe',
  'karen',
  'google us english',
];

const US_MALE_PRIORITY = [
  'guy',
  'davis',
  'andrew',
  'christopher',
  'matthew',
  'ryan',
  'alex',
  'google us english',
];

const UK_FEMALE_PRIORITY = [
  'serena',
  'libby',
  'sonia',
  'kate',
  'martha',
  'stephanie',
  'hazel',
  'google uk english female',
];

const UK_MALE_PRIORITY = [
  'ryan',
  'daniel',
  'arthur',
  'oliver',
  'google uk english male',
];

const FEMALE_GENERIC_HINTS = [
  'female',
  'woman',
  'girl',
  'ava',
  'aria',
  'jenny',
  'allison',
  'samantha',
  'zoe',
  'karen',
  'serena',
  'libby',
  'sonia',
  'kate',
  'martha',
  'stephanie',
  'hazel',
  'emma',
  'olivia',
  'claire',
];

const MALE_GENERIC_HINTS = [
  'male',
  'man',
  'guy',
  'davis',
  'andrew',
  'christopher',
  'matthew',
  'ryan',
  'alex',
  'daniel',
  'arthur',
  'oliver',
  'thomas',
  'liam',
];

const NATURAL_QUALITY_HINTS = [
  'natural',
  'neural',
  'enhanced',
  'premium',
  'online',
  'siri',
  'google',
  'microsoft',
];

const ROBOTIC_OR_NOVELTY_HINTS = [
  'espeak',
  'festival',
  'compact',
  'whisper',
  'zarvox',
  'trinoids',
  'cellos',
  'bells',
  'boing',
  'bubbles',
  'bad news',
  'bahh',
  'albert',
  'fred',
  'junior',
  'ralph',
  'organ',
  'wobble',
  'superstar',
];

let cachedVoices: SpeechSynthesisVoice[] = [];
let activeAbortController: AbortController | null = null;
let activeAudioElement: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;
let activeBufferSource: AudioBufferSourceNode | null = null;
let activeAudioContext: AudioContext | null = null;

function refreshVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return cachedVoices;
  }
  const list = window.speechSynthesis.getVoices();
  if (list && list.length > 0) {
    cachedVoices = list;
  }
  return cachedVoices.length > 0 ? cachedVoices : list;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  refreshVoices();
  window.speechSynthesis.addEventListener('voiceschanged', () => {
    refreshVoices();
  });
}

function stopActiveAudioPlayback(): void {
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  if (activeAudioElement) {
    try {
      activeAudioElement.pause();
      activeAudioElement.src = '';
    } catch {
      // Ignore media cleanup errors
    }
    activeAudioElement = null;
  }
  if (activeObjectUrl && typeof URL !== 'undefined') {
    try {
      URL.revokeObjectURL(activeObjectUrl);
    } catch {
      // Ignore revoke errors
    }
    activeObjectUrl = null;
  }
  if (activeBufferSource) {
    try {
      activeBufferSource.stop();
      activeBufferSource.disconnect();
    } catch {
      // Ignore already-stopped source errors
    }
    activeBufferSource = null;
  }
  if (activeAudioContext) {
    try {
      void activeAudioContext.close();
    } catch {
      // Ignore context close errors
    }
    activeAudioContext = null;
  }
}

export function cleanTextForNarration(markdown: string): string {
  const normalized = markdown.replace(/\r\n/g, '\n');

  // Remove a trailing Sources / References / Bibliography section at the end of the text
  // while keeping inline citations in the body intact.
  const withoutTrailingSources = normalized.replace(
    /(?:^|\n)(?:#{1,6}\s*|\*\*|__)?(?:sources?|references?|works\s+cited|bibliography)(?::|\*\*\s*:?|\s*$)\s*\n[\s\S]*$/im,
    ''
  );

  return withoutTrailingSources
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n+/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitIntoChunks(text: string, maxLen = 260): string[] {
  const sentences = text.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) ?? [text];
  const chunks: string[] = [];
  let current = '';

  for (const raw of sentences) {
    const part = raw.trim();
    if (!part) continue;
    if ((current + ' ' + part).trim().length <= maxLen) {
      current = current ? `${current} ${part}` : part;
    } else {
      if (current) chunks.push(current);
      if (part.length <= maxLen) {
        current = part;
      } else {
        const words = part.split(/\s+/);
        let slice = '';
        for (const w of words) {
          if ((slice + ' ' + w).trim().length <= maxLen) {
            slice = slice ? `${slice} ${w}` : w;
          } else {
            if (slice) chunks.push(slice);
            slice = w;
          }
        }
        current = slice;
      }
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

export function resolveCuratedPreset(input?: {
  voiceId?: CuratedVoiceId;
  gender?: NarratorGender;
  locale?: NarratorLocale;
}): CuratedVoicePreset {
  if (input?.voiceId) {
    const matched = CURATED_FOUR_VOICES.find((v) => v.id === input.voiceId);
    if (matched) return matched;
  }

  const locale: NarratorLocale = input?.locale === 'en-GB' ? 'en-GB' : 'en-US';
  const gender: NarratorGender = input?.gender === 'male' ? 'male' : 'female';

  if (locale === 'en-GB') {
    return gender === 'male' ? CURATED_FOUR_VOICES[3] : CURATED_FOUR_VOICES[2];
  }
  return gender === 'male' ? CURATED_FOUR_VOICES[1] : CURATED_FOUR_VOICES[0];
}

function priorityListFor(voiceId: CuratedVoiceId): string[] {
  switch (voiceId) {
    case 'us-female':
      return US_FEMALE_PRIORITY;
    case 'us-male':
      return US_MALE_PRIORITY;
    case 'uk-female':
      return UK_FEMALE_PRIORITY;
    case 'uk-male':
      return UK_MALE_PRIORITY;
  }
}

export function selectCuratedNarratorVoice(
  preset: CuratedVoicePreset,
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;

  const targetLangPrefix = preset.locale.toLowerCase();
  const targetLangRoot = targetLangPrefix.split('-')[0];
  const priorityList = priorityListFor(preset.id);

  const matchesAny = (label: string, items: readonly string[]): boolean =>
    items.some((needle) => needle && label.includes(needle.toLowerCase()));

  const extraMaleNames = ['daniel', 'reed', 'rishi', 'oliver', 'arthur', 'alex', 'guy', 'davis'];

  const isMaleVoice = (voice: SpeechSynthesisVoice): boolean => {
    const label = `${voice.name} ${voice.voiceURI}`.toLowerCase();
    if (
      matchesAny(label, FEMALE_GENERIC_HINTS) ||
      matchesAny(label, US_FEMALE_PRIORITY) ||
      matchesAny(label, UK_FEMALE_PRIORITY)
    ) {
      return false;
    }
    return (
      matchesAny(label, MALE_GENERIC_HINTS) ||
      matchesAny(label, US_MALE_PRIORITY) ||
      matchesAny(label, UK_MALE_PRIORITY) ||
      matchesAny(label, extraMaleNames)
    );
  };

  const isFemaleVoice = (voice: SpeechSynthesisVoice): boolean => {
    const label = `${voice.name} ${voice.voiceURI}`.toLowerCase();
    if (
      matchesAny(label, MALE_GENERIC_HINTS) ||
      matchesAny(label, US_MALE_PRIORITY) ||
      matchesAny(label, UK_MALE_PRIORITY) ||
      matchesAny(label, extraMaleNames)
    ) {
      return false;
    }
    return (
      matchesAny(label, FEMALE_GENERIC_HINTS) ||
      matchesAny(label, US_FEMALE_PRIORITY) ||
      matchesAny(label, UK_FEMALE_PRIORITY)
    );
  };

  const genderPool =
    preset.gender === 'male'
      ? voices.filter(isMaleVoice)
      : voices.filter(isFemaleVoice);

  const englishGenderPool = genderPool.filter((v) =>
    v.lang.toLowerCase().replace('_', '-').startsWith('en')
  );

  const pool =
    englishGenderPool.length > 0
      ? englishGenderPool
      : genderPool.length > 0
        ? genderPool
        : voices;

  const scored = pool.map((voice) => {
    const label = `${voice.name} ${voice.voiceURI}`.toLowerCase();
    const langNormalized = voice.lang.toLowerCase().replace('_', '-');
    let score = 0;

    if (langNormalized === targetLangPrefix) {
      score += 16;
    } else if (langNormalized.startsWith(targetLangRoot)) {
      score += 8;
    }

    if (matchesAny(label, NATURAL_QUALITY_HINTS)) {
      score += 14;
    }
    if (!voice.localService) {
      score += 5;
    }
    if (matchesAny(label, ROBOTIC_OR_NOVELTY_HINTS)) {
      score -= 60;
    }

    const pIdx = priorityList.findIndex((needle) => label.includes(needle.toLowerCase()));
    if (pIdx !== -1) {
      score += Math.max(15, 35 - pIdx * 2);
    }

    if (preset.gender === 'male') {
      const mIdx = [...UK_MALE_PRIORITY, ...US_MALE_PRIORITY, ...extraMaleNames].findIndex(
        (needle) => label.includes(needle.toLowerCase())
      );
      if (mIdx !== -1) score += 20;
    } else {
      const fIdx = [...UK_FEMALE_PRIORITY, ...US_FEMALE_PRIORITY].findIndex((needle) =>
        label.includes(needle.toLowerCase())
      );
      if (fIdx !== -1) score += 20;
      if (preset.gender === 'female') {
        if (label.includes('samantha')) score += 18;
        if (['flo', 'sandy', 'shelley', 'kathy', 'junior'].some((h) => label.includes(h))) score -= 18;
      }
    }

    return { voice, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.voice ?? pool[0] ?? null;
}

export function selectNarratorVoice(
  genderOrPreset: NarratorGender | CuratedVoicePreset,
  voices: SpeechSynthesisVoice[],
  locale?: NarratorLocale
): SpeechSynthesisVoice | null {
  const preset =
    typeof genderOrPreset === 'string'
      ? resolveCuratedPreset({ gender: genderOrPreset, locale })
      : genderOrPreset;
  return selectCuratedNarratorVoice(preset, voices);
}

export function getAvailableExportVoices(): ExportVoiceOption[] {
  return [
    { id: 'none', label: 'No Narrated Voice in Export (Silent)' },
    ...CURATED_FOUR_VOICES.map((v) => ({
      id: v.id,
      label: `${v.label} — Export Track Only (Speaker Muted)`,
      locale: v.locale,
      gender: v.gender,
    })),
  ];
}


let narrationKeepAliveId: number | null = null;
let narrationWatchdogId: number | null = null;
let narrationSessionId = 0;

function clearNarrationTimers(): void {
if (typeof window === 'undefined') return;
if (narrationKeepAliveId !== null) {
window.clearInterval(narrationKeepAliveId);
narrationKeepAliveId = null;
}
if (narrationWatchdogId !== null) {
window.clearTimeout(narrationWatchdogId);
narrationWatchdogId = null;
}
}

function startNarrationKeepAlive(sessionId: number): void {
if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
if (narrationKeepAliveId !== null) {
window.clearInterval(narrationKeepAliveId);
}
narrationKeepAliveId = window.setInterval(() => {
if (sessionId !== narrationSessionId) {
  clearNarrationTimers();
  return;
}
const synth = window.speechSynthesis;
if (synth.paused) {
  synth.resume();
}
}, 4000);
}

export function stopScrollNarration(): void {
narrationSessionId += 1;
clearNarrationTimers();
stopActiveAudioPlayback();
if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
return;
}
window.speechSynthesis.cancel();
}

function speakWithBrowserSpeech(
cleanedText: string,
preset: CuratedVoicePreset,
clampedRate: number
): boolean {
if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
return false;
}

const chunks = splitIntoChunks(cleanedText, 220);
if (chunks.length === 0) return false;

const sessionId = narrationSessionId;

if (window.speechSynthesis.paused) {
window.speechSynthesis.resume();
}

const voices = refreshVoices();
const chosenVoice = selectCuratedNarratorVoice(preset, voices);
startNarrationKeepAlive(sessionId);

const speakChunkAt = (index: number): void => {
if (sessionId !== narrationSessionId) return;
if (index >= chunks.length) {
  clearNarrationTimers();
  return;
}

let advanced = false;
const goNext = () => {
  if (advanced || sessionId !== narrationSessionId) return;
  advanced = true;
  if (narrationWatchdogId !== null) {
    window.clearTimeout(narrationWatchdogId);
    narrationWatchdogId = null;
  }
  window.setTimeout(() => speakChunkAt(index + 1), 25);
};

const chunkText = chunks[index];
const utterance = new SpeechSynthesisUtterance(chunkText);
if (chosenVoice) {
  utterance.voice = chosenVoice;
} else {
  utterance.lang = preset.locale;
}
utterance.rate = clampedRate;
utterance.pitch = preset.gender === 'female' ? 0.97 : 0.92;
utterance.onend = goNext;
utterance.onerror = goNext;

const estimatedMs = Math.max(
  3500,
  Math.min(
    25000,
    Math.round(((chunkText.length / 13) / Math.max(0.5, clampedRate)) * 1000) + 3000
  )
);
narrationWatchdogId = window.setTimeout(() => {
  if (advanced || sessionId !== narrationSessionId) return;
  if (window.speechSynthesis.paused) {
    window.speechSynthesis.resume();
  }
  if (!window.speechSynthesis.speaking && !window.speechSynthesis.pending) {
    goNext();
  }
}, estimatedMs);

try {
  window.speechSynthesis.speak(utterance);
} catch {
  goNext();
}
};

speakChunkAt(0);
return true;
}

async function playSynthesizedAudio(
  result: NeuralSynthesizedAudio,
  clampedRate: number,
  signal: AbortSignal
): Promise<boolean> {
  if (typeof window === 'undefined' || signal.aborted) return false;

  if (typeof HTMLAudioElement !== 'undefined' && result instanceof HTMLAudioElement) {
    activeAudioElement = result;
    result.playbackRate = clampedRate;
    await result.play();
    return true;
  }

  if (typeof AudioBuffer !== 'undefined' && result instanceof AudioBuffer) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;
    const ctx = new AudioCtx();
    activeAudioContext = ctx;
    const source = ctx.createBufferSource();
    source.buffer = result;
    source.playbackRate.value = clampedRate;
    source.connect(ctx.destination);
    activeBufferSource = source;
    source.start(0);
    return true;
  }

  if (typeof result === 'string' && result.trim().length > 0) {
    const audio = new Audio(result);
    activeAudioElement = audio;
    audio.playbackRate = clampedRate;
    await audio.play();
    return true;
  }

  if (result && typeof result === 'object' && !(result instanceof AudioBuffer) && !(result instanceof HTMLAudioElement)) {
    const payload = result as {
      audioUrl?: string;
      audioBuffer?: AudioBuffer;
      audioElement?: HTMLAudioElement;
    };
    if (payload.audioElement) {
      payload.audioElement.playbackRate = clampedRate;
      activeAudioElement = payload.audioElement;
      await payload.audioElement.play();
      return true;
    }
    if (payload.audioBuffer) {
      return playSynthesizedAudio(payload.audioBuffer, clampedRate, signal);
    }
    if (payload.audioUrl) {
      return playSynthesizedAudio(payload.audioUrl, clampedRate, signal);
    }
  }

  return false;
}

export function speakScrollText(
  markdown: string,
  options: NarrationOptions = {}
): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  const cleaned = cleanTextForNarration(markdown);
  if (!cleaned) return false;

  const preset = resolveCuratedPreset(options);
  const clampedRate = Math.max(
    0.7,
    Math.min(MAX_NARRATION_RATE, options.rate ?? 0.94)
  );

  stopScrollNarration();
  const sessionId = narrationSessionId;

  if (options.engine === 'neural') {
    void speakWithKokoro({
      text: cleaned,
      preset,
      rate: clampedRate,
      onStatus: options.onStatus,
    }).then((res) => {
      if (sessionId !== narrationSessionId) return;
      if (!res.ok) {
        options.onStatus?.(
          `Neural fallback (${res.reason ?? 'unavailable'}) — using Browser Speech.`
        );
        speakWithBrowserSpeech(cleaned, preset, clampedRate);
      }
    });
    return true;
  }

  return speakWithBrowserSpeech(cleaned, preset, clampedRate);
}

export function estimateNarratedDurationSec(
  markdown: string,
  rate: number = 0.94
): number {
  const cleaned = cleanTextForNarration(markdown);
  if (!cleaned) return 5;
  const words = cleaned.split(/\s+/).filter(Boolean).length;
  const safeRate = Math.max(
    0.7,
    Math.min(MAX_NARRATION_RATE, Number(rate) || 0.94)
  );
  const speakingWordsPerSec = (145 / 60) * safeRate;
  return Math.min(
    600,
    Math.max(5, Math.round(words / Math.max(0.5, speakingWordsPerSec)))
  );
}

export function prepareSilentExportNarrationTrack(params: {
  markdown: string;
  voiceChoice: ExportVoiceChoice;
  durationSec: number;
}): {
  enabled: boolean;
  voiceChoice: ExportVoiceChoice;
  preset: CuratedVoicePreset | null;
  cleanedScript: string;
  durationSec: number;
  audibleSpeakerPlayback: false;
} {
  stopScrollNarration();

  const enabled = params.voiceChoice !== 'none';
  const preset = enabled
    ? resolveCuratedPreset({
        voiceId:
          params.voiceChoice === 'us-female' ||
          params.voiceChoice === 'us-male' ||
          params.voiceChoice === 'uk-female' ||
          params.voiceChoice === 'uk-male'
            ? params.voiceChoice
            : 'us-female',
      })
    : null;
  const cleanedScript = enabled ? cleanTextForNarration(params.markdown) : '';

  return {
    enabled,
    voiceChoice: params.voiceChoice,
    preset,
    cleanedScript,
    durationSec: Math.max(1, params.durationSec),
    audibleSpeakerPlayback: false,
  };
}
