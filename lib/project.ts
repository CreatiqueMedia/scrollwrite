'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { FontPresetKey, GuidePositionKey, TextAlignKey } from '@/lib/layout';
import type { CompressionPreset, ExportFormat } from '@/lib/export';
import type { CuratedVoiceId } from '@/lib/narration';

export type StudioMode = 'native' | 'local';
export type PresetMode = 'narrator' | 'scroll_only';

export const ASPECTS = [
  { id: '9:16', label: '9:16 Reels / Shorts / TikTok', width: 1080, height: 1920 },
  { id: '16:9', label: '16:9 YouTube / Landscape', width: 1920, height: 1080 },
  { id: '1:1', label: '1:1 Square', width: 1080, height: 1080 },
  { id: '4:5', label: '4:5 Instagram Portrait', width: 1080, height: 1350 },
] as const;
export type AspectId = (typeof ASPECTS)[number]['id'];

export type CardSettings = { enabled: boolean; title: string; subtitle: string; durationSec: number };

export type StudioProject = {
  markdown: string;
  source: string;
  textSaved: boolean;
  settingsSaved: boolean;
  aspect: AspectId;
  fps: number;
  fontPreset: FontPresetKey;
  /** null = automatic, sized to the canvas */
  baseFontSize: number | null;
  textAlign: TextAlignKey;
  bgColor: string;
  textColor: string;
  padding: number;
  scrollSpeed: number;
  durationSec: number;
  fadeEnabled: boolean;
  fadeSize: number;
  guideEnabled: boolean;
  guidePosition: GuidePositionKey;
  autoCapitalize: boolean;
  presetMode: PresetMode;
  presetId: string | null;
  voiceId: CuratedVoiceId;
  voiceRate: number;
  musicVolume: number;
  introMusicVolume: number;
  outroMusicVolume: number;
  ducking: boolean;
  exportFormat: ExportFormat;
  compression: CompressionPreset;
  filename: string;
  intro: CardSettings;
  outro: CardSettings;
  hook: { enabled: boolean; text: string; seconds: number };
  socialTitle: string;
  caption: string;
  hashtags: string;
};

export const SAMPLE_TEXT = `# The Scroll Begins

Paste or load your own **essay, script or notes** here. Each paragraph becomes part of a smooth vertical scroll.

## How it works

ScrollWrite lays your text out for the chosen frame, scrolls it at your pace and renders a real video file, with an *optional neural narrator* reading along.

### Tips

Use headings to break long pieces into sections. Keep paragraphs short for easier reading on phones.`;

export const DEFAULT_PROJECT: StudioProject = {
  markdown: '',
  source: 'Pasted text',
  textSaved: false,
  settingsSaved: false,
  aspect: '9:16',
  fps: 30,
  fontPreset: 'serif',
  baseFontSize: null,
  textAlign: 'left',
  bgColor: '#0b0b0f',
  textColor: '#f8fafc',
  padding: 96,
  scrollSpeed: 80,
  durationSec: 60,
  fadeEnabled: true,
  fadeSize: 96,
  guideEnabled: false,
  guidePosition: 'one-third',
  autoCapitalize: false,
  presetMode: 'scroll_only',
  presetId: 'premade-scroll-calm',
  voiceId: 'us-female',
  voiceRate: 0.96,
  musicVolume: 0.22,
  introMusicVolume: 0.3,
  outroMusicVolume: 0.3,
  ducking: true,
  exportFormat: 'mp4',
  compression: 'balanced',
  filename: '',
  intro: { enabled: false, title: '', subtitle: '', durationSec: 5 },
  outro: { enabled: false, title: 'Thanks for watching', subtitle: '', durationSec: 5 },
  hook: { enabled: false, text: '', seconds: 3 },
  socialTitle: '',
  caption: '',
  hashtags: '',
};

export type ExportLogEntry = {
  id: string;
  at: string;
  filename: string;
  kind: 'video' | 'social' | 'excerpt' | 'assembled' | 'captions' | 'thumbnail';
  aspect: string;
  durationSec: number;
  bytes: number;
  hasAudio: boolean;
  savedTo: 'download' | 'file' | 'local-folder';
  path?: string;
  note?: string;
};

const PROJECT_KEY = 'scrollwrite_studio_project_v1';
const LOG_KEY = 'scrollwrite_studio_exports_v1';

/** Storage that never throws (sandboxed frames, private mode, quota). */
export function safeGet(key: string): string | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function safeSet(key: string, value: string): boolean {
  try {
    if (typeof window === 'undefined') return false;
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function load<T>(key: string, fallback: T): T {
  const raw = safeGet(key);
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(fallback)
      ? ({ ...fallback, ...parsed } as T)
      : (parsed as T);
  } catch {
    return fallback;
  }
}

export function aspectSize(id: AspectId): { width: number; height: number } {
  const a = ASPECTS.find((x) => x.id === id) ?? ASPECTS[0];
  return { width: a.width, height: a.height };
}

/** The project, autosaved to this browser so a reload never loses work. */
export function useStudioProject() {
  const [project, setProject] = useState<StudioProject>(DEFAULT_PROJECT);
  const [log, setLog] = useState<ExportLogEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [storageOk, setStorageOk] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const p = load<StudioProject>(PROJECT_KEY, DEFAULT_PROJECT);
    const l = load<ExportLogEntry[]>(LOG_KEY, []);
    queueMicrotask(() => {
      setProject({ ...DEFAULT_PROJECT, ...p, intro: { ...DEFAULT_PROJECT.intro, ...p.intro }, outro: { ...DEFAULT_PROJECT.outro, ...p.outro }, hook: { ...DEFAULT_PROJECT.hook, ...p.hook } });
      setLog(Array.isArray(l) ? l : []);
      setLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (!loaded) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setStorageOk(safeSet(PROJECT_KEY, JSON.stringify(project))), 400);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [project, loaded]);

  useEffect(() => {
    if (loaded) safeSet(LOG_KEY, JSON.stringify(log.slice(0, 200)));
  }, [log, loaded]);

  const update = useCallback((patch: Partial<StudioProject>) => setProject((p) => ({ ...p, ...patch })), []);
  const addLog = useCallback((entry: Omit<ExportLogEntry, 'id' | 'at'>) => {
    setLog((l) => [{ ...entry, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, at: new Date().toISOString() }, ...l]);
  }, []);
  const clearLog = useCallback(() => setLog([]), []);
  const resetProject = useCallback(() => setProject(DEFAULT_PROJECT), []);

  return { project, update, log, addLog, clearLog, resetProject, loaded, storageOk };
}

export type StudioApi = ReturnType<typeof useStudioProject>;
