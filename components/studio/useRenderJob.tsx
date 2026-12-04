'use client';

import { useCallback, useRef, useState } from 'react';
import { useStudio } from '@/components/studio/StudioContext';
import { pickSaveFile, renderVideo, stemFromProject, timestampTag, type Destination, type RenderOutcome, type RenderOverrides } from '@/lib/renderJob';
import type { ExportLogEntry } from '@/lib/project';

export type RenderJobSpec = { overrides?: RenderOverrides; kind: ExportLogEntry['kind']; label: string };

type DirHandle = { getFileHandle: (name: string, o: { create: boolean }) => Promise<FileSystemFileHandle>; name: string };

/** Runs one render or a batch: picks where to save (inside the click), renders each, logs each. */
export function useRenderJob() {
  const studio = useStudio();
  const { project, addLog, music, clips, bookendAudio, setBusy } = studio;
  const [state, setState] = useState<{ running: boolean; progress: number; stage: string; error: string | null; done: RenderOutcome[] }>({
    running: false,
    progress: 0,
    stage: '',
    error: null,
    done: [],
  });
  const abortRef = useRef<AbortController | null>(null);

  const run = useCallback(
    async (jobs: RenderJobSpec[], destination: Destination): Promise<RenderOutcome[]> => {
      if (!jobs.length) return [];
      const ext = project.exportFormat === 'webm' ? 'webm' : 'mp4';
      let single: FileSystemFileHandle | null = null;
      let dir: DirHandle | null = null;
      try {
        // The save dialogs only open during the click itself, before anything is awaited.
        if (destination === 'file') {
          if (jobs.length === 1) {
            single = await pickSaveFile(`${stemFromProject(project)}-${timestampTag()}.${ext}`, ext);
          } else {
            const w = window as unknown as { showDirectoryPicker?: (o?: unknown) => Promise<DirHandle> };
            dir = w.showDirectoryPicker ? await w.showDirectoryPicker({ mode: 'readwrite' }) : null;
          }
          if (!single && !dir) throw new Error('Saving straight to a file needs Chrome or Edge on a computer. Choose Download instead.');
        }
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') return [];
        setState((s) => ({ ...s, error: err instanceof Error ? err.message : String(err) }));
        return [];
      }

      const ac = new AbortController();
      abortRef.current = ac;
      setBusy(true);
      setState({ running: true, progress: 0, stage: 'Starting...', error: null, done: [] });
      const outcomes: RenderOutcome[] = [];
      try {
        for (let j = 0; j < jobs.length; j++) {
          const job = jobs[j];
          let handle = single;
          if (dir) {
            const stem = job.overrides?.filenameStem ?? stemFromProject(project);
            handle = await dir.getFileHandle(`${stem}-${(job.overrides?.aspect ?? project.aspect).replace(':', 'x')}-${timestampTag()}.${ext}`, { create: true });
          }
          const prefix = jobs.length > 1 ? `[${j + 1}/${jobs.length}] ${job.label}: ` : '';
          const out = await renderVideo({
            project,
            overrides: job.overrides,
            destination,
            fileHandle: handle,
            music: music?.buffer ?? null,
            clips,
            bookendAudio,
            signal: ac.signal,
            onProgress: (f, stage) =>
              setState((s) => ({ ...s, progress: (j + Math.min(1, f)) / jobs.length, stage: prefix + stage })),
          });
          outcomes.push(out);
          addLog({
            filename: out.filename,
            kind: job.kind,
            aspect: out.aspect,
            durationSec: out.durationSec,
            bytes: out.result.bytes,
            hasAudio: out.result.hasAudio,
            savedTo: out.savedTo,
            path: out.path ?? (dir ? `${dir.name}/${out.filename}` : undefined),
            note: job.label,
          });
          setState((s) => ({ ...s, done: [...outcomes] }));
        }
        setState((s) => ({ ...s, running: false, progress: 1, stage: jobs.length > 1 ? `All ${jobs.length} videos finished.` : 'Finished.' }));
      } catch (err) {
        const cancelled = (err as DOMException)?.name === 'AbortError';
        setState((s) => ({ ...s, running: false, error: cancelled ? 'Export cancelled.' : err instanceof Error ? err.message : String(err) }));
      } finally {
        abortRef.current = null;
        setBusy(false);
      }
      return outcomes;
    },
    [project, music, clips, bookendAudio, addLog, setBusy]
  );

  const cancel = useCallback(() => abortRef.current?.abort(), []);
  const reset = useCallback(() => setState({ running: false, progress: 0, stage: '', error: null, done: [] }), []);
  return { ...state, run, cancel, reset };
}

export function DestinationPicker({ value, onChange, allowLocal, multiple }: { value: Destination; onChange: (d: Destination) => void; allowLocal: boolean; multiple?: boolean }) {
  const canFile = typeof window !== 'undefined' && (multiple ? 'showDirectoryPicker' in window : 'showSaveFilePicker' in window);
  const opts: { id: Destination; label: string; hint: string; disabled?: boolean }[] = [
    {
      id: 'file',
      label: multiple ? 'Save into a folder' : 'Save directly to a file',
      hint: canFile ? 'Streams to disk while rendering: no length limit (Chrome / Edge).' : 'Needs Chrome or Edge on a computer.',
      disabled: !canFile,
    },
    { id: 'download', label: 'Download', hint: 'Built in memory, then downloaded. Best for videos up to about 20–30 minutes.' },
    {
      id: 'local-folder',
      label: 'Local ScrollWrite folder',
      hint: allowLocal ? 'Saved to Documents/ScrollWrite by the local server, ready for FFmpeg assembly.' : 'Local Mode with the local server running.',
      disabled: !allowLocal,
    },
  ];
  return (
    <fieldset className="grid gap-2 sm:grid-cols-3">
      <legend className="mb-1.5 text-xs font-semibold text-slate-300">Save to</legend>
      {opts.map((o) => (
        <label
          key={o.id}
          className={`cursor-pointer rounded-xl border px-3 py-2.5 transition ${
            value === o.id ? 'border-cyan-400 bg-cyan-500/10' : 'border-slate-700 bg-slate-950/50 hover:border-slate-500'
          } ${o.disabled ? 'cursor-not-allowed opacity-40' : ''}`}
        >
          <input type="radio" name="destination" className="sr-only" checked={value === o.id} disabled={o.disabled} onChange={() => onChange(o.id)} />
          <span className="block text-xs font-bold text-white">{o.label}</span>
          <span className="block text-[11px] leading-snug text-slate-400">{o.hint}</span>
        </label>
      ))}
    </fieldset>
  );
}
