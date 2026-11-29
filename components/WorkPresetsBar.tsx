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

export const MAX_CUSTOM_PRESETS = 3;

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
  onDeactivateCustomPreset?: (preset: CustomPreset) => void;
  onClearActiveCustomPreset?: () => void;
  customPresets?: CustomPreset[];
  onSaveCustomPreset?: (name: string, ownerLabel: string) => void;
  onDeleteCustomPreset?: (id: string) => void;
  narratorCustomPresets?: CustomPreset[];
  activeNarratorCustomPresetId?: string | null;
  onSaveNarratorCustomPreset?: (name: string, ownerLabel: string) => void;
  onActivateNarratorCustomPreset?: (preset: CustomPreset) => void;
  onDeactivateNarratorCustomPreset?: (preset: CustomPreset) => void;
  onDeleteNarratorCustomPreset?: (id: string) => void;
  onClearActiveNarratorCustomPreset?: () => void;
};

export function WorkPresetsBar({
  activePresetId,
  activeCustomPresetId = null,
  onApplyPreset,
  onActivateCustomPreset,
  onDeactivateCustomPreset,
  onClearActiveCustomPreset,
  customPresets = [],
  onSaveCustomPreset,
  onDeleteCustomPreset,
  narratorCustomPresets = [],
  activeNarratorCustomPresetId = null,
  onSaveNarratorCustomPreset,
  onActivateNarratorCustomPreset,
  onDeactivateNarratorCustomPreset,
  onDeleteNarratorCustomPreset,
  onClearActiveNarratorCustomPreset,
}: WorkPresetsBarProps) {
  const [presetName, setPresetName] = useState('');
  const [ownerLabel, setOwnerLabel] = useState('');
  const [selectedCustomPresetId, setSelectedCustomPresetId] = useState<string | null>(
    activeCustomPresetId ?? null
  );

  useEffect(() => {
    setSelectedCustomPresetId(activeCustomPresetId ?? null);
  }, [activeCustomPresetId]);

  const activeCustomPresets = activeCustomPresetId
    ? customPresets.filter((item) => item.id === activeCustomPresetId)
    : [];

  const selectedCustomPreset =
    customPresets.find((item) => item.id === selectedCustomPresetId) ?? null;

  const atPresetLimit = customPresets.length >= MAX_CUSTOM_PRESETS;

  const [narratorPresetName, setNarratorPresetName] = useState('');
  const [narratorOwnerLabel, setNarratorOwnerLabel] = useState('');
  const [selectedNarratorPresetId, setSelectedNarratorPresetId] = useState<string | null>(
    activeNarratorCustomPresetId ?? null
  );
  const [pendingOverrideNonNarrator, setPendingOverrideNonNarrator] = useState<CustomPreset | null>(null);

  useEffect(() => {
    if (activeNarratorCustomPresetId) {
      setSelectedNarratorPresetId(activeNarratorCustomPresetId);
    } else if (
      selectedNarratorPresetId &&
      !narratorCustomPresets.some((item) => item.id === selectedNarratorPresetId)
    ) {
      setSelectedNarratorPresetId(null);
    }
  }, [activeNarratorCustomPresetId, narratorCustomPresets, selectedNarratorPresetId]);

  const activeNarratorCustomPreset =
    activeNarratorCustomPresetId
      ? narratorCustomPresets.find((item) => item.id === activeNarratorCustomPresetId) ?? null
      : null;

  const selectedNarratorPreset =
    narratorCustomPresets.find((item) => item.id === selectedNarratorPresetId) ?? null;

  const atNarratorPresetLimit = narratorCustomPresets.length >= MAX_CUSTOM_PRESETS;

  const handleSaveNarrator = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveNarratorCustomPreset || atNarratorPresetLimit) return;
    const cleanName = narratorPresetName.trim() || `Narrator Preset ${narratorCustomPresets.length + 1}`;
    const cleanOwner = narratorOwnerLabel.trim() || 'General';
    onSaveNarratorCustomPreset(cleanName, cleanOwner);
    setNarratorPresetName('');
  };

  const triggerActivateNarrator = (preset: CustomPreset) => {
    setSelectedNarratorPresetId(preset.id);
    if (onActivateNarratorCustomPreset) {
      onActivateNarratorCustomPreset(preset);
    } else {
      onApplyPreset(preset);
    }
  };

  const triggerDeactivateNarrator = (preset: CustomPreset) => {
    if (onDeactivateNarratorCustomPreset) {
      onDeactivateNarratorCustomPreset(preset);
    } else if (onClearActiveNarratorCustomPreset) {
      onClearActiveNarratorCustomPreset();
    }
  };

  const requestActivateNonNarrator = (preset: CustomPreset) => {
    if (activeNarratorCustomPreset) {
      setSelectedCustomPresetId(preset.id);
      setPendingOverrideNonNarrator(preset);
      return;
    }
    triggerActivate(preset);
  };

  const handleConfirmClearNarratorAndActivate = () => {
    const target = pendingOverrideNonNarrator;
    setPendingOverrideNonNarrator(null);
    if (onClearActiveNarratorCustomPreset) {
      onClearActiveNarratorCustomPreset();
    } else if (activeNarratorCustomPreset && onDeactivateNarratorCustomPreset) {
      onDeactivateNarratorCustomPreset(activeNarratorCustomPreset);
    }
    if (target) {
      triggerActivate(target);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveCustomPreset || atPresetLimit) return;
    const cleanName = presetName.trim() || `Custom Preset ${customPresets.length + 1}`;
    const cleanOwner = ownerLabel.trim() || 'General';
    onSaveCustomPreset(cleanName, cleanOwner);
    setPresetName('');
  };

  const triggerActivate = (preset: CustomPreset) => {
    setSelectedCustomPresetId(preset.id);
    if (onActivateCustomPreset) {
      onActivateCustomPreset(preset);
    } else {
      onApplyPreset(preset);
    }
  };

  const triggerDeactivate = (preset: CustomPreset) => {
  setSelectedCustomPresetId(null);
  if (typeof onDeactivateCustomPreset === "function") {
    onDeactivateCustomPreset(preset);
  } else if (typeof onClearActiveCustomPreset === "function") {
    onClearActiveCustomPreset();
  }
};

  const deactivateGlowStyle: React.CSSProperties = {
    backgroundColor: '#34d399',
    color: '#042f2e',
    borderColor: '#a7f3d0',
    boxShadow: '0 0 18px rgba(52, 211, 153, 0.95), 0 0 32px rgba(16, 185, 129, 0.55)',
  };

  const activateLitStyle: React.CSSProperties = {
    backgroundColor: '#fbbf24',
    color: '#1f1300',
    borderColor: '#fde68a',
    boxShadow: '0 0 16px rgba(251, 191, 36, 0.9), 0 0 28px rgba(245, 158, 11, 0.45)',
  };

  const activateCharcoalStyle: React.CSSProperties = {
    backgroundColor: '#3f3f46',
    color: '#e4e4e7',
    borderColor: '#52525b',
    boxShadow: 'none',
  };

  return (
    <div className="flex flex-col gap-3">
      {activeCustomPresets.length > 0 && (
        <div
          style={{
            borderColor: '#34d399',
            boxShadow: '0 0 20px rgba(16, 185, 129, 0.25)',
          }}
          className="flex flex-col gap-2 rounded-xl border bg-emerald-500/15 p-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-emerald-200">
              Active Custom Presets (1 Active Max)
            </span>
          </div>
          <div className="flex flex-col gap-1.5">
            {activeCustomPresets.map((preset) => (
              <div
                key={preset.id}
                style={{
                  backgroundColor: 'rgba(5, 150, 105, 0.35)',
                  borderColor: '#34d399',
                  boxShadow: '0 0 16px rgba(16, 185, 129, 0.45)',
                }}
                className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium text-emerald-50"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{preset.label}</div>
                  <div className="truncate text-[10px] text-emerald-200/90">
                    {preset.ownerLabel} · {preset.badge} · {preset.scrollSpeedPxPerSec} px/s
                  </div>
                </div>
                <button
                  type="button"
                  style={deactivateGlowStyle}
                  onClick={() => triggerDeactivate(preset)}
                  className="shrink-0 rounded-md border px-3 py-1 text-[11px] font-bold transition hover:brightness-110"
                >
                  Deactivate
                </button>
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
        <div className="flex flex-col gap-3 rounded-2xl border-2 border-cyan-500/35 bg-gradient-to-b from-cyan-950/25 via-slate-900/75 to-slate-950/80 p-3.5 shadow-[0_0_24px_rgba(6,182,212,0.08)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-800 dark:text-white/85">
              Non Narrator Custom Presets (Scroll Text Only, No Narration) ({customPresets.length}/{MAX_CUSTOM_PRESETS} saved · 1 active)
            </span>
            {customPresets.length > 0 && (
              selectedCustomPreset && activeCustomPresetId === selectedCustomPreset.id ? (
                <button
                  type="button"
                  style={deactivateGlowStyle}
                  onClick={() => triggerDeactivate(selectedCustomPreset)}
                  className="rounded-md border px-2.5 py-1 text-[11px] font-bold transition hover:brightness-110"
                >
                  Deactivate
                </button>
              ) : selectedCustomPreset ? (
                <button
                  type="button"
                  style={activateLitStyle}
                  onClick={() => triggerActivate(selectedCustomPreset)}
                  className="rounded-md border px-2.5 py-1 text-[11px] font-bold transition hover:brightness-110"
                >
                  Activate
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  style={activateCharcoalStyle}
                  className="cursor-not-allowed rounded-md border px-2.5 py-1 text-[11px] font-semibold opacity-80"
                >
                  Activate
                </button>
              )
            )}
          </div>

          {atPresetLimit && (
            <div
              role="status"
              className="rounded-lg border border-amber-400/60 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.25)]"
            >
              Max Custom Presets Limit Reached (3 Custom Presets Max)
            </div>
          )}

          <form onSubmit={handleSave} className="flex flex-col gap-1.5 sm:flex-row">
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder={atPresetLimit ? 'Max 3 custom presets saved' : 'Preset name'}
              disabled={atPresetLimit}
              aria-label="Custom preset name"
              className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none disabled:opacity-50 dark:border-white/15 dark:bg-[#0b0b0f] dark:text-white dark:placeholder:text-white/40"
            />
            <div className="flex gap-1.5">
              <input
                type="text"
                value={ownerLabel}
                onChange={(e) => setOwnerLabel(e.target.value)}
                placeholder="Label / Owner"
                disabled={atPresetLimit}
                aria-label="Custom preset owner label"
                className="w-28 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none disabled:opacity-50 dark:border-white/15 dark:bg-[#0b0b0f] dark:text-white dark:placeholder:text-white/40"
              />
              <button
                type="submit"
                disabled={atPresetLimit}
                className="shrink-0 rounded-lg border border-slate-900 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45 dark:border-white dark:bg-white dark:text-black"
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
                const rowStyle: React.CSSProperties = isActiveCustom
                  ? {
                      backgroundColor: 'rgba(16, 185, 129, 0.2)',
                      borderColor: '#34d399',
                      color: '#ecfdf5',
                      boxShadow: '0 0 16px rgba(16, 185, 129, 0.35)',
                    }
                  : isSelected
                  ? {
                      backgroundColor: 'rgba(245, 158, 11, 0.22)',
                      borderColor: '#fbbf24',
                      color: '#fef3c7',
                      boxShadow: '0 0 14px rgba(251, 191, 36, 0.35)',
                    }
                  : {
                      backgroundColor: 'rgba(24, 24, 27, 0.85)',
                      borderColor: 'rgba(255, 255, 255, 0.14)',
                      color: '#e4e4e7',
                      boxShadow: 'none',
                    };

                return (
                  <div
                    key={preset.id}
                    style={rowStyle}
                    className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedCustomPresetId(preset.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate font-semibold">
                        {preset.label}{' '}
                        {isActiveCustom
                          ? '· Active'
                          : isSelected
                          ? '· Selected (Click Activate)'
                          : ''}
                      </div>
                      <div className="truncate text-[10px] opacity-85">
                        {preset.ownerLabel} · {preset.badge} · {preset.scrollSpeedPxPerSec} px/s
                      </div>
                    </button>
                    {isActiveCustom ? (
                      <button
                        type="button"
                        style={deactivateGlowStyle}
                        onClick={() => triggerDeactivate(preset)}
                        className="shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-bold transition hover:brightness-110"
                      >
                        Deactivate
                      </button>
                    ) : isSelected ? (
                      <button
                        type="button"
                        style={activateLitStyle}
                        onClick={() => triggerActivate(preset)}
                        className="shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-bold transition hover:brightness-110"
                      >
                        Activate
                      </button>
                    ) : (
                      <button
                        type="button"
                        style={activateCharcoalStyle}
                        onClick={() => triggerActivate(preset as CustomPreset)}
                        className="shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition hover:brightness-110"
                      >
                        Activate
                      </button>
                    )}
                    {onDeleteCustomPreset && (
                      <button
                        type="button"
                        onClick={() => onDeleteCustomPreset(preset.id)}
                        aria-label={`Delete ${preset.label}`}
                        className="shrink-0 rounded px-1.5 py-0.5 text-[11px] opacity-75 transition hover:bg-black/15 hover:opacity-100"
                      >
                        ✕
                      </button>
                    )}
          </div>
        </div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      )}
    
  <div className="mt-4 rounded-2xl border border-cyan-400/30 bg-gradient-to-br from-slate-900/90 via-slate-900/75 to-cyan-950/35 p-4 shadow-md backdrop-blur-md space-y-2">
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
        Non-Narrator Custom Presets
      </span>
      <span className="rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-medium text-cyan-200">
        Scroll Only · No Narrator
      </span>
    </div>
    <p className="text-[11px] leading-relaxed text-slate-300">
      Scroll-only custom presets for text without narrator voice. Automatically overridden whenever a Narrator Custom Preset is active.
    </p>
  </div>
    </div>
  );
}
