export type NarratorGender = 'female' | 'male';

export type NarrationOptions = {
  gender?: NarratorGender;
  rate?: number;
  onStatusChange?: (status: string | null) => void;
};

export const MAX_NARRATION_RATE = 1.15;
export const MAX_NARRATED_SCROLL_SPEED_PX = 120;

const FEMALE_HINTS = [
  'aria',
  'ava',
  'jenny',
  'samantha',
  'victoria',
  'allison',
  'zoe',
  'serena',
  'emma',
  'olivia',
  'sophia',
  'natasha',
  'claire',
  'fiona',
  'moira',
  'tessa',
  'karen',
  'female',
  'woman',
];

const MALE_HINTS = [
  'guy',
  'davis',
  'ryan',
  'andrew',
  'christopher',
  'daniel',
  'oliver',
  'arthur',
  'liam',
  'noah',
  'thomas',
  'matthew',
  'alex',
  'male',
  'man',
];

const HIGH_QUALITY_HINTS = [
  'natural',
  'neural',
  'enhanced',
  'premium',
  'online',
  'google',
  'microsoft',
  'siri',
];

const HARSH_OR_THIN_HINTS = [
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
];

let cachedVoices: SpeechSynthesisVoice[] = [];
let playbackToken = 0;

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
  return markdown
    .replace(/\r\n/g, '\n')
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
  const sentences = text.match(/[^.!?]+[.!?]+(?:\s|$)\vert{}[^.!?]+$/g) ?? [text];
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

export function selectNarratorVoice(
  gender: NarratorGender,
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;

  const englishVoices = voices.filter((v) =>
    v.lang.toLowerCase().startsWith('en')
  );
  const pool = englishVoices.length > 0 ? englishVoices : voices;

  const scored = pool.map((voice) => {
    const label = `${voice.name} ${voice.voiceURI}`.toLowerCase();
    let score = 0;

    if (HIGH_QUALITY_HINTS.some((hint) => label.includes(hint))) {
      score += 14;
    }
    if (!voice.localService) {
      score += 5;
    }
    if (HARSH_OR_THIN_HINTS.some((hint) => label.includes(hint))) {
      score -= 30;
    }

    if (gender === 'female') {
      if (FEMALE_HINTS.some((hint) => label.includes(hint))) score += 18;
      if (MALE_HINTS.some((hint) => label.includes(hint))) score -= 16;
      if (
        voice.lang.toLowerCase().startsWith('en-us') ||
        voice.lang.toLowerCase().startsWith('en-gb')
      ) {
        score += 3;
      }
    } else {
      if (MALE_HINTS.some((hint) => label.includes(hint))) score += 16;
      if (FEMALE_HINTS.some((hint) => label.includes(hint))) score -= 14;
    }

    return { voice, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.voice ?? pool[0] ?? null;
}

function speakWithBrowserSpeech(
  cleaned: string,
  gender: NarratorGender,
  clampedRate: number
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }

  const chunks = splitIntoChunks(cleaned);
  window.speechSynthesis.cancel();
  if (window.speechSynthesis.paused) {
    window.speechSynthesis.resume();
  }

  const voices = refreshVoices();
  const chosenVoice = selectNarratorVoice(gender, voices);

  for (const chunk of chunks) {
    const utterance = new SpeechSynthesisUtterance(chunk);
    if (chosenVoice) {
      utterance.voice = chosenVoice;
    }
    utterance.rate = clampedRate;
    utterance.pitch = gender === 'female' ? 0.98 : 0.93;
    window.speechSynthesis.speak(utterance);
  }

  return true;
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

  const gender: NarratorGender = options.gender ?? 'female';
  const clampedRate = Math.max(
    0.7,
    Math.min(MAX_NARRATION_RATE, options.rate ?? 0.94)
  );

  playbackToken += 1;
  stopScrollNarration(false);
  options.onStatusChange?.(null);
  return speakWithBrowserSpeech(cleaned, gender, clampedRate);
}

export function stopScrollNarration(incrementToken = true): void {
  if (incrementToken) {
    playbackToken += 1;
  }
  if (typeof window === 'undefined') return;

  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function estimateNarratedDurationSec(
  markdown: string,
  wordsPerMinute = 145,
  minDurationSec = 6
): number {
  const cleaned = cleanTextForNarration(markdown);
  const words = cleaned ? cleaned.split(/\s+/).filter(Boolean).length : 0;
  const safeWpm = Math.max(80, Math.min(180, wordsPerMinute));
  const seconds = Math.ceil((words / safeWpm) * 60) + 2;
  return Math.max(minDurationSec, seconds);
}
