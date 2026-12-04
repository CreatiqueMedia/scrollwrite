'use client';

import { useMemo, useRef, useState } from 'react';
import { useStudio } from '@/components/studio/StudioContext';
import { DestinationPicker, useRenderJob } from '@/components/studio/useRenderJob';
import { btn, Field, formatBytes, formatDuration, inputCls, Panel, ProgressBar, Slider, Status, Toggle } from '@/components/studio/ui';
import { CURATED_FOUR_VOICES, MAX_NARRATION_RATE } from '@/lib/narration';
import { speakWithKokoro, stopKokoroPlayback } from '@/lib/neuralTts';
import { decodeAudioFile, narrationPassages } from '@/lib/narrationAudio';
import { fitDurationSec, stemFromProject, type Destination } from '@/lib/renderJob';
import { LOCAL_API_HEADERS } from '@/lib/scrollWriteExportClient';

type Section = { id: string; title: string; text: string };

/** Sections by heading; without headings, groups of paragraphs of roughly 120 words. */
export function splitSections(markdown: string): Section[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const out: Section[] = [];
  let cur: { title: string; lines: string[] } | null = null;
  for (const line of lines) {
    const h = line.match(/^#{1,3}\s+(.*)$/);
    if (h) {
      if (cur && cur.lines.join('').trim()) out.push({ id: `s${out.length}`, title: cur.title, text: cur.lines.join('\n').trim() });
      cur = { title: h[1].trim(), lines: [line] };
    } else {
      if (!cur) cur = { title: 'Opening', lines: [] };
      cur.lines.push(line);
    }
  }
  if (cur && cur.lines.join('').trim()) out.push({ id: `s${out.length}`, title: cur.title, text: cur.lines.join('\n').trim() });
  if (out.length > 1) return out;

  const paras = markdown.split(/\n{2,}/).map((s) => s.trim()).filter(Boolean);
  const groups: Section[] = [];
  let buf: string[] = [];
  let words = 0;
  for (const para of paras) {
    buf.push(para);
    words += para.split(/\s+/).length;
    if (words >= 120) {
      groups.push({ id: `p${groups.length}`, title: buf[0].replace(/[#*_`]/g, '').slice(0, 60), text: buf.join('\n\n') });
      buf = [];
      words = 0;
    }
  }
  if (buf.length) groups.push({ id: `p${groups.length}`, title: buf[0].replace(/[#*_`]/g, '').slice(0, 60), text: buf.join('\n\n') });
  return groups;
}

export function ExcerptsTab() {
  const { project: p, mode, local } = useStudio();
  const sections = useMemo(() => splitSections(p.markdown), [p.markdown]);
  const [picked, setPicked] = useState<string[]>([]);
  const [destination, setDestination] = useState<Destination>(mode === 'local' ? 'local-folder' : 'download');
  const job = useRenderJob();

  const chosen = sections.filter((s) => picked.includes(s.id));
  const render = () =>
    void job.run(
      chosen.map((s, i) => ({
        kind: 'excerpt' as const,
        label: s.title,
        overrides: { markdown: s.text, filenameStem: `${stemFromProject(p)}-excerpt-${String(i + 1).padStart(2, '0')}` },
      })),
      destination
    );

  return (
    <Panel kicker="Excerpts" title="Short clips from sections of your text">
      {!sections.length ? (
        <Status tone="info">Add text in Step 1 first. Headings (#, ##, ###) mark the sections; without headings the text is grouped every ~120 words.</Status>
      ) : (
        <div className="space-y-4">
          <div className="flex gap-2">
            <button type="button" className={btn.ghost} onClick={() => setPicked(sections.map((s) => s.id))}>Select all</button>
            <button type="button" className={btn.ghost} onClick={() => setPicked([])}>Clear</button>
          </div>
          <ul className="max-h-[42vh] space-y-2 overflow-y-auto pr-1">
            {sections.map((s) => {
              const w = s.text.split(/\s+/).length;
              return (
                <li key={s.id}>
                  <Toggle
                    label={s.title}
                    hint={`${w} words · about ${formatDuration(p.presetMode === 'narrator' ? (w / 150) * 60 / p.voiceRate + 2 : fitDurationSec(s.text, p))}`}
                    checked={picked.includes(s.id)}
                    onChange={(v) => setPicked((x) => (v ? [...x, s.id] : x.filter((id) => id !== s.id)))}
                  />
                </li>
              );
            })}
          </ul>
          <DestinationPicker value={destination} onChange={setDestination} allowLocal={mode === 'local' && local.status.serverUp} multiple={chosen.length > 1} />
          <p className="text-[11px] text-slate-500">Each excerpt uses your Step 2 style, frame and preset{p.presetMode === 'narrator' ? ', with its own narration' : ''}, and the hook and title cards if they are on.</p>
          <button type="button" className={btn.primary} disabled={job.running || !chosen.length} onClick={render}>
            Render {chosen.length} excerpt{chosen.length === 1 ? '' : 's'}
          </button>
          {job.running && <button type="button" className={`${btn.secondary} ml-2`} onClick={job.cancel}>Cancel</button>}
          {(job.running || job.progress > 0) && <ProgressBar value={job.progress} label={job.stage} />}
          {job.error && <Status tone="error">{job.error}</Status>}
          {!job.running && job.done.length > 0 && <Status tone="ok">Rendered {job.done.length} excerpt{job.done.length === 1 ? '' : 's'}.</Status>}
        </div>
      )}
    </Panel>
  );
}

export function VoiceAudioTab() {
  const { project: p, update, music, setMusic } = useStudio();
  const [note, setNote] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<AudioBufferSourceNode | null>(null);

  const pickMusic = async (file: File | undefined) => {
    if (!file) return;
    setNote(`Decoding ${file.name}...`);
    try {
      const buffer = await decodeAudioFile(file);
      setMusic({ buffer, name: file.name });
      setNote(`${file.name}: ${formatDuration(buffer.duration)}, loops under the whole video.`);
    } catch {
      setNote(`Could not decode ${file.name}. Try MP3, WAV, M4A or OGG.`);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const previewMusic = () => {
    if (!music) return;
    previewRef.current?.stop();
    const ctx = new AudioContext();
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = p.musicVolume;
    src.buffer = music.buffer;
    src.connect(gain).connect(ctx.destination);
    src.start(0, 0, Math.min(10, music.buffer.duration));
    src.onended = () => void ctx.close();
    previewRef.current = src;
  };

  const sample = narrationPassages(p.markdown)[0] ?? 'This is how your narrator will sound.';

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Panel kicker="Voice & Audio" title="Narrator">
        <div className="space-y-4">
          <Toggle
            label="Use the Narrator preset"
            hint="Kokoro-82M runs in the browser on this computer. The first use downloads the model; after that it works offline."
            checked={p.presetMode === 'narrator'}
            onChange={(v) => update({ presetMode: v ? 'narrator' : 'scroll_only', presetId: null, settingsSaved: false })}
          />
          <Field label="Voice">
            <select className={inputCls} value={p.voiceId} onChange={(e) => update({ voiceId: e.target.value as typeof p.voiceId })}>
              {CURATED_FOUR_VOICES.map((v) => <option key={v.id} value={v.id}>{v.label.replace(' (Best Free)', '')}</option>)}
            </select>
          </Field>
          <Slider label="Reading rate" value={p.voiceRate} min={0.7} max={MAX_NARRATION_RATE} step={0.01} unit="×" onChange={(v) => update({ voiceRate: v })} />
          <div className="flex gap-2">
            <button
              type="button"
              className={btn.secondary}
              onClick={async () => {
                setNote('Loading the neural voice...');
                const r = await speakWithKokoro({ text: sample.slice(0, 260), preset: CURATED_FOUR_VOICES.find((v) => v.id === p.voiceId) ?? CURATED_FOUR_VOICES[0], rate: p.voiceRate, onStatus: (m) => m && setNote(m) });
                if (!r.ok) setNote(`Neural voice unavailable: ${r.reason}`);
              }}
            >
              ▶ Preview narrator
            </button>
            <button type="button" className={btn.ghost} onClick={() => stopKokoroPlayback()}>Stop</button>
          </div>
        </div>
      </Panel>

      <Panel kicker="Voice & Audio" title="Music bed">
        <div className="space-y-4">
          <input ref={fileRef} type="file" accept="audio/*" className="hidden" onChange={(e) => void pickMusic(e.target.files?.[0])} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn.secondary} onClick={() => fileRef.current?.click()}>{music ? 'Replace music' : 'Add music'}</button>
            {music && <button type="button" className={btn.ghost} onClick={previewMusic}>▶ Preview 10 s</button>}
            {music && <button type="button" className={btn.ghost} onClick={() => { previewRef.current?.stop(); setMusic(null); setNote('Music removed.'); }}>Remove</button>}
          </div>
          <Slider label="Music volume" value={Math.round(p.musicVolume * 100)} min={0} max={100} unit="%" onChange={(v) => update({ musicVolume: v / 100 })} />
          <Toggle label="Duck the music under the narrator" hint="The music dips while the voice speaks and comes back up in the pauses." checked={p.ducking} onChange={(v) => update({ ducking: v })} />
          <p className="text-[11px] text-slate-500">Use music you have the rights to. The music is kept for this session only and is not saved with the project.</p>
        </div>
      </Panel>
      {note && <div className="lg:col-span-2"><Status>{note}</Status></div>}
    </div>
  );
}

export function ExportLogTab() {
  const { log, clearLog, mode, local } = useStudio();
  const reveal = (filename?: string) =>
    void fetch('/api/reveal-export', { method: 'POST', headers: { ...LOCAL_API_HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify({ filename }) });

  return (
    <Panel
      kicker="Export Log"
      title="Everything you have made"
      actions={
        <>
          {mode === 'local' && local.status.serverUp && <button type="button" className={btn.ghost} onClick={() => reveal()}>Open ScrollWrite folder</button>}
          {log.length > 0 && <button type="button" className={btn.ghost} onClick={() => window.confirm('Clear the export log? Your files are not deleted.') && clearLog()}>Clear log</button>}
        </>
      }
    >
      {!log.length ? (
        <p className="text-xs text-slate-400">Nothing exported yet. The log is kept in this browser.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-2 pr-3">When</th>
                <th className="py-2 pr-3">File</th>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 pr-3">Frame</th>
                <th className="py-2 pr-3">Length</th>
                <th className="py-2 pr-3">Size</th>
                <th className="py-2 pr-3">Audio</th>
                <th className="py-2">Saved</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-slate-200">
              {log.map((e) => (
                <tr key={e.id}>
                  <td className="py-2 pr-3 font-mono text-[11px] text-slate-400">{new Date(e.at).toLocaleString()}</td>
                  <td className="py-2 pr-3">
                    <span className="block font-semibold">{e.filename}</span>
                    {e.note && <span className="block text-[11px] text-slate-500">{e.note}</span>}
                  </td>
                  <td className="py-2 pr-3">{e.kind}</td>
                  <td className="py-2 pr-3">{e.aspect}</td>
                  <td className="py-2 pr-3 font-mono">{e.durationSec ? formatDuration(e.durationSec) : '—'}</td>
                  <td className="py-2 pr-3 font-mono">{formatBytes(e.bytes)}</td>
                  <td className="py-2 pr-3">{e.kind === 'video' || e.kind === 'social' || e.kind === 'excerpt' || e.kind === 'assembled' ? (e.hasAudio ? 'yes' : 'silent') : '—'}</td>
                  <td className="py-2">
                    {e.savedTo === 'local-folder' && mode === 'local' ? (
                      <button type="button" className="text-cyan-300 underline-offset-2 hover:underline" onClick={() => reveal(e.filename)} title={e.path}>Show in folder</button>
                    ) : (
                      <span className="text-slate-400" title={e.path}>{e.savedTo === 'file' ? `file${e.path ? `: ${e.path}` : ''}` : e.savedTo}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
