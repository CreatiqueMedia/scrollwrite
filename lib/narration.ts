export type NarratorGender = 'female' | 'male';
export type NarratorLocale = 'en-GB' | 'en-US';
export type CuratedVoiceId = 'uk-female' | 'uk-male' | 'us-female' | 'us-male';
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

const UK_FEMALE_HINTS = [
  'serena',
  'kate',
  'martha',
  'stephanie',
  'hazel',
  'libby',
  'sonia',
  'flo',
  'grandma',
  'sandy',
  'shelley',
  'google uk english female',
];

const UK_MALE_HINTS = [
  'daniel',
  'arthur',
  'oliver',
  'ryan',
  'eddy',
  'reed',
  'rocko',
  'grandpa',
  'google uk english male',
];

const US_FEMALE_HINTS = [
  'samantha',
  'ava',
  'aria',
  'jenny',
  'allison',
  'kathy',
  'zoe',
  'google us english',
];

const US_MALE_HINTS = [
  'alex',
  'guy',
  'davis',
  'andrew',
  'christopher',
  'matthew',
  'fred',
  'aaron',
];

const KNOWN_FEMALE_NAMES = [
  'female',
  'woman',
  'girl',
  'serena',
  'kate',
  'martha',
  'stephanie',
  'hazel',
  'libby',
  'sonia',
  'flo',
  'grandma',
  'sandy',
  'shelley',
  'samantha',
  'ava',
  'aria',
  'jenny',
  'allison',
  'kathy',
  'zoe',
];

const KNOWN_MALE_NAMES = [
  'male',
  'man ',
  'boy',
  'daniel',
  'arthur',
  'oliver',
  'ryan',
  'eddy',
  'reed',
  'rocko',
  'grandpa',
  'alex',
  'guy',
  'davis',
  'andrew',
  'christopher',
  'matthew',
  'fred',
  'aaron',
];

const QUALITY_HINTS = ['natural', 'neural', 'enhanced', 'premium', 'siri', 'online'];
const NOVELTY_HINTS = [
  'bad news',
  'bahh',
  'bells',
  'boing',
  'bubbles',
  'cellos',
  'good news',
  'jester',
  'junior',
  'organ',
  'ralph',
  'superstar',
  'trinoids',
  'whisper',
  'wobble',
  'zarvox',
  'albert',
];

let cachedVoices: SpeechSynthesisVoice[] = [];
let __lastPickedVoiceURI: string | null = null;
let voicesReadyPromise: Promise<SpeechSynthesisVoice[]> | null = null;

function readVoicesNow(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return cachedVoices;
  }
  const list = window.speechSynthesis.getVoices() || [];
  if (list.length > 0) {
    cachedVoices = list;
  }
  return cachedVoices.length > 0 ? cachedVoices : list;
}

function ensureVoicesLoaded(): Promise<SpeechSynthesisVoice[]> {
  const immediate = readVoicesNow();
  if (immediate.length > 0) {
    return Promise.resolve(immediate);
  }
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return Promise.resolve([]);
  }
  if (voicesReadyPromise) {
    return voicesReadyPromise ?? Promise.resolve(readVoicesNow());
  }
  voicesReadyPromise = new Promise<SpeechSynthesisVoice[]>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.speechSynthesis.removeEventListener('voiceschanged', onChanged);
      resolve(readVoicesNow());
    };
    const onChanged = () => {
      if (readVoicesNow().length > 0) {
        finish();
      }
    };
    window.speechSynthesis.addEventListener('voiceschanged', onChanged);
    setTimeout(finish, 900);
  }).finally(() => {
    voicesReadyPromise = null;
  });
  return voicesReadyPromise ?? Promise.resolve(readVoicesNow());
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  readVoicesNow();
  window.speechSynthesis.addEventListener('voiceschanged', () => {
    readVoicesNow();
  });
}

export function cleanTextForNarration(markdown: string): string {
  const normalized = markdown.replace(/\r\n/g, '\n');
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

  const locale: NarratorLocale = input?.locale === 'en-US' ? 'en-US' : 'en-GB';
  const gender: NarratorGender = input?.gender === 'male' ? 'male' : 'female';

  if (locale === 'en-GB') {
    return gender === 'male' ? CURATED_FOUR_VOICES[1] : CURATED_FOUR_VOICES[0];
  }
  return gender === 'male' ? CURATED_FOUR_VOICES[3] : CURATED_FOUR_VOICES[2];
}

function getHintLists(preset: CuratedVoicePreset): {
  localeHints: string[];
  preferredGenderHints: string[];
  oppositeGenderHints: string[];
} {
  if (preset.id === 'uk-female') {
    return {
      localeHints: UK_FEMALE_HINTS,
      preferredGenderHints: KNOWN_FEMALE_NAMES,
      oppositeGenderHints: KNOWN_MALE_NAMES,
    };
  }
  if (preset.id === 'uk-male') {
    return {
      localeHints: UK_MALE_HINTS,
      preferredGenderHints: KNOWN_MALE_NAMES,
      oppositeGenderHints: KNOWN_FEMALE_NAMES,
    };
  }
  if (preset.id === 'us-female') {
    return {
      localeHints: US_FEMALE_HINTS,
      preferredGenderHints: KNOWN_FEMALE_NAMES,
      oppositeGenderHints: KNOWN_MALE_NAMES,
    };
  }
  return {
    localeHints: US_MALE_HINTS,
    preferredGenderHints: KNOWN_MALE_NAMES,
    oppositeGenderHints: KNOWN_FEMALE_NAMES,
  };
}

export function selectCuratedNarratorVoice(
  preset: CuratedVoicePreset,
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;

  const targetLang = preset.locale.toLowerCase();
  const { localeHints, preferredGenderHints, oppositeGenderHints } = getHintLists(preset);

  const nonNovelty = voices.filter((v) => {
    const label = `${v.name} ${v.voiceURI}`.toLowerCase();
    return !NOVELTY_HINTS.some((n) => label.includes(n));
  });
  const basePool = nonNovelty.length > 0 ? nonNovelty : voices;

  const scored = basePool.map((voice, idx) => {
    const label = `${voice.name} ${voice.voiceURI}`.toLowerCase();
    const langNorm = voice.lang.toLowerCase().replace('_', '-');
    let score = 0;

    if (langNorm === targetLang || langNorm.startsWith(targetLang)) {
      score += 35;
    } else if (langNorm.startsWith('en')) {
      score += 10;
    }

    const hintIdx = localeHints.findIndex((h) => label.includes(h));
    if (hintIdx !== -1) {
      score += Math.max(25, 50 - hintIdx * 3);
    }

    if (preferredGenderHints.some((g) => label.includes(g))) {
      score += 20;
    }
    if (oppositeGenderHints.some((g) => label.includes(g))) {
      score -= 45;
    }

    if (QUALITY_HINTS.some((q) => label.includes(q))) {
      score += 12;
    }

    return { voice, score, idx };
  });

  scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
  let chosen = scored[0]?.voice ?? basePool[0] ?? null;
  if (
    chosen &&
    basePool.length > 1 &&
    __lastPickedVoiceURI &&
    (chosen.voiceURI || chosen.name) === __lastPickedVoiceURI
  ) {
    const alt = scored.find((item) => (item.voice.voiceURI || item.voice.name) !== __lastPickedVoiceURI);
    if (alt) chosen = alt.voice;
  }
  if (chosen) {
    __lastPickedVoiceURI = chosen.voiceURI || chosen.name;
  }

  if (chosen && typeof window !== 'undefined') {
    console.info(
      '[ScrollWrite Narration]',
      preset.id,
      '->',
      chosen.name,
      `(${chosen.lang})`
    );
  }

  return chosen;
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

  const preset = resolveCuratedPreset({
    voiceId: options.voiceId,
    gender: options.gender,
    locale: options.locale ?? 'en-GB',
  });
  const clampedRate = Math.max(
    0.7,
    Math.min(MAX_NARRATION_RATE, options.rate ?? 0.94)
  );
  const chunks = splitIntoChunks(cleaned);

  window.speechSynthesis.cancel();
  if (window.speechSynthesis.paused) {
    window.speechSynthesis.resume();
  }

  const startUtterances = (voices: SpeechSynthesisVoice[]) => {
    const chosenVoice = selectCuratedNarratorVoice(preset, voices);
    for (const chunk of chunks) {
      const utterance = new SpeechSynthesisUtterance(chunk);
      if (chosenVoice) {
        utterance.voice = chosenVoice;
      } else {
        utterance.lang = preset.locale;
      }
      utterance.rate = clampedRate;
      utterance.pitch = preset.gender === 'male' ? 0.82 : 1.03;
      window.speechSynthesis.speak(utterance);
    }
  };

  const currentVoices = readVoicesNow();
  if (currentVoices.length > 0) {
    startUtterances(currentVoices);
  } else {
    void ensureVoicesLoaded().then((loaded) => startUtterances(loaded));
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
          params.voiceChoice === 'uk-female' ||
          params.voiceChoice === 'uk-male' ||
          params.voiceChoice === 'us-female' ||
          params.voiceChoice === 'us-male'
            ? params.voiceChoice
            : 'uk-female',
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
