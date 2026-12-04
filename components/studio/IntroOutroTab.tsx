'use client';

import { useRef, useState } from 'react';
import { useStudio } from '@/components/studio/StudioContext';
import { btn, Field, formatBytes, formatDuration, inputCls, Panel, ProgressBar, Slider, Status, Toggle } from '@/components/studio/ui';
import { aspectSize, type CardSettings } from '@/lib/project';
import { stemFromProject, timestampTag } from '@/lib/renderJob';
import { LOCAL_API_HEADERS, uploadToLocalFolder } from '@/lib/scrollWriteExportClient';
import { probeClip, type ClipSource } from '@/lib/clips';
import { introOutroDurationError, validIntroOutroDuration } from '@/lib/clipDuration';
import { createBuiltInSound, type BuiltInSound } from '@/lib/builtInAudio';
import { decodeAudioFile } from '@/lib/narrationAudio';
import { buildExportOptions, pickSaveFile } from '@/lib/renderJob';
import { canStreamToFile, exportScrollVideo } from '@/lib/export';
import { downloadBlob } from '@/lib/scrollWriteExportClient';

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
          {!validIntroOutroDuration(card.durationSec) && (
            <Status tone="warn">This saved card is {card.durationSec} seconds. Set it to 5–30 seconds before exporting; its saved value has not been changed.</Status>
          )}
          <Slider label="Length" value={card.durationSec} min={5} max={30} unit="s" onChange={(v) => onChange({ ...card, durationSec: v })} />
          {!validIntroOutroDuration(card.durationSec) && <button type="button" className={btn.secondary} onClick={() => onChange({ ...card, durationSec: 5 })}>Set {label.startsWith('Intro') ? 'intro' : 'outro'} card to 5 seconds</button>}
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
      if (!validIntroOutroDuration(clip.durationSec)) throw new Error(introOutroDurationError(file.name));
      setClips((current) => ({ ...current, [slot]: clip }));
      setNote({ text: `${file.name} will be joined ${slot === 'intro' ? 'before' : 'after'} every export.`, tone: 'ok' });
    } catch (err) {
      setNote({ text: err instanceof Error ? err.message : 'This clip could not be read.', tone: 'error' });
    }
  };

  return (
    <Panel kicker="Intro / Outro" title="Video clips (in the browser, any mode)">
      <p className="mb-3 text-xs text-slate-400">
        Add an intro or outro of 5–30 seconds before exporting. They are joined using this computer&apos;s own video hardware. Nothing is uploaded and no FFmpeg is needed. Export without clips if you want the scroll video on its own.
      </p>
      <div className="space-y-2">
        <BrowserClipRow label="Intro clip" clip={clips.intro} disabled={busy} onPick={(f) => void pick('intro', f)} onClear={() => setClips((current) => ({ ...current, intro: null }))} />
        <BrowserClipRow label="Outro clip" clip={clips.outro} disabled={busy} onPick={(f) => void pick('outro', f)} onClear={() => setClips((current) => ({ ...current, outro: null }))} />
        <p className="text-[11px] text-slate-500">
          Clips are fitted to {width}×{height} at {p.fps} FPS (letterboxed, never stretched) and their sound is joined to the narration and music. They are used by every export from Step 3 and Social Media Prep, and kept for this session only.
        </p>
      </div>
      {note && <div className="mt-3"><Status tone={note.tone}>{note.text}</Status></div>}
    </Panel>
  );
}

function BookendAudioPanel() {
  const { project: p, update, bookendAudio, setBookendAudio, busy } = useStudio();
  const [note, setNote] = useState<{ text: string; tone: 'info' | 'ok' | 'error' } | null>(null);
  const previewRef = useRef<AudioBufferSourceNode | null>(null);
  const chooseFile = async (slot: 'intro' | 'outro', file: File | undefined) => {
    if (!file) return;
    setNote({ text: `Reading ${file.name}...`, tone: 'info' });
    try {
      const buffer = await decodeAudioFile(file);
      setBookendAudio((current) => ({ ...current, [slot]: { buffer, name: file.name } }));
      setNote({ text: `${file.name} selected for the ${slot}.`, tone: 'ok' });
    } catch (error) {
      setNote({ text: `Could not decode ${file.name}: ${error instanceof Error ? error.message : String(error)}`, tone: 'error' });
    }
  };
  const preview = (slot: 'intro' | 'outro') => {
    const sound = bookendAudio[slot];
    if (!sound) return;
    previewRef.current?.stop();
    const context = new AudioContext();
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = sound.buffer;
    gain.gain.value = slot === 'intro' ? p.introMusicVolume : p.outroMusicVolume;
    source.connect(gain).connect(context.destination);
    source.onended = () => {
      if (previewRef.current === source) previewRef.current = null;
      void context.close();
    };
    source.start(0, 0, Math.min(10, sound.buffer.duration));
    previewRef.current = source;
  };
  return (
    <Panel kicker="Intro / Outro" title="Intro and outro audio">
      <p className="mb-3 text-xs text-slate-400">
        Pick separate music or effects for each clip or title card. Sound loops to fit and mixes with the clip&apos;s existing audio. The built-in sounds are synthesized on this device, not recordings.
      </p>
      <div className="space-y-4">
        {(['intro', 'outro'] as const).map((slot) => (
          <div key={slot} className="space-y-2 rounded-lg border border-slate-800 p-3">
            <p className="text-xs font-semibold text-white">{slot === 'intro' ? 'Intro' : 'Outro'} audio: {bookendAudio[slot]?.name ?? 'none'}</p>
            <Field label={`${slot === 'intro' ? 'Intro' : 'Outro'} built-in sound`}>
              <select className={inputCls} value="" disabled={busy} onChange={(e) => {
                if (!e.target.value) return;
                const kind = e.target.value as BuiltInSound;
                const labels: Record<BuiltInSound, string> = { instrumental: 'Gentle instrumental', ocean: 'Ocean waves (synthesized)', fireplace: 'Fireplace crackle (synthesized)' };
                const buffer = createBuiltInSound(kind);
                setBookendAudio((current) => ({ ...current, [slot]: { buffer, name: labels[kind] } }));
                setNote({ text: `${labels[kind]} selected for the ${slot}.`, tone: 'ok' });
              }}>
                <option value="">Choose a built-in sound…</option>
                <option value="instrumental">Gentle instrumental</option>
                <option value="ocean">Ocean waves (synthesized)</option>
                <option value="fireplace">Fireplace crackle (synthesized)</option>
              </select>
            </Field>
            <Field label={`${slot === 'intro' ? 'Intro' : 'Outro'} audio file`}>
              <input type="file" accept="audio/*" disabled={busy} className={inputCls} onChange={(e) => { void chooseFile(slot, e.target.files?.[0]); e.target.value = ''; }} />
            </Field>
            <Slider label={`${slot === 'intro' ? 'Intro' : 'Outro'} audio volume`} value={Math.round((slot === 'intro' ? p.introMusicVolume : p.outroMusicVolume) * 100)} min={0} max={100} unit="%" onChange={(v) => update(slot === 'intro' ? { introMusicVolume: v / 100 } : { outroMusicVolume: v / 100 })} disabled={busy} />
            {bookendAudio[slot] && <div className="flex gap-2">
              <button type="button" className={btn.ghost} onClick={() => preview(slot)}>▶ Preview</button>
              <button type="button" className={btn.ghost} disabled={busy} onClick={() => setBookendAudio((current) => ({ ...current, [slot]: null }))}>Remove {slot} audio</button>
            </div>}
          </div>
        ))}
        <p className="text-[11px] text-slate-500">Audio selections last for this session. Use uploaded audio only when you have the rights. When a clip and card are both enabled, both appear; the selected audio plays over the clip. This audio applies to browser exports and browser joining, not the separate FFmpeg joiner below.</p>
      </div>
      {note && <div className="mt-3"><Status tone={note.tone}>{note.text}</Status></div>}
    </Panel>
  );
}

function BrowserAssemblyPanel() {
  const { project: p, clips, bookendAudio, lastExport, addLog, busy, setBusy } = useStudio();
  const [main, setMain] = useState<ClipSource | null>(null);
  const [destination, setDestination] = useState<'download' | 'file'>('download');
  const [state, setState] = useState<{ running: boolean; progress: number; note: string; tone: 'info' | 'ok' | 'error' }>({ running: false, progress: 0, note: '', tone: 'info' });
  const abort = useRef<AbortController | null>(null);
  const pick = async (file: File) => {
    setState({ running: false, progress: 0, note: `Reading ${file.name}...`, tone: 'info' });
    try {
      const clip = await probeClip(file);
      setMain(clip);
      setState({ running: false, progress: 0, note: `${file.name} selected as the main video.`, tone: 'ok' });
    } catch (error) {
      setState({ running: false, progress: 0, note: error instanceof Error ? error.message : String(error), tone: 'error' });
    }
  };
  const assemble = async () => {
    if (!main || (!clips.intro && !clips.outro)) return;
    const filename = `${stemFromProject(p)}-with-clips-${timestampTag()}.mp4`;
    let handle: FileSystemFileHandle | null = null;
    try {
      if (destination === 'file') {
        handle = await pickSaveFile(filename, 'mp4');
        if (!handle) throw new Error('Direct saving requires Chrome or Edge on a computer. Choose Download instead.');
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setState({ running: false, progress: 0, note: error instanceof Error ? error.message : String(error), tone: 'error' });
      return;
    }
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true);
    setState({ running: true, progress: 0, note: 'Joining video on this device...', tone: 'info' });
    let writable: FileSystemWritableFileStream | null = null;
    try {
      if (handle) writable = await handle.createWritable();
      const options = buildExportOptions(p, {}, main.durationSec);
      const result = await exportScrollVideo({
        ...options,
        intro: null,
        outro: null,
        hook: null,
        exportFormat: 'mp4',
        mainClip: main,
        introClip: clips.intro,
        outroClip: clips.outro,
        introMusic: bookendAudio.intro ? { buffer: bookendAudio.intro.buffer, volume: p.introMusicVolume } : null,
        outroMusic: bookendAudio.outro ? { buffer: bookendAudio.outro.buffer, volume: p.outroMusicVolume } : null,
        writable,
        signal: controller.signal,
        onProgress: (progress) => setState((s) => ({ ...s, progress })),
      });
      const outputName = filename.replace(/\.mp4$/, `.${result.extension}`);
      if (result.blob) downloadBlob(result.blob, outputName);
      addLog({ filename: outputName, kind: 'assembled', aspect: p.aspect, durationSec: result.totalSec, bytes: result.bytes, hasAudio: result.hasAudio, savedTo: handle ? 'file' : 'download', note: `Wrapped ${main.name} in browser` });
      setState({ running: false, progress: 1, note: `${outputName} ${handle ? 'saved' : 'downloaded'}.`, tone: 'ok' });
    } catch (error) {
      if (writable) {
        try { await writable.abort(); } catch { /* already closed */ }
      }
      setState({ running: false, progress: 0, note: error instanceof DOMException && error.name === 'AbortError' ? 'Assembly cancelled.' : error instanceof Error ? error.message : String(error), tone: 'error' });
    } finally {
      abort.current = null;
      setBusy(false);
    }
  };
  return (
    <Panel kicker="Intro / Outro" title="Wrap an existing video in the browser">
      <div className="space-y-3">
        <p className="text-xs text-slate-400">Choose an existing main video and the intro or outro clips above. The main video has no 5–30-second limit. Everything stays on this device. If the main video already has clips, joining adds another copy.</p>
        <BrowserClipRow label="Main video" clip={main} disabled={busy} onPick={(f) => void pick(f)} onClear={() => setMain(null)} />
        {lastExport?.result.blob && <button type="button" className={btn.ghost} disabled={busy} onClick={() => void pick(new File([lastExport.result.blob!], lastExport.filename, { type: lastExport.result.blob!.type }))}>Use last downloaded export</button>}
        <Field label="Save assembled video">
          <select className={inputCls} value={destination} disabled={busy} onChange={(e) => setDestination(e.target.value as 'download' | 'file')}>
            <option value="download">Download</option>
            <option value="file" disabled={!canStreamToFile()}>Save directly to a file (Chrome / Edge)</option>
          </select>
        </Field>
        <div className="flex gap-2">
          <button type="button" className={btn.primary} disabled={busy || !main || (!clips.intro && !clips.outro)} onClick={() => void assemble()}>Join in browser</button>
          {state.running && <button type="button" className={btn.secondary} onClick={() => abort.current?.abort()}>Cancel</button>}
        </div>
        {state.running && <ProgressBar value={state.progress} label={state.note} />}
        {!state.running && state.note && <Status tone={state.tone}>{state.note}</Status>}
      </div>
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
    const pieces = [
      ...(intro ? [{ ...intro, role: 'intro' as const }] : []),
      ...(mainPiece ? [{ ...mainPiece, role: 'main' as const }] : []),
      ...(outro ? [{ ...outro, role: 'outro' as const }] : []),
    ];
    const { width, height } = aspectSize(p.aspect);
    const outputFilename = `${stemFromProject(p)}-with-clips-${timestampTag()}.mp4`;
    setState({ busy: true, note: `Joining ${pieces.length} pieces with FFmpeg at ${width}×${height}, ${p.fps} FPS...`, tone: 'info' });
    try {
      const res = await fetch('/api/assemble', {
        method: 'POST',
        headers: { ...LOCAL_API_HEADERS, 'Content-Type': 'application/json' },
        body: JSON.stringify({ pieces: pieces.map(({ name, folder, role }) => ({ name, folder, role })), width, height, fps: p.fps, outputFilename }),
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
      <BookendAudioPanel />
      <BrowserAssemblyPanel />

      {mode === 'local' && (
      <Panel kicker="Intro / Outro" title="Join existing video files with FFmpeg (Local Mode)" actions={local.status.serverUp ? <button type="button" className={btn.ghost} onClick={reveal}>Open folder</button> : undefined}>
          <div className="space-y-3">
            <FfmpegPanel />
            <SlotRow label="Intro clip" slot={intro} onClear={() => setIntro(null)} onFile={(f) => void upload(f, setIntro)} {...slotProps} />
            <SlotRow label="Main video" slot={mainPiece} onClear={() => setMain(null)} onFile={(f) => void upload(f, setMain)} {...slotProps} />
            <SlotRow label="Outro clip" slot={outro} onClear={() => setOutro(null)} onFile={(f) => void upload(f, setOutro)} {...slotProps} />
            <p className="text-[11px] text-slate-500">
              For videos that are already rendered. Intro and outro clips must each be 5–30 seconds; the main video has no such limit. Every clip is fitted to {aspectSize(p.aspect).width}×{aspectSize(p.aspect).height} at {p.fps} FPS (letterboxed, never stretched); clips without sound get a silent track. The main video defaults to your last export saved to the local folder. Lengths are checked when you join.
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
