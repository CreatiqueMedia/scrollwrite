'use client';

import { createContext, useContext, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { useStudioProject, type StudioApi, type StudioMode } from '@/lib/project';
import { useLocalServer } from '@/lib/useLocalServer';
import type { RenderOutcome } from '@/lib/renderJob';
import type { ClipSource } from '@/lib/clips';

type LastExport = (RenderOutcome & { url: string | null }) | null;
export type Clips = { intro: ClipSource | null; outro: ClipSource | null };
export type BookendAudio = { buffer: AudioBuffer; name: string };

type StudioContextValue = StudioApi & {
  mode: StudioMode;
  music: { buffer: AudioBuffer; name: string } | null;
  setMusic: (m: { buffer: AudioBuffer; name: string } | null) => void;
  /** Intro / outro video clips joined into every export, in the browser. Session only, like music. */
  clips: Clips;
  setClips: Dispatch<SetStateAction<Clips>>;
  bookendAudio: { intro: BookendAudio | null; outro: BookendAudio | null };
  setBookendAudio: Dispatch<SetStateAction<{ intro: BookendAudio | null; outro: BookendAudio | null }>>;
  lastExport: LastExport;
  setLastExport: (e: LastExport) => void;
  local: ReturnType<typeof useLocalServer>;
  busy: boolean;
  setBusy: (b: boolean) => void;
};

const Ctx = createContext<StudioContextValue | null>(null);

export function StudioProvider({ mode, children }: { mode: StudioMode; children: ReactNode }) {
  const api = useStudioProject();
  const [music, setMusic] = useState<StudioContextValue['music']>(null);
  const [clips, setClips] = useState<Clips>({ intro: null, outro: null });
  const [bookendAudio, setBookendAudio] = useState<StudioContextValue['bookendAudio']>({ intro: null, outro: null });
  const [lastExport, setLastExportState] = useState<LastExport>(null);
  const [busy, setBusy] = useState(false);
  const local = useLocalServer(mode === 'local');

  const setLastExport = (e: LastExport) =>
    setLastExportState((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return e;
    });

  return (
    <Ctx.Provider value={{ ...api, mode, music, setMusic, clips, setClips, bookendAudio, setBookendAudio, lastExport, setLastExport, local, busy, setBusy }}>{children}</Ctx.Provider>
  );
}

export function useStudio(): StudioContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStudio must be used inside StudioProvider');
  return v;
}
