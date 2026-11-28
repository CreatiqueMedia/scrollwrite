'use client';

import { useState } from 'react';
import type { FontPresetKey, TextAlignKey } from '@/lib/layout';

export type WorkflowPreset = {
  id: string;
  label: string;
  badge: string;
  width: number;
  height: number;
  fps: number;
  durationSec?: number;
  padding: number;
  scrollSpeedPxPerSec: number;
  fontPreset: FontPresetKey;
  textAlign: TextAlignKey;
  baseFontSize: number;
  bgColor?: string;
  textColor?: string;
  fadeEnabled: boolean;
  fadeSize: number;
};

export type CustomPreset = WorkflowPreset & {
  ownerLabel: string;
};

export const WORKFLOW_PRESETS: WorkflowPreset[] = [
  {
    id: 'short-reel',
    label: 'YouTube Short / IG Reel',
    badge: '9:16',
    width: 1080,
    height: 1920,
    fps: 60,
    padding: 104,
    scrollSpeedPxPerSec: 85,
    fontPreset: 'sans',
    textAlign: 'left',
    baseFontSize: 68,
    fadeEnabled: true,
    fadeSize: 80,
  },
  {
    id: 'widescreen-essay',
    label: 'Widescreen Research',
    badge: '16:9',
    width: 1920,
    height: 1080,
    fps: 30,
    padding: 128,
    scrollSpeedPxPerSec: 75,
    fontPreset: 'serif',
    textAlign: 'left',
    baseFontSize: 64,
    fadeEnabled: true,
    fadeSize: 72,
  },
  {
    id: 'square-feed',
    label: 'Square Feed',
    badge: '1:1',
    width: 1080,
    height: 1080,
    fps: 30,
    padding: 96,
    scrollSpeedPxPerSec: 80,
    fontPreset: 'sans',
    textAlign: 'left',
    baseFontSize: 64,
    fadeEnabled: true,
    fadeSize: 72,
  },
  {
    id: 'teleprompter',
    label: 'Research Teleprompter',
    badge: '9:16',
    width: 1080,
    height: 1920,
    fps: 30,
    padding: 112,
    scrollSpeedPxPerSec: 60,
    fontPreset: 'mono',
    textAlign: 'left',
    baseFontSize: 72,
    fadeEnabled: true,
    fadeSize: 64,
  },
  {
    id: 'deep-read',
    label: 'Long-Form Essay Scroll',
    badge: '1:1',
    width: 1080,
    height: 1080,
    fps: 30,
    padding: 112,
    scrollSpeedPxPerSec: 65,
    fontPreset: 'serif',
    textAlign: 'justified',
    baseFontSize: 60,
    fadeEnabled: true,
    fadeSize: 88,
  },
];

type WorkPresetsBarProps = {
  activePresetId: string | null;
  onApplyPreset: (preset: WorkflowPreset) => void;
  customPresets?: CustomPreset[];
  onSaveCustomPreset?: (name: string, ownerLabel: string) => void;
  onDeleteCustomPreset?: (id: string) => void;
};

export function WorkPresetsBar({
  activePresetId,
  onApplyPreset,
  customPresets = [],
  onSaveCustomPreset,
  onDeleteCustomPreset,
}: WorkPresetsBarProps) {
  const [presetName, setPresetName] = useState('');
  const [ownerLabel, setOwnerLabel] = useState('');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveCustomPreset) return;
    const cleanName = presetName.trim() || `Custom Preset ${customPresets.length + 1}`;
    const cleanOwner = ownerLabel.trim() || 'General';
    onSaveCustomPreset(cleanName, cleanOwner);
    setPresetName('');
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-700 dark:text-white/80">
            Quick Format Presets
          </span>
          <span className="text-[11px] text-slate-500 dark:text-white/50">
            Auto-sizes &amp; paces · Customize below
          </span>
        </div>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {WORKFLOW_PRESETS.map((preset) => {
            const selected = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyPreset(preset)}
                className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                  selected
                    ? 'border-slate-900 bg-slate-900 font-medium text-white dark:border-white dark:bg-white dark:text-black'
                    : 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200 dark:border-white/15 dark:bg-white/5 dark:text-white/85 dark:hover:bg-white/10'
                }`}
              >
                <span className="truncate pr-2">{preset.label}</span>
                <span
                  className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] ${
                    selected
                      ? 'bg-white/20 text-white dark:bg-black/15 dark:text-black'
                      : 'bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-white/70'
                  }`}
                >
                  {preset.badge}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {onSaveCustomPreset && (
        <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 dark:border-white/10 dark:bg-white/[0.03]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-800 dark:text-white/85">
              Custom Presets
            </span>
            <span className="text-[11px] text-slate-500 dark:text-white/50">
              Saved locally with label
            </span>
          </div>

          <form onSubmit={handleSave} className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Preset name (e.g. Slow Reader)"
              aria-label="Custom preset name"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none dark:border-white/15 dark:bg-black/40 dark:text-white dark:placeholder:text-white/35"
            />
            <div className="flex gap-1.5">
              <input
                type="text"
                value={ownerLabel}
                onChange={(e) => setOwnerLabel(e.target.value)}
                placeholder="Label / whose (e.g. Ron)"
                aria-label="Custom preset owner or label"
                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none dark:border-white/15 dark:bg-black/40 dark:text-white dark:placeholder:text-white/35"
              />
              <button
                type="submit"
                className="shrink-0 rounded-lg border border-slate-900 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white transition hover:opacity-90 dark:border-white dark:bg-white dark:text-black"
              >
                Save
              </button>
            </div>
          </form>

          {customPresets.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              {customPresets.map((preset) => {
                const selected = activePresetId === preset.id;
                return (
                  <div
                    key={preset.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                      selected
                        ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-black'
                        : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-white/15 dark:bg-white/5 dark:text-white/85 dark:hover:bg-white/10'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onApplyPreset(preset)}
                      className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
                    >
                      <span className="truncate font-medium">{preset.label}</span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                            selected
                              ? 'bg-white/20 text-white dark:bg-black/15 dark:text-black'
                              : 'bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-white/75'
                          }`}
                        >
                          {preset.ownerLabel}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                            selected
                              ? 'bg-white/20 text-white dark:bg-black/15 dark:text-black'
                              : 'bg-slate-100 text-slate-600 dark:bg-white/5 dark:text-white/60'
                          }`}
                        >
                          {preset.badge}
                        </span>
                      </span>
                    </button>
                    {onDeleteCustomPreset && (
                      <button
                        type="button"
                        onClick={() => onDeleteCustomPreset(preset.id)}
                        aria-label={`Delete ${preset.label}`}
                        className={`rounded px-1.5 py-0.5 text-[11px] transition ${
                          selected
                            ? 'text-white/80 hover:bg-white/20 hover:text-white dark:text-black/75 dark:hover:bg-black/15 dark:hover:text-black'
                            : 'text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:text-white/45 dark:hover:bg-white/10 dark:hover:text-white'
                        }`}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-[11px] text-slate-500 dark:text-white/45">
              Adjust sliders or layout options, add a name and label above, and click Save.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
