import type { FontPresetKey, TextAlignKey } from '@/lib/layout';
import type { CustomPreset, WorkflowPreset } from '@/components/WorkPresetsBar';

export type ScrollEngineConfig = {
activeNarratorCustomPresetId?: string | null;
  activeCustomPresetId: string | null;
  isEditorLocked: boolean;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  scrollSpeedPxPerSec: number;
  padding: number;
  fontPreset: FontPresetKey;
  textAlign: TextAlignKey;
  baseFontSize: number;
  bgColor: string;
  textColor: string;
  fadeEnabled: boolean;
  fadeSize: number;
};

// Legacy helper for the November preset bar; typed loosely because old saved presets vary in shape.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyPresetFields(base: any, preset: any) {
if (!preset) return base;
return {
...base,
width: typeof preset.width === "number" ? preset.width : base.width,
height: typeof preset.height === "number" ? preset.height : base.height,
fps: typeof preset.fps === "number" ? preset.fps : base.fps,
durationSec: typeof preset.durationSec === "number" && preset.durationSec > 0 ? preset.durationSec : base.durationSec,
scrollSpeedPxPerSec: typeof preset.scrollSpeedPxPerSec === "number" && preset.scrollSpeedPxPerSec > 0 ? preset.scrollSpeedPxPerSec : base.scrollSpeedPxPerSec,
padding: typeof preset.padding === "number" ? preset.padding : base.padding,
fontPreset: preset.fontPreset ?? base.fontPreset,
textAlign: preset.textAlign ?? base.textAlign,
baseFontSize: typeof preset.baseFontSize === "number" && preset.baseFontSize > 0 ? preset.baseFontSize : base.baseFontSize,
bgColor: typeof preset.bgColor === "string" && preset.bgColor ? preset.bgColor : base.bgColor,
textColor: typeof preset.textColor === "string" ? preset.textColor : base.textColor,
fadeEnabled: typeof preset.fadeEnabled === "boolean" ? preset.fadeEnabled : base.fadeEnabled,
fadeSize: typeof preset.fadeSize === "number" ? preset.fadeSize : base.fadeSize,
};
}

export function resolveScrollEngineConfig(params: {
activeCustomPreset: CustomPreset | null;
activeNarratorCustomPreset?: CustomPreset | null;
  live: {
    width: number;
    height: number;
    fps: number;
    durationSec: number;
    scrollSpeedPxPerSec: number;
    padding: number;
    fontPreset: FontPresetKey;
    textAlign: TextAlignKey;
    baseFontSize: number;
    bgColor: string;
    textColor: string;
    fadeEnabled: boolean;
    fadeSize: number;
  };
}): ScrollEngineConfig {
  const { activeCustomPreset, activeNarratorCustomPreset = null, live } = params;
if (activeNarratorCustomPreset) {
const baseAfterNonNarrator = (activeCustomPreset ? applyPresetFields(live, activeCustomPreset as unknown as Record<string, unknown>) : live);
const overridden = (activeNarratorCustomPreset ? applyPresetFields(baseAfterNonNarrator, activeNarratorCustomPreset as unknown as Record<string, unknown>) : baseAfterNonNarrator);
return {
  ...overridden,
  activeCustomPresetId: activeCustomPreset ? activeCustomPreset.id : null,
  activeNarratorCustomPresetId: activeNarratorCustomPreset.id,
  isEditorLocked: true,
};
}
  if (!activeCustomPreset) {
    return {
      activeCustomPresetId: null,
      isEditorLocked: false,
      ...live,
    };
  }

  return {
    activeCustomPresetId: activeCustomPreset.id,
    isEditorLocked: true,
    width: typeof activeCustomPreset.width === 'number' ? activeCustomPreset.width : live.width,
    height: typeof activeCustomPreset.height === 'number' ? activeCustomPreset.height : live.height,
    fps: typeof activeCustomPreset.fps === 'number' ? activeCustomPreset.fps : live.fps,
    durationSec:
      typeof activeCustomPreset.durationSec === 'number' && activeCustomPreset.durationSec > 0
        ? activeCustomPreset.durationSec
        : live.durationSec,
    scrollSpeedPxPerSec:
      typeof activeCustomPreset.scrollSpeedPxPerSec === 'number' && activeCustomPreset.scrollSpeedPxPerSec > 0
        ? activeCustomPreset.scrollSpeedPxPerSec
        : live.scrollSpeedPxPerSec,
    padding: typeof activeCustomPreset.padding === 'number' ? activeCustomPreset.padding : live.padding,
    fontPreset: (activeCustomPreset.fontPreset ?? live.fontPreset) as FontPresetKey,
    textAlign: (activeCustomPreset.textAlign ?? live.textAlign) as TextAlignKey,
    baseFontSize:
      typeof activeCustomPreset.baseFontSize === 'number' && activeCustomPreset.baseFontSize > 0
        ? activeCustomPreset.baseFontSize
        : live.baseFontSize,
    bgColor: typeof activeCustomPreset.bgColor === 'string' && activeCustomPreset.bgColor ? activeCustomPreset.bgColor : live.bgColor,
    textColor: typeof activeCustomPreset.textColor === 'string' ? activeCustomPreset.textColor : live.textColor,
    fadeEnabled:
      typeof activeCustomPreset.fadeEnabled === 'boolean' ? activeCustomPreset.fadeEnabled : live.fadeEnabled,
    fadeSize: typeof activeCustomPreset.fadeSize === 'number' ? activeCustomPreset.fadeSize : live.fadeSize,
  };
}

export function findCustomPresetById(
  customPresets: CustomPreset[],
  id: string | null | undefined
): CustomPreset | null {
  if (!id) return null;
  return customPresets.find((item) => item.id === id) ?? null;
}

export function isCustomPresetItem(
  preset: WorkflowPreset | CustomPreset,
  customPresets: CustomPreset[]
): preset is CustomPreset {
  return customPresets.some((item) => item.id === preset.id);
}
