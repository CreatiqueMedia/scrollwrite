'use client';

import { useEffect, useRef, useState } from 'react';
import { Editor } from '@/components/Editor';
import { PreviewCanvas } from '@/components/PreviewCanvas';
import { useStudio } from '@/components/studio/StudioContext';
import { DestinationPicker, useRenderJob } from '@/components/studio/useRenderJob';
import { btn, Field, formatBytes, formatDuration, inputCls, Panel, ProgressBar, Slider, Status, Toggle } from '@/components/studio/ui';
import { ACCEPTED_FILES, loadDocument } from '@/lib/loadDocument';
import { CURATED_FOUR_VOICES, MAX_NARRATION_RATE, MAX_NARRATED_SCROLL_SPEED_PX } from '@/lib/narration';
import { speakWithKokoro, stopKokoroPlayback } from '@/lib/neuralTts';
import { narrationPassages } from '@/lib/narrationAudio';
import { ASPECTS, aspectSize, SAMPLE_TEXT, type PresetMode } from '@/lib/project';
import { canStreamToFile, estimateExportBytes, MAX_IN_MEMORY_BYTES } from '@/lib/export';
import { buildExportOptions, fitDurationSec, type Destination } from '@/lib/renderJob';
import { PREMADE_NARRATOR_PRESETS, PREMADE_SCROLL_ONLY_PRESETS } from '@/lib/scrollPresets';

const STEPS = ['Step 1', 'Load Text', 'Step 2', 'Step 3 Export'];

export function TextToVideoTab({ onOpenTab }: { onOpenTab: (tab: 'social-prep' | 'intro-outro') => void }) {
  const studio = useStudio();
  const { project: p, update, mode, local, setLastExport, lastExport } = studio;
  const [step, setStep] = useState(0);
  const panels = useRef<(HTMLDivElement | null)[]>([]);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [loadState, setLoadState] = useState<{ busy: boolean; progress: number; note: string; tone: 'info' | 'ok' | 'error' }>({ busy: false, progress: 0, note: '', tone: 'info' });
  const [voiceNote, setVoiceNote] = useState('');
  const job = useRenderJob();
  const [destination, setDestination] = useState<Destination>('download');

  const { width, height } = aspectSize(p.aspect);
  const words = p.markdown.trim() ? p.markdown.trim().split(/\s+/).length : 0;

  useEffect(() => {
    if (mode === 'local' && local.status.serverUp) queueMicrotask(() => setDestination('local-folder'));
    else if (canStreamToFile()) queueMicrotask(() => setDestination('file'));
  }, [mode, local.status.serverUp]);

  const goTo = (i: number) => {
    setStep(i);
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const panel = panels.current[i];
    // Scroll only the step track: scrollIntoView would also shift the whole window sideways.
    if (panel && trackRef.current) trackRef.current.scrollTo({ left: panel.offsetLeft, behavior: reduce ? 'auto' : 'smooth' });
    setTimeout(() => panel?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true }), reduce ? 0 : 450);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      if (e.key === 'ArrowLeft' && step > 0) goTo(step - 1);
      if (e.key === 'ArrowRight' && step < 3) {
        if (step === 1 && !p.textSaved) return;
        if (step === 2 && !p.settingsSaved) return;
        goTo(step + 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setLoadState({ busy: true, progress: 0, note: `Opening ${file.name}...`, tone: 'info' });
    try {
      const doc = await loadDocument(file, (f, s) => setLoadState((st) => ({ ...st, progress: f, note: s })));
      update({ markdown: doc.text, source: doc.source, textSaved: false, settingsSaved: false });
      setLoadState({ busy: false, progress: 1, note: `${doc.note} Click Save Text when it looks right.`, tone: 'ok' });
    } catch (err) {
      setLoadState({ busy: false, progress: 0, note: err instanceof Error ? err.message : 'Could not read that file.', tone: 'error' });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const applyPreset = (mode: PresetMode, id: string, speed: number) => {
    const patch = { presetMode: mode, presetId: id, scrollSpeed: speed, settingsSaved: false };
    update({ ...patch, durationSec: fitDurationSec(p.markdown, { ...p, ...patch }) });
  };

  const previewVoice = async () => {
    const first = narrationPassages(p.markdown)[0];
    if (!first) return setVoiceNote('Add some text first.');
    const preset = CURATED_FOUR_VOICES.find((v) => v.id === p.voiceId) ?? CURATED_FOUR_VOICES[0];
    setVoiceNote('Loading the neural voice (the first time downloads the model, then it works offline)...');
    const r = await speakWithKokoro({ text: first.slice(0, 260), preset, rate: p.voiceRate, onStatus: (m) => m && setVoiceNote(m) });
    if (!r.ok) setVoiceNote(`Neural voice unavailable: ${r.reason}`);
  };

  const options = buildExportOptions(p, {}, p.durationSec);
  const memBytes = estimateExportBytes(options);
  const tooBigForMemory = memBytes > MAX_IN_MEMORY_BYTES;

  const exportNow = async () => {
    const outs = await job.run([{ kind: 'video', label: 'Scroll video' }], destination);
    const out = outs[0];
    if (out) {
      setLastExport({ ...out, url: out.result.blob ? URL.createObjectURL(out.result.blob) : null });
      if (out.narration) update({ durationSec: out.scrollSec });
    }
  };

  const panelCls = 'w-full shrink-0 snap-start px-0.5';
  const highlight = 'ring-2 ring-cyan-300 ring-offset-2 ring-offset-[#07090d] animate-pulse';

  return (
    <div className="space-y-4">
      <ol className="flex flex-wrap items-center gap-2" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button
              type="button"
              onClick={() => (i <= 1 || (i === 2 && p.textSaved) || (i === 3 && p.textSaved && p.settingsSaved) ? goTo(i) : undefined)}
              aria-current={step === i ? 'step' : undefined}
              className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                step === i ? 'bg-cyan-400 text-slate-950' : 'sw-metal-pill text-slate-300 hover:text-white'
              }`}
            >
              {s}
            </button>
          </li>
        ))}
        <li className="ml-auto text-[11px] text-slate-500">Alt + ← / → to move between steps</li>
      </ol>

      <div ref={trackRef} className="relative flex snap-x snap-mandatory gap-6 overflow-x-hidden" style={{ scrollBehavior: 'auto' }}>
        {/* STEP 1 LANDING */}
        <div ref={(el) => { panels.current[0] = el; }} className={panelCls} aria-hidden={step !== 0}>
          <Panel kicker="Step 1" title="Paste or Load Text">
            <div className="flex min-h-[48vh] flex-col items-center justify-center gap-6 text-center">
              <p className="max-w-xl text-sm text-slate-300">
                Bring in an essay, script or notes: paste it, or load a Markdown, text, HTML or PDF file (scanned PDFs are read with OCR).
              </p>
              <button type="button" onClick={() => goTo(1)} className="rounded-2xl bg-cyan-400 px-10 py-6 text-xl font-extrabold text-slate-950 shadow-[0_0_48px_rgba(34,211,238,0.35)] transition hover:scale-[1.02] hover:bg-cyan-300">
                Load Text →
              </button>
              {p.markdown.trim() && (
                <p className="text-xs text-slate-400">
                  Your last project is still here: {p.source} · {words.toLocaleString()} words.
                </p>
              )}
            </div>
          </Panel>
        </div>

        {/* LOAD / PASTE */}
        <div ref={(el) => { panels.current[1] = el; }} className={panelCls} aria-hidden={step !== 1}>
          <Panel
            kicker="Step 1"
            title="Load Text"
            actions={
              <>
                <button type="button" className={btn.ghost} onClick={() => goTo(0)}>← Go Back</button>
                <input ref={fileRef} type="file" accept={ACCEPTED_FILES} className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
                <button type="button" className={btn.secondary} onClick={() => fileRef.current?.click()} disabled={loadState.busy}>
                  Load .md / .txt / .pdf
                </button>
              </>
            }
          >
            <div
              className="space-y-3"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void onFile(e.dataTransfer.files?.[0]);
              }}
            >
              <Editor
                value={p.markdown}
                onChange={(v) => update({ markdown: v, textSaved: false, settingsSaved: false, source: p.source || 'Pasted text' })}
                sampleText={SAMPLE_TEXT}
              />
              {loadState.busy && <ProgressBar value={loadState.progress} label={loadState.note} />}
              {!loadState.busy && loadState.note && <Status tone={loadState.tone}>{loadState.note}</Status>}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-400">Source: {p.source} · drop a file anywhere here</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className={btn.secondary}
                    disabled={!p.markdown.trim()}
                    onClick={() => update({ textSaved: true, durationSec: fitDurationSec(p.markdown, p) })}
                  >
                    {p.textSaved ? 'Text Saved ✓' : 'Save Text'}
                  </button>
                  <button type="button" className={`${btn.primary} ${p.textSaved && step === 1 ? highlight : ''}`} disabled={!p.textSaved} onClick={() => goTo(2)}>
                    Move to Step 2 →
                  </button>
                </div>
              </div>
            </div>
          </Panel>
        </div>

        {/* STEP 2 */}
        <div ref={(el) => { panels.current[2] = el; }} className={panelCls} aria-hidden={step !== 2}>
          <Panel
            kicker="Step 2"
            title="Presets & Settings"
            actions={<button type="button" className={btn.ghost} onClick={() => goTo(1)}>← Go Back</button>}
          >
            <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Preset type">
                  {(['narrator', 'scroll_only'] as PresetMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="radio"
                      aria-checked={p.presetMode === m}
                      onClick={() => {
                        const first = m === 'narrator' ? PREMADE_NARRATOR_PRESETS[0] : PREMADE_SCROLL_ONLY_PRESETS[0];
                        applyPreset(m, first.id, first.scrollSpeedPxPerSec);
                      }}
                      className={`rounded-xl border px-3 py-3 text-left transition ${p.presetMode === m ? 'border-cyan-400 bg-cyan-500/10' : 'border-slate-700 bg-slate-950/40 hover:border-slate-500'}`}
                    >
                      <span className="block text-sm font-bold text-white">{m === 'narrator' ? 'Narrator' : 'Scroll Only'}</span>
                      <span className="block text-[11px] text-slate-400">{m === 'narrator' ? 'A neural voice reads the text; the scroll follows it.' : 'Silent scroll (add music in Voice & Audio).'}</span>
                    </button>
                  ))}
                </div>

                <div className="grid gap-2 sm:grid-cols-3">
                  {(p.presetMode === 'narrator' ? PREMADE_NARRATOR_PRESETS : PREMADE_SCROLL_ONLY_PRESETS).map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => applyPreset(p.presetMode, pr.id, pr.scrollSpeedPxPerSec)}
                      className={`rounded-lg border px-3 py-2 text-left text-[11px] transition ${p.presetId === pr.id ? 'border-cyan-400 bg-cyan-500/10 text-white' : 'border-slate-700 text-slate-300 hover:border-slate-500'}`}
                    >
                      <span className="block font-bold">{pr.label.replace(/^(Default Premade — |Scroll Only — |Narrator )/, '')}</span>
                      <span className="text-slate-500">{pr.scrollSpeedPxPerSec} px/s</span>
                    </button>
                  ))}
                </div>

                {p.presetMode === 'narrator' && (
                  <div className="grid gap-3 rounded-xl border border-slate-800 bg-slate-950/40 p-3 sm:grid-cols-2">
                    <Field label="Voice (Kokoro neural, runs on this computer)">
                      <select className={inputCls} value={p.voiceId} onChange={(e) => update({ voiceId: e.target.value as typeof p.voiceId, settingsSaved: false })}>
                        {CURATED_FOUR_VOICES.map((v) => (
                          <option key={v.id} value={v.id}>{v.shortLabel}</option>
                        ))}
                      </select>
                    </Field>
                    <Slider label="Reading rate" value={p.voiceRate} min={0.7} max={MAX_NARRATION_RATE} step={0.01} unit="×" onChange={(v) => update({ voiceRate: v, settingsSaved: false })} />
                    <div className="flex items-center gap-2 sm:col-span-2">
                      <button type="button" className={btn.secondary} onClick={() => void previewVoice()}>▶ Preview voice</button>
                      <button type="button" className={btn.ghost} onClick={() => { stopKokoroPlayback(); setVoiceNote(''); }}>Stop</button>
                      {voiceNote && <span className="text-[11px] text-slate-400">{voiceNote}</span>}
                    </div>
                    <p className="text-[11px] text-slate-500 sm:col-span-2">
                      The video length follows the narration, so voice and text finish together. Scroll speed is capped at {MAX_NARRATED_SCROLL_SPEED_PX} px/s and the reading rate at {MAX_NARRATION_RATE}× for comfortable reading.
                    </p>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Frame">
                    <select className={inputCls} value={p.aspect} onChange={(e) => {
                      const aspect = e.target.value as typeof p.aspect;
                      update({ aspect, settingsSaved: false, durationSec: fitDurationSec(p.markdown, { ...p, aspect }, aspect) });
                    }}>
                      {ASPECTS.map((a) => <option key={a.id} value={a.id}>{a.label} ({a.width}×{a.height})</option>)}
                    </select>
                  </Field>
                  <Field label="Font">
                    <select className={inputCls} value={p.fontPreset} onChange={(e) => update({ fontPreset: e.target.value as typeof p.fontPreset, settingsSaved: false })}>
                      <option value="serif">Serif (book)</option>
                      <option value="sans">Sans (modern)</option>
                      <option value="mono">Mono (script)</option>
                    </select>
                  </Field>
                  <Field label="Alignment">
                    <select className={inputCls} value={p.textAlign} onChange={(e) => update({ textAlign: e.target.value as typeof p.textAlign, settingsSaved: false })}>
                      <option value="left">Left</option>
                      <option value="center">Centre</option>
                      <option value="right">Right</option>
                    </select>
                  </Field>
                  <Field label="Frame rate">
                    <select className={inputCls} value={p.fps} onChange={(e) => update({ fps: Number(e.target.value), settingsSaved: false })}>
                      {[24, 25, 30, 60].map((f) => <option key={f} value={f}>{f} FPS</option>)}
                    </select>
                  </Field>
                  <div className="space-y-2">
                    <Toggle label="Automatic text size" checked={p.baseFontSize === null} onChange={(v) => update({ baseFontSize: v ? null : 56, settingsSaved: false })} />
                    {p.baseFontSize !== null && (
                      <Slider label="Text size" value={p.baseFontSize} min={24} max={140} unit="px" onChange={(v) => update({ baseFontSize: v, settingsSaved: false })} />
                    )}
                  </div>
                  <Slider label="Side padding" value={p.padding} min={24} max={360} unit="px" onChange={(v) => update({ padding: v, settingsSaved: false })} />
                  <Field label="Background">
                    <input type="color" className="h-10 w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-950" value={p.bgColor} onChange={(e) => update({ bgColor: e.target.value, settingsSaved: false })} />
                  </Field>
                  <Field label="Text colour">
                    <input type="color" className="h-10 w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-950" value={p.textColor} onChange={(e) => update({ textColor: e.target.value, settingsSaved: false })} />
                  </Field>
                  <Slider
                    label="Scroll speed"
                    value={p.scrollSpeed}
                    min={20}
                    max={p.presetMode === 'narrator' ? MAX_NARRATED_SCROLL_SPEED_PX : 240}
                    unit=" px/s"
                    onChange={(v) => update({ scrollSpeed: v, presetId: null, settingsSaved: false, durationSec: fitDurationSec(p.markdown, { ...p, scrollSpeed: v }) })}
                  />
                  <div className="space-y-2">
                    <Slider label="Duration" value={p.durationSec} min={5} max={Math.max(600, p.durationSec)} unit="s" onChange={(v) => update({ durationSec: v, settingsSaved: false })} disabled={p.presetMode === 'narrator'} hint={p.presetMode === 'narrator' ? 'Set by the narration at export.' : formatDuration(p.durationSec)} />
                    {p.presetMode !== 'narrator' && (
                      <button type="button" className={btn.ghost} onClick={() => update({ durationSec: fitDurationSec(p.markdown, p), settingsSaved: false })}>
                        Fit Duration to Text
                      </button>
                    )}
                  </div>
                  <Toggle label="Soft fade at top and bottom" checked={p.fadeEnabled} onChange={(v) => update({ fadeEnabled: v, settingsSaved: false })} />
                  <Toggle label="Reading guide band" checked={p.guideEnabled} onChange={(v) => update({ guideEnabled: v, settingsSaved: false })} />
                </div>

                <div className="flex flex-wrap justify-end gap-2">
                  <button type="button" className={btn.secondary} onClick={() => update({ settingsSaved: true })}>
                    {p.settingsSaved ? 'Settings Saved ✓' : 'Save Settings'}
                  </button>
                  <button type="button" className={`${btn.primary} ${p.settingsSaved && step === 2 ? highlight : ''}`} disabled={!p.settingsSaved} onClick={() => goTo(3)}>
                    Move to Step 3 →
                  </button>
                </div>
              </div>

              <div className="min-w-0">
                {step >= 2 && (
                  <PreviewCanvas
                    markdown={p.markdown}
                    width={width}
                    height={height}
                    durationSec={p.durationSec}
                    scrollSpeedPxPerSec={p.scrollSpeed}
                    onFitDurationToText={() => update({ durationSec: fitDurationSec(p.markdown, p) })}
                    bgColor={p.bgColor}
                    padding={p.padding}
                    fontPreset={p.fontPreset}
                    baseFontSize={p.baseFontSize ?? undefined}
                    textAlign={p.textAlign}
                    textColor={p.textColor}
                    fadeEnabled={p.fadeEnabled}
                    fadeSize={p.fadeSize}
                    guideEnabled={p.guideEnabled}
                    guidePosition={p.guidePosition}
                  />
                )}
              </div>
            </div>
          </Panel>
        </div>

        {/* STEP 3 */}
        <div ref={(el) => { panels.current[3] = el; }} className={panelCls} aria-hidden={step !== 3}>
          <Panel kicker="Step 3" title="Export Video" actions={<button type="button" className={btn.ghost} onClick={() => goTo(2)} disabled={job.running}>← Go Back</button>}>
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Format">
                    <select className={inputCls} value={p.exportFormat} onChange={(e) => update({ exportFormat: e.target.value as typeof p.exportFormat })}>
                      <option value="mp4">MP4 (H.264 + AAC)</option>
                      <option value="webm">WebM (real-time recording)</option>
                    </select>
                  </Field>
                  <Field label="Quality">
                    <select className={inputCls} value={p.compression} onChange={(e) => update({ compression: e.target.value as typeof p.compression })}>
                      <option value="high">High</option>
                      <option value="balanced">Balanced</option>
                      <option value="compact">Compact</option>
                    </select>
                  </Field>
                  <Field label="File name">
                    <input className={inputCls} value={p.filename} placeholder={p.source} onChange={(e) => update({ filename: e.target.value })} />
                  </Field>
                </div>
                <DestinationPicker value={destination} onChange={setDestination} allowLocal={mode === 'local' && local.status.serverUp} />
                {tooBigForMemory && destination !== 'file' && (
                  <Status tone="warn">This is a long video (about {formatBytes(memBytes)}). Choose “Save directly to a file” so it streams to disk instead of filling memory.</Status>
                )}
                {p.exportFormat === 'webm' && <Status tone="info">WebM records in real time: a {formatDuration(p.durationSec)} video takes {formatDuration(p.durationSec)} to export. MP4 is much faster.</Status>}
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={btn.primary} onClick={() => void exportNow()} disabled={job.running || !p.markdown.trim()}>
                    {job.running ? 'Exporting…' : 'Export Scroll Video'}
                  </button>
                  {job.running && <button type="button" className={btn.secondary} onClick={job.cancel}>Cancel</button>}
                </div>
                {(job.running || job.progress > 0) && <ProgressBar value={job.progress} label={job.stage} />}
                {job.error && <Status tone="error">{job.error}</Status>}
                {!job.running && job.done[0] && (
                  <Status tone="ok">
                    {job.done[0].filename} · {formatDuration(job.done[0].durationSec)} · {job.done[0].result.hasAudio ? 'with audio' : 'silent'}
                    {job.done[0].path ? ` · saved to ${job.done[0].path}` : job.done[0].savedTo === 'download' ? ' · downloaded' : ''}
                  </Status>
                )}
              </div>

              <div className="space-y-3">
                <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3 font-mono text-[11px] leading-6 text-slate-300">
                  <div>{width}×{height} · {p.fps} FPS · {p.baseFontSize ? `${p.baseFontSize}px` : 'auto text'} · {p.exportFormat.toUpperCase()}</div>
                  <div>{p.presetMode === 'narrator' ? `Narrator: ${CURATED_FOUR_VOICES.find((v) => v.id === p.voiceId)?.shortLabel} at ${p.voiceRate.toFixed(2)}×` : `Scroll only · ${formatDuration(p.durationSec)}`}</div>
                  <div>Intro card: {p.intro.enabled ? `“${p.intro.title}”` : 'off'} · Outro card: {p.outro.enabled ? `“${p.outro.title}”` : 'off'} · Hook: {p.hook.enabled ? 'on' : 'off'}</div>
                  <div>Music: {studio.music ? studio.music.name : 'none'}</div>
                </div>
                {lastExport?.url && (
                  <video src={lastExport.url} controls className="max-h-[360px] w-full rounded-xl border border-slate-800 bg-black" />
                )}
                {lastExport && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={btn.secondary} onClick={() => onOpenTab('social-prep')}>Social Media Prep →</button>
                    <button type="button" className={btn.secondary} onClick={() => onOpenTab('intro-outro')}>Intro / Outro Clips →</button>
                  </div>
                )}
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
