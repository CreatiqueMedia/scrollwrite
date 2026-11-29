import type { FontPresetKey, TextAlignKey } from '@/lib/layout';
import type { CustomPreset, WorkflowPreset } from '@/components/WorkPresetsBar';

export type ScrollEngineConfig = {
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

export function resolveScrollEngineConfig(params: {
  activeCustomPreset: CustomPreset | null;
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
  const { activeCustomPreset, live } = params;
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
