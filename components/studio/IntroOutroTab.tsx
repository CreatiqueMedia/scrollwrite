'use client';

import { useRef, useState } from 'react';
import { useStudio } from '@/components/studio/StudioContext';
import { btn, Field, formatBytes, formatDuration, inputCls, Panel, ProgressBar, Slider, Status, Toggle } from '@/components/studio/ui';
import { aspectSize, type CardSettings } from '@/lib/project';
import { stemFromProject, timestampTag } from '@/lib/renderJob';
import { LOCAL_API_HEADERS, uploadToLocalFolder } from '@/lib/scrollWriteExportClient';
import { probeClip, type ClipSource } from '@/lib/clips';

type Slot = { name: string; folder: 'clips' | 'exports'; label: string } | null;

export function FfmpegPanel() {
  const { local } = useStudio();
  const s = local.status;
  return (
    <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/50 p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-slate-200">
          Local server: {s.serverUp ? <span className="text-emerald-300">running</span> : <span className="text-rose-300">not reachable</span>} · FFmpeg:{' '}
          {s.installed ? <span className="text-emerald-300">{s.version?.replace(/ Copyright.*/, '')}</span> : <span className="text-amber-300">not installed</span>}
        </span>
        <button type="button" className={btn.ghost} onClick={() => void local.refresh()} disabled={local.checking}>
          {local.checking ? 'Checking…' : 'Check again'}
        </button>
      </div>
      {s.serverUp && !s.installed && (
        <div className="space-y-2">
          {s.installer ? (
            <button type="button" className={btn.amber} disabled={local.install.running} onClick={() => void local.runInstall()}>
              Install FFmpeg with {s.installer === 'winget' ? 'winget' : 'Homebrew'}
            </button>
          ) : (
            <p className="text-slate-400">{s.manualHint}</p>
          )}
          {local.install.running && <ProgressBar value={local.install.percent} label={local.install.stage} />}
          {local.install.error && !local.install.running && <Status tone="warn">{local.install.error}</Status>}
        </div>
      )}
      {!s.serverUp && <p className="text-slate-400">{s.manualHint}</p>}
    </div>
  );
}

function SlotRow({ label, slot, onFile, onClear, disabled, accept }: { label: string; slot: Slot; onFile: (f: File | undefined) => void; onClear: () => void; disabled: boolean; accept: string }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/40 px-3 py-2">
      <span className="text-xs text-slate-300">
        <span className="font-semibold text-white">{label}:</span> {slot ? slot.label : 'none'}
      </span>
      <span className="flex gap-1.5">
        <input ref={ref} type="file" accept={accept} className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
        <button type="button" className={btn.ghost} disabled={disabled} onClick={() => ref.current?.click()}>Choose file</button>
        {slot && <button type="button" className={btn.ghost} onClick={onClear}>Remove</button>}
      </span>
    </div>
  );
}

function CardEditor({ label, card, onChange }: { label: string; card: CardSettings; onChange: (c: CardSettings) => void }) {
  return (
    <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/40 p-3">
      <Toggle label={label} checked={card.enabled} onChange={(v) => onChange({ ...card, enabled: v })} />
      {card.enabled && (
        <>
          <Field label="Title">
            <input className={inputCls} value={card.title} onChange={(e) => onChange({ ...card, title: e.target.value })} />
          </Field>
          <Field label="Subtitle (optional)">
            <input className={inputCls} value={card.subtitle} onChange={(e) => onChange({ ...card, subtitle: e.target.value })} />
          </Field>
          <Slider label="Length" value={card.durationSec} min={1} max={10} unit="s" onChange={(v) => onChange({ ...card, durationSec: v })} />
        </>
      )}
    </div>
  );
}

function BrowserClipRow({ label, clip, onPick, onClear, disabled }: { label: string; clip: ClipSource | null; onPick: (f: File) => void; onClear: () => void; disabled: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/40 px-3 py-2">
      <span className="text-xs text-slate-300">
        <span className="font-semibold text-white">{label}:</span>{' '}
        {clip ? `${clip.name} · ${formatDuration(clip.durationSec)} · ${clip.width}×${clip.height} · ${clip.hasAudio ? 'with sound' : 'no sound'}` : 'none'}
      </span>
      <span className="flex gap-1.5">
        <input ref={ref} type="file" accept="video/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onPick(f); e.target.value = ''; }} />
        <button type="button" className={btn.ghost} disabled={disabled} onClick={() => ref.current?.click()}>{clip ? 'Replace' : 'Choose clip'}</button>
        {clip && <button type="button" className={btn.ghost} disabled={disabled} onClick={onClear}>Remove</button>}
      </span>
    </div>
  );
}

/** Intro / outro clips joined by the browser itself (lib/clips.ts): any mode, no FFmpeg, nothing uploaded. */
function BrowserClipsPanel() {
  const { project: p, clips, setClips, busy } = useStudio();
  const [note, setNote] = useState<{ text: string; tone: 'info' | 'ok' | 'error' } | null>(null);
  const { width, height } = aspectSize(p.aspect);

  const pick = async (slot: 'intro' | 'outro', file: File) => {
    setNote({ text: `Reading ${file.name}...`, tone: 'info' });
    try {
      const clip = await probeClip(file);
      setClips({ ...clips, [slot]: clip });
      setNote({ text: `${file.name} will be joined ${slot === 'intro' ? 'before' : 'after'} every export.`, tone: 'ok' });
    } catch (err) {
      setNote({ text: err instanceof Error ? err.message : 'This clip could not be read.', tone: 'error' });
    }
  };

  return (
    <Panel kicker="Intro / Outro" title="Video clips (in the browser, any mode)">
      <p className="mb-3 text-xs text-slate-400">
        A branded intro, an outro or a sponsor spot, joined into the video while it renders, using this computer&apos;s own video hardware. Nothing is uploaded and no FFmpeg is needed.
      </p>
      <div className="space-y-2">
        <BrowserClipRow label="Intro clip" clip={clips.intro} disabled={busy} onPick={(f) => void pick('intro', f)} onClear={() => setClips({ ...clips, intro: null })} />
        <BrowserClipRow label="Outro clip" clip={clips.outro} disabled={busy} onPick={(f) => void pick('outro', f)} onClear={() => setClips({ ...clips, outro: null })} />
        <p className="text-[11px] text-slate-500">
          Clips are fitted to {width}×{height} at {p.fps} FPS (letterboxed, never stretched) and their sound is joined to the narration and music. They are used by every export from Step 3 and Social Media Prep, and kept for this session only.
        </p>
      </div>
      {note && <div className="mt-3"><Status tone={note.tone}>{note.text}</Status></div>}
    </Panel>
  );
}

export function IntroOutroTab() {
  const { project: p, update, mode, local, lastExport, addLog } = useStudio();
  const [intro, setIntro] = useState<Slot>(null);
  const [outro, setOutro] = useState<Slot>(null);
  const [main, setMain] = useState<Slot>(null);
  const [state, setState] = useState<{ busy: boolean; note: string; tone: 'info' | 'ok' | 'error' }>({ busy: false, note: '', tone: 'info' });

  const lastLocal: Slot =
    lastExport?.savedTo === 'local-folder' && lastExport.path ? { name: lastExport.filename, folder: 'exports', label: `${lastExport.filename} (last export)` } : null;
  const mainPiece = main ?? lastLocal;
  const ready = local.status.serverUp && local.status.installed;

  const upload = async (file: File | undefined, set: (s: Slot) => void) => {
    if (!file) return;
    setState({ busy: true, note: `Uploading ${file.name} (${formatBytes(file.size)}) to the local clips folder...`, tone: 'info' });
    try {
      const saved = await uploadToLocalFolder(file, file.name, 'clips');
      set({ name: saved.filename, folder: 'clips', label: file.name });
      setState({ busy: false, note: `${file.name} is ready.`, tone: 'ok' });
    } catch (err) {
      setState({ busy: false, note: err instanceof Error ? err.message : 'Upload failed.', tone: 'error' });
    }
  };

  const assemble = async () => {
    const pieces = [intro, mainPiece, outro].filter(Boolean) as NonNullable<Slot>[];
    const { width, height } = aspectSize(p.aspect);
    const outputFilename = `${stemFromProject(p)}-with-clips-${timestampTag()}.mp4`;
    setState({ busy: true, note: `Joining ${pieces.length} pieces with FFmpeg at ${width}×${height}, ${p.fps} FPS...`, tone: 'info' });
    try {
      const res = await fetch('/api/assemble', {
        method: 'POST',
        headers: { ...LOCAL_API_HEADERS, 'Content-Type': 'application/json' },
        body: JSON.stringify({ pieces: pieces.map(({ name, folder }) => ({ name, folder })), width, height, fps: p.fps, outputFilename }),
      });
      const d = await res.json();
      if (!res.ok || !d.ok) throw new Error(d.error || 'Assembly failed');
      addLog({ filename: d.outputFilename, kind: 'assembled', aspect: p.aspect, durationSec: d.durationSec, bytes: d.bytes, hasAudio: true, savedTo: 'local-folder', path: d.outputPath, note: pieces.map((x) => x.label).join(' + ') });
      setState({ busy: false, note: `Saved ${d.outputPath} (${formatDuration(d.durationSec)}, ${formatBytes(d.bytes)}).`, tone: 'ok' });
    } catch (err) {
      setState({ busy: false, note: err instanceof Error ? err.message : 'Assembly failed.', tone: 'error' });
    }
  };

  const reveal = () =>
    void fetch('/api/reveal-export', { method: 'POST', headers: { ...LOCAL_API_HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify({}) });

  const slotProps = { disabled: !local.status.serverUp || state.busy, accept: 'video/*' };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Panel kicker="Intro / Outro" title="Title cards (any mode)">
        <p className="mb-3 text-xs text-slate-400">Drawn into the video itself while it renders, so they need no FFmpeg and work in the browser on any device.</p>
        <div className="space-y-3">
          <CardEditor label="Intro card before the scroll" card={p.intro} onChange={(c) => update({ intro: c })} />
          <CardEditor label="Outro card after the scroll" card={p.outro} onChange={(c) => update({ outro: c })} />
          <p className="text-[11px] text-slate-500">Export again from Step 3 (or Social Media Prep) to include the cards.</p>
        </div>
      </Panel>

      <BrowserClipsPanel />

      {mode === 'local' && (
      <Panel kicker="Intro / Outro" title="Join existing video files with FFmpeg (Local Mode)" actions={local.status.serverUp ? <button type="button" className={btn.ghost} onClick={reveal}>Open folder</button> : undefined}>
          <div className="space-y-3">
            <FfmpegPanel />
            <SlotRow label="Intro clip" slot={intro} onClear={() => setIntro(null)} onFile={(f) => void upload(f, setIntro)} {...slotProps} />
            <SlotRow label="Main video" slot={mainPiece} onClear={() => setMain(null)} onFile={(f) => void upload(f, setMain)} {...slotProps} />
            <SlotRow label="Outro clip" slot={outro} onClear={() => setOutro(null)} onFile={(f) => void upload(f, setOutro)} {...slotProps} />
            <p className="text-[11px] text-slate-500">
              For videos that are already rendered. Every clip is fitted to {aspectSize(p.aspect).width}×{aspectSize(p.aspect).height} at {p.fps} FPS (letterboxed, never stretched); clips without sound get a silent track. The main video defaults to your last export saved to the local folder.
            </p>
            <button type="button" className={btn.primary} disabled={!ready || state.busy || !mainPiece || (!intro && !outro)} onClick={() => void assemble()}>
              {state.busy ? 'Working…' : 'Join with FFmpeg'}
            </button>
          </div>
        {state.note && <div className="mt-3"><Status tone={state.tone}>{state.note}</Status></div>}
      </Panel>
      )}
    </div>
  );
}
