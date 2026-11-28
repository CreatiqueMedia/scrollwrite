'use client';

import { useEffect, useState } from 'react';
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
  activeCustomPresetId?: string | null;
  onApplyPreset: (preset: WorkflowPreset) => void;
  onActivateCustomPreset?: (preset: CustomPreset) => void;
  onClearActiveCustomPreset?: () => void;
  customPresets?: CustomPreset[];
  onSaveCustomPreset?: (name: string, ownerLabel: string) => void;
  onDeleteCustomPreset?: (id: string) => void;
};

export function WorkPresetsBar({
  activePresetId,
  activeCustomPresetId = null,
  onApplyPreset,
  onActivateCustomPreset,
  onClearActiveCustomPreset,
  customPresets = [],
  onSaveCustomPreset,
  onDeleteCustomPreset,
}: WorkPresetsBarProps) {
  const [presetName, setPresetName] = useState('');
  const [ownerLabel, setOwnerLabel] = useState('');
  const [selectedCustomPresetId, setSelectedCustomPresetId] = useState<string | null>(
    activeCustomPresetId ?? customPresets[0]?.id ?? null
  );

  useEffect(() => {
    if (activeCustomPresetId) {
      setSelectedCustomPresetId(activeCustomPresetId);
    } else if (selectedCustomPresetId && !customPresets.some((p) => p.id === selectedCustomPresetId)) {
      setSelectedCustomPresetId(customPresets[0]?.id ?? null);
    }
  }, [activeCustomPresetId, customPresets, selectedCustomPresetId]);

  const activeCustomPresets = activeCustomPresetId
    ? customPresets.filter((item) => item.id === activeCustomPresetId)
    : [];

  const selectedCustomPreset =
    customPresets.find((item) => item.id === selectedCustomPresetId) ?? null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveCustomPreset) return;
    const cleanName = presetName.trim() || `Custom Preset ${customPresets.length + 1}`;
    const cleanOwner = ownerLabel.trim() || 'General';
    onSaveCustomPreset(cleanName, cleanOwner);
    setPresetName('');
  };

  const handleActivateSelected = () => {
    if (!selectedCustomPreset) return;
    if (onActivateCustomPreset) {
      onActivateCustomPreset(selectedCustomPreset);
    } else {
      onApplyPreset(selectedCustomPreset);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {activeCustomPresets.length > 0 && (
        <div className="flex flex-col gap-2 rounded-xl border border-emerald-500/50 bg-emerald-500/10 p-2.5 dark:border-emerald-400/50 dark:bg-emerald-500/15">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
              Current Active Custom Presets
            </span>
            {onClearActiveCustomPreset && (
              <button
                type="button"
                onClick={onClearActiveCustomPreset}
                className="rounded-md border border-emerald-600/40 bg-white px-2 py-1 text-[11px] font-medium text-emerald-900 transition hover:bg-emerald-50 dark:border-emerald-300/30 dark:bg-emerald-950/70 dark:text-emerald-100 dark:hover:bg-emerald-900/70"
              >
                Clear Current Active Custom Preset
              </button>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            {activeCustomPresets.map((preset) => (
              <div
                key={preset.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-emerald-600 bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white shadow-xs dark:border-emerald-400 dark:bg-emerald-500 dark:text-slate-950"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate">{preset.label}</div>
                  <div className="truncate text-[10px] opacity-90">
                    {preset.ownerLabel} · {preset.badge} · {preset.scrollSpeedPxPerSec} px/s · Stays active for pasted text
                  </div>
                </div>
                <span className="shrink-0 rounded bg-black/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
                  Active
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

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
            const selected = activePresetId === preset.id && !activeCustomPresetId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyPreset(preset)}
                className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                  selected
                    ? 'border-slate-900 bg-slate-900 font-medium text-white dark:border-white dark:bg-white dark:text-black'
                    : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-white/85 dark:hover:bg-white/10'
                }`}
              >
                <span className="truncate pr-2">{preset.label}</span>
                <span
                  className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                    selected
                      ? 'bg-white/20 text-white dark:bg-black/15 dark:text-black'
                      : 'bg-slate-200/80 text-slate-600 dark:bg-white/10 dark:text-white/65'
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-800 dark:text-white/85">
              Custom Presets
            </span>
            {customPresets.length > 0 && (
              <button
                type="button"
                onClick={handleActivateSelected}
                disabled={!selectedCustomPreset}
                className="rounded-md border border-emerald-600 bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40 dark:border-emerald-400 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
              >
                Activate Selected Custom Preset
              </button>
            )}
          </div>
          <form onSubmit={handleSave} className="flex flex-col gap-1.5 sm:flex-row">
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Preset name"
              aria-label="Custom preset name"
              className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none dark:border-white/15 dark:bg-[#0b0b0f] dark:text-white dark:placeholder:text-white/40"
            />
            <div className="flex gap-1.5">
              <input
                type="text"
                value={ownerLabel}
                onChange={(e) => setOwnerLabel(e.target.value)}
                placeholder="Label / Owner"
                aria-label="Custom preset owner label"
                className="w-28 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none dark:border-white/15 dark:bg-[#0b0b0f] dark:text-white dark:placeholder:text-white/40"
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
                const isSelected = selectedCustomPresetId === preset.id;
                const isActiveCustom = activeCustomPresetId === preset.id;
                return (
                  <div
                    key={preset.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                      isActiveCustom
                        ? 'border-emerald-600 bg-emerald-600 font-medium text-white shadow-xs dark:border-emerald-400 dark:bg-emerald-500 dark:text-slate-950'
                        : isSelected
                        ? 'border-amber-500 bg-amber-500/15 font-medium text-slate-950 dark:border-amber-400 dark:bg-amber-400/15 dark:text-amber-100'
                        : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-white/15 dark:bg-white/5 dark:text-white/85 dark:hover:bg-white/10'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedCustomPresetId(preset.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate font-medium">
                        {preset.label}{' '}
                        {isActiveCustom
                          ? '· Active'
                          : isSelected
                          ? '· Selected (Click Activate)'
                          : ''}
                      </div>
                      <div className="truncate text-[10px] opacity-80">
                        {preset.ownerLabel} · {preset.badge} · {preset.scrollSpeedPxPerSec} px/s
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCustomPresetId(preset.id);
                        if (onActivateCustomPreset) {
                          onActivateCustomPreset(preset);
                        } else {
                          onApplyPreset(preset);
                        }
                      }}
                      className={`shrink-0 rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                        isActiveCustom
                          ? 'bg-black/20 text-white dark:bg-black/20 dark:text-slate-950'
                          : 'border border-emerald-600/50 bg-emerald-600/10 text-emerald-900 hover:bg-emerald-600 hover:text-white dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500 dark:hover:text-slate-950'
                      }`}
                    >
                      {isActiveCustom ? 'Active' : 'Activate'}
                    </button>
                    {onDeleteCustomPreset && (
                      <button
                        type="button"
                        onClick={() => onDeleteCustomPreset(preset.id)}
                        aria-label={`Delete ${preset.label}`}
                        className="shrink-0 rounded px-1.5 py-0.5 text-[11px] opacity-75 transition hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/15"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
