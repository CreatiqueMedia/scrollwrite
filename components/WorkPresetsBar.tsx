'use client';

import type { FontPresetKey, TextAlignKey } from '@/lib/layout';

export type WorkflowPreset = {
  id: string;
  label: string;
  badge: string;
  width: number;
  height: number;
  fps: number;
  padding: number;
  scrollSpeedPxPerSec: number;
  fontPreset: FontPresetKey;
  textAlign: TextAlignKey;
  baseFontSize: number;
  fadeEnabled: boolean;
  fadeSize: number;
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
};

export function WorkPresetsBar({ activePresetId, onApplyPreset }: WorkPresetsBarProps) {
  return (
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
              data-preset-btn="true"
              data-preset-active={selected ? 'true' : 'false'}
              onClick={() => onApplyPreset(preset)}
              className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs shadow-xs transition ${
                selected
                  ? 'border-slate-900 bg-slate-900 font-semibold text-white dark:border-amber-400/70 dark:bg-[#2c2c38] dark:text-white'
                  : 'border-slate-300 bg-white font-medium text-slate-800 hover:border-slate-400 hover:bg-slate-50 dark:border-zinc-700 dark:bg-[#1c1c24] dark:text-zinc-100 dark:hover:border-zinc-500 dark:hover:bg-[#252530]'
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
  );
}
