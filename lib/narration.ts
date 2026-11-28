export type NarratorGender = 'female' | 'male';
export type NarratorLocale = 'en-US' | 'en-GB';
export type CuratedVoiceId = 'us-female' | 'us-male' | 'uk-female' | 'uk-male';
export type ExportVoiceChoice = 'none' | CuratedVoiceId;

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

export type NarrationOptions = {
  voiceId?: CuratedVoiceId;
  gender?: NarratorGender;
  locale?: NarratorLocale;
  rate?: number;
};

export const MAX_NARRATION_RATE = 1.15;
export const MAX_NARRATED_SCROLL_SPEED_PX = 120;

export const CURATED_FOUR_VOICES: CuratedVoicePreset[] = [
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
];

const US_FEMALE_PRIORITY = [
  'samantha',
  'kathy',
  'ava',
  'aria',
  'jenny',
  'allison',
  'zoe',
  'flo (english (us))',
  'grandma (english (us))',
  'sandy (english (us))',
  'google us english',
];

const US_MALE_PRIORITY = [
  'alex',
  'guy',
  'davis',
  'andrew',
  'christopher',
  'matthew',
  'ryan',
  'reed (english (us))',
  'eddy (english (us))',
  'rocko (english (us))',
  'grandpa (english (us))',
  'daniel',
];

const UK_FEMALE_PRIORITY = [
  'serena',
  'libby',
  'sonia',
  'kate',
  'martha',
  'stephanie',
  'hazel',
  'flo (english (uk))',
  'grandma (english (uk))',
  'sandy (english (uk))',
  'google uk english female',
];

const UK_MALE_PRIORITY = [
  'daniel',
  'ryan',
  'arthur',
  'oliver',
  'reed (english (uk))',
  'eddy (english (uk))',
  'rocko (english (uk))',
  'grandpa (english (uk))',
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
  const localeMatches = voices.filter((v) =>
    v.lang.toLowerCase().replace('_', '-').startsWith(targetLangPrefix)
  );
  const englishMatches = voices.filter((v) =>
    v.lang.toLowerCase().replace('_', '-').startsWith('en')
  );
  const pool =
    localeMatches.length > 0
      ? localeMatches
      : englishMatches.length > 0
        ? englishMatches
        : voices;

  const priorityList = priorityListFor(preset.id);

  const scored = pool.map((voice) => {
    const label = `${voice.name} ${voice.voiceURI}`.toLowerCase();
    const langNormalized = voice.lang.toLowerCase().replace('_', '-');
    let score = 0;

    if (langNormalized === targetLangPrefix) {
      score += 12;
    } else if (langNormalized.startsWith(targetLangPrefix)) {
      score += 8;
    }

    if (NATURAL_QUALITY_HINTS.some((hint) => label.includes(hint))) {
      score += 14;
    }
    if (!voice.localService) {
      score += 5;
    }
    if (ROBOTIC_OR_NOVELTY_HINTS.some((hint) => label.includes(hint))) {
      score -= 45;
    }

    const pIdx = priorityList.findIndex((needle) => label.includes(needle));
    if (pIdx !== -1) {
      score += Math.max(15, 30 - pIdx * 2);
    }

    if (preset.gender === 'female') {
      if (FEMALE_GENERIC_HINTS.some((hint) => label.includes(hint))) score += 14;
      if (MALE_GENERIC_HINTS.some((hint) => label.includes(hint))) score -= 18;
    } else {
      if (MALE_GENERIC_HINTS.some((hint) => label.includes(hint))) score += 14;
      if (FEMALE_GENERIC_HINTS.some((hint) => label.includes(hint))) score -= 18;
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

export function stopScrollNarration(): void {
  stopNeuralAudio();
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return;
  }
  window.speechSynthesis.cancel();
}

export function speakScrollText(
  markdown: string,
  options: NarrationOptions = {}
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }

  const cleaned = cleanTextForNarration(markdown);
  if (!cleaned) return false;

  const preset = resolveCuratedPreset(options);
  const clampedRate = Math.max(
    0.7,
    Math.min(MAX_NARRATION_RATE, options.rate ?? 0.94)
  );
  const chunks = splitIntoChunks(cleaned);

  window.speechSynthesis.cancel();
  if (window.speechSynthesis.paused) {
    window.speechSynthesis.resume();
  }

  const voices = refreshVoices();
  const chosenVoice = selectCuratedNarratorVoice(preset, voices);

  for (const chunk of chunks) {
    const utterance = new SpeechSynthesisUtterance(chunk);
    if (chosenVoice) {
      utterance.voice = chosenVoice;
    } else {
      utterance.lang = preset.locale;
    }
    utterance.rate = clampedRate;
    utterance.pitch = preset.gender === 'female' ? 0.97 : 0.92;
    window.speechSynthesis.speak(utterance);
  }

  return true;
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


export type NarrationEngineMode = 'browser' | 'neural-wasm';

export type NeuralWasmCallbacks = {
  onStatusChange?: (status: string) => void;
};

let activeAudioEl: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let neuralPlaybackToken = 0;

function stopNeuralAudio(): void {
  neuralPlaybackToken += 1;
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.src = '';
    } catch {
      // ignore cleanup errors
    }
    activeAudioEl = null;
  }
  if (activeAudioUrl && typeof URL !== 'undefined') {
    try {
      URL.revokeObjectURL(activeAudioUrl);
    } catch {
      // ignore revoke errors
    }
    activeAudioUrl = null;
  }
}

export function stopAllNarration(): void {
  stopNeuralAudio();
  stopScrollNarration();
}

function neuralVoiceIdForPreset(preset: CuratedVoicePreset): string {
  switch (preset.id) {
    case 'us-male':
      return 'en_US-ryan-medium';
    case 'uk-female':
      return 'en_GB-alba-medium';
    case 'uk-male':
      return 'en_GB-alan-medium';
    case 'us-female':
    default:
      return 'en_US-lessac-medium';
  }
}

export async function speakWithNeuralWasm(
  markdown: string,
  options: NarrationOptions & NeuralWasmCallbacks = {}
): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  const cleaned = cleanTextForNarration(markdown);
  if (!cleaned) return false;

  stopAllNarration();
  const token = neuralPlaybackToken;
  const preset = resolveCuratedPreset(options);
  const voiceId = neuralVoiceIdForPreset(preset);

  options.onStatusChange?.(
    `Loading local neural voice (${voiceId}) — first run may download model weights...`
  );

  try {
    const piperPkg: unknown = await import('@mintplex-labs/piper-tts-web');
    if (token !== neuralPlaybackToken) return false;

    const mod = (piperPkg && typeof piperPkg === 'object' ? piperPkg : {}) as {
      predict?: (input: { text: string; voiceId: string }) => Promise<Blob | ArrayBuffer | ArrayBufferView>;
      default?: {
        predict?: (input: { text: string; voiceId: string }) => Promise<Blob | ArrayBuffer | ArrayBufferView>;
      };
    };

    const predictFn = mod.predict ?? mod.default?.predict;
    if (typeof predictFn !== 'function') {
      throw new Error('Neural TTS predict() API unavailable in installed package');
    }

    const audioOut = await predictFn({ text: cleaned, voiceId });
    if (token !== neuralPlaybackToken) return false;

    const blob =
      audioOut instanceof Blob
        ? audioOut
        : audioOut instanceof ArrayBuffer
          ? new Blob([audioOut], { type: 'audio/wav' })
          : ArrayBuffer.isView(audioOut)
            ? new Blob([(() => {
  const view = new Uint8Array(audioOut.buffer, audioOut.byteOffset, audioOut.byteLength);
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return copy;
})()], {
                type: 'audio/wav',
              })
            : null;

    if (!blob || blob.size === 0) {
      throw new Error('Neural TTS returned empty audio buffer');
    }

    const url = URL.createObjectURL(blob);
    activeAudioUrl = url;
    const audio = new Audio(url);
    activeAudioEl = audio;

    const clampedRate = Math.max(
      0.7,
      Math.min(MAX_NARRATION_RATE, options.rate ?? 0.94)
    );
    audio.playbackRate = clampedRate;

    audio.onended = () => {
      if (token === neuralPlaybackToken) {
        options.onStatusChange?.('');
      }
      stopNeuralAudio();
    };

    await audio.play();
    if (token === neuralPlaybackToken) {
      options.onStatusChange?.(`Playing local neural voice (${voiceId})`);
    }
    return true;
  } catch (err) {
    if (token !== neuralPlaybackToken) return false;
    const reason =
      err instanceof Error ? err.message : typeof err === 'string' ? err : 'Local neural unavailable';
    options.onStatusChange?.(`Neural WASM fallback (${reason}) — using Browser Speech.`);
    return speakScrollText(cleaned, options);
  }
}
