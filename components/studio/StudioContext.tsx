'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import { useStudioProject, type StudioApi, type StudioMode } from '@/lib/project';
import { useLocalServer } from '@/lib/useLocalServer';
import type { RenderOutcome } from '@/lib/renderJob';

type LastExport = (RenderOutcome & { url: string | null }) | null;

type StudioContextValue = StudioApi & {
  mode: StudioMode;
  music: { buffer: AudioBuffer; name: string } | null;
  setMusic: (m: { buffer: AudioBuffer; name: string } | null) => void;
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
  const [lastExport, setLastExportState] = useState<LastExport>(null);
  const [busy, setBusy] = useState(false);
  const local = useLocalServer(mode === 'local');

  const setLastExport = (e: LastExport) =>
    setLastExportState((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return e;
    });

  return (
    <Ctx.Provider value={{ ...api, mode, music, setMusic, lastExport, setLastExport, local, busy, setBusy }}>{children}</Ctx.Provider>
  );
}

export function useStudio(): StudioContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStudio must be used inside StudioProvider');
  return v;
}
