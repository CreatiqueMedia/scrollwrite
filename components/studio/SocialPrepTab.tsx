'use client';

import { useState } from 'react';
import { useStudio } from '@/components/studio/StudioContext';
import { DestinationPicker, useRenderJob } from '@/components/studio/useRenderJob';
import { btn, Field, inputCls, Panel, ProgressBar, Slider, Status, Toggle } from '@/components/studio/ui';
import { cuesFromNarration, cuesFromText, toSrt, toVtt } from '@/lib/captions';
import { narrationPassages } from '@/lib/narrationAudio';
import { ASPECTS, type AspectId } from '@/lib/project';
import { renderStill, stemFromProject, timestampTag, type Destination } from '@/lib/renderJob';
import { downloadBlob } from '@/lib/scrollWriteExportClient';

// Caption limits as published by each platform; check them if a post is rejected.
const PLATFORMS = [
  { id: 'tiktok', label: 'TikTok', limit: 4000, aspect: '9:16' },
  { id: 'reels', label: 'Instagram Reels', limit: 2200, aspect: '9:16' },
  { id: 'shorts', label: 'YouTube Shorts (title)', limit: 100, aspect: '9:16' },
  { id: 'x', label: 'X', limit: 280, aspect: '16:9' },
] as const;

export function SocialPrepTab() {
  const { project: p, update, mode, local, lastExport, addLog } = useStudio();
  const [aspects, setAspects] = useState<AspectId[]>(['9:16', '1:1', '4:5']);
  const [destination, setDestination] = useState<Destination>(mode === 'local' ? 'local-folder' : 'download');
  const [thumbAt, setThumbAt] = useState(2);
  const [note, setNote] = useState('');
  const job = useRenderJob();

  const post = [p.caption.trim(), p.hashtags.trim()].filter(Boolean).join('\n\n');

  const renderAll = () =>
    void job.run(
      aspects.map((a) => ({
        kind: 'social' as const,
        label: `${a} social cut`,
        overrides: { aspect: a, hookText: p.hook.enabled ? p.hook.text : null, filenameStem: `${stemFromProject(p)}-social` },
      })),
      destination
    );

  const captions = (fmt: 'srt' | 'vtt') => {
    const passages = narrationPassages(p.markdown);
    const timed = lastExport?.narration;
    const cues = timed
      ? cuesFromNarration(timed.segments, lastExport.scrollStartSec + 1)
      : cuesFromText(passages, (p.intro.enabled ? p.intro.durationSec : 0) + 1, Math.max(1, p.durationSec - 2));
    const text = fmt === 'srt' ? toSrt(cues) : toVtt(cues);
    const name = `${stemFromProject(p)}-${timestampTag()}.${fmt}`;
    downloadBlob(new Blob([text], { type: fmt === 'srt' ? 'application/x-subrip' : 'text/vtt' }), name);
    addLog({ filename: name, kind: 'captions', aspect: '—', durationSec: 0, bytes: text.length, hasAudio: false, savedTo: 'download', note: timed ? 'timed from the narration' : 'estimated from text length' });
    setNote(timed ? `Captions timed from the narration of ${lastExport.filename}.` : 'Captions estimated from text length (export with the Narrator preset for exact timing).');
  };

  const thumbnails = async () => {
    for (const a of aspects) {
      const blob = await renderStill(p, a, thumbAt, p.hook.enabled ? p.hook.text : null);
      const name = `${stemFromProject(p)}-thumb-${a.replace(':', 'x')}-${timestampTag()}.png`;
      downloadBlob(blob, name);
      addLog({ filename: name, kind: 'thumbnail', aspect: a, durationSec: 0, bytes: blob.size, hasAudio: false, savedTo: 'download' });
    }
    setNote(`${aspects.length} thumbnail${aspects.length === 1 ? '' : 's'} downloaded.`);
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Panel kicker="Social Media Prep" title="Cuts for every platform">
        <div className="space-y-4">
          <p className="text-xs text-slate-400">
            Each format is rendered again from your text at its own size, so nothing is cropped or blurred.
          </p>
          <div className="grid grid-cols-2 gap-2">
            {ASPECTS.map((a) => (
              <Toggle
                key={a.id}
                label={a.label}
                hint={`${a.width}×${a.height}`}
                checked={aspects.includes(a.id)}
                onChange={(v) => setAspects((s) => (v ? [...s, a.id] : s.filter((x) => x !== a.id)))}
              />
            ))}
          </div>
          <Toggle label="Hook banner over the first seconds" checked={p.hook.enabled} onChange={(v) => update({ hook: { ...p.hook, enabled: v } })} />
          {p.hook.enabled && (
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <Field label="Hook headline">
                <input className={inputCls} value={p.hook.text} maxLength={90} placeholder="The one line that stops the scroll" onChange={(e) => update({ hook: { ...p.hook, text: e.target.value } })} />
              </Field>
              <Slider label="Seconds" value={p.hook.seconds} min={1} max={8} unit="s" onChange={(v) => update({ hook: { ...p.hook, seconds: v } })} />
            </div>
          )}
          <DestinationPicker value={destination} onChange={setDestination} allowLocal={mode === 'local' && local.status.serverUp} multiple />
          <button type="button" className={btn.primary} disabled={job.running || !aspects.length || !p.markdown.trim()} onClick={renderAll}>
            Render {aspects.length} format{aspects.length === 1 ? '' : 's'}
          </button>
          {job.running && <button type="button" className={`${btn.secondary} ml-2`} onClick={job.cancel}>Cancel</button>}
          {(job.running || job.progress > 0) && <ProgressBar value={job.progress} label={job.stage} />}
          {job.error && <Status tone="error">{job.error}</Status>}
          {!job.running && job.done.length > 0 && <Status tone="ok">Rendered {job.done.map((d) => d.filename).join(', ')}</Status>}
        </div>
      </Panel>

      <Panel kicker="Social Media Prep" title="Captions, thumbnails & post text">
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn.secondary} disabled={!p.markdown.trim()} onClick={() => captions('srt')}>Captions .srt</button>
            <button type="button" className={btn.secondary} disabled={!p.markdown.trim()} onClick={() => captions('vtt')}>Captions .vtt</button>
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <Slider label="Thumbnail frame at" value={thumbAt} min={0} max={Math.max(5, Math.round(p.durationSec))} unit="s" onChange={setThumbAt} />
            <button type="button" className={btn.secondary} disabled={!p.markdown.trim() || !aspects.length} onClick={() => void thumbnails()}>Thumbnails (PNG)</button>
          </div>
          <Field label="Caption">
            <textarea className={`${inputCls} min-h-[110px]`} value={p.caption} onChange={(e) => update({ caption: e.target.value })} placeholder="What the video is about, in your voice." />
          </Field>
          <Field label="Hashtags">
            <input className={inputCls} value={p.hashtags} onChange={(e) => update({ hashtags: e.target.value })} placeholder="#history #research" />
          </Field>
          <ul className="grid grid-cols-2 gap-2 text-[11px]">
            {PLATFORMS.map((pl) => {
              const n = pl.id === 'shorts' ? p.caption.trim().length : post.length;
              return (
                <li key={pl.id} className={`rounded-lg border px-2.5 py-1.5 ${n > pl.limit ? 'border-rose-400/50 text-rose-200' : 'border-slate-800 text-slate-300'}`}>
                  {pl.label}: <span className="font-mono tabular-nums">{n}/{pl.limit}</span>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            className={btn.ghost}
            disabled={!post}
            onClick={() => navigator.clipboard?.writeText(post).then(() => setNote('Caption and hashtags copied.'), () => setNote('Copy blocked by the browser.'))}
          >
            Copy caption + hashtags
          </button>
          {note && <Status>{note}</Status>}
        </div>
      </Panel>
    </div>
  );
}
