export type PresetMode = "narrator" | "scroll_only";

export interface PremadePreset {
  id: string;
  mode: PresetMode;
  kind: "premade";
  label: string;
  description: string;
  scrollSpeedPxPerSec: number;
  narratorEnabled: boolean;
}

export interface CustomPresetSlot {
  slotIndex: 0 | 1 | 2;
  id: string;
  mode: PresetMode;
  kind: "custom";
  label: string;
  scrollSpeedPxPerSec: number | null;
  narratorEnabled: boolean;
  savedAt: string | null;
}

export interface Step3PresetState {
  narratorCustom: [CustomPresetSlot, CustomPresetSlot, CustomPresetSlot];
  scrollOnlyCustom: [CustomPresetSlot, CustomPresetSlot, CustomPresetSlot];
  selectedPresetId: string | null;
  activePresetId: string | null;
}

export const STORAGE_KEY_STEP3_PRESETS = "scrollwrite_step3_presets_v1";
export const STORAGE_KEY_PREV_SLIDER_SETTINGS = "scrollwrite_prev_step_slider_settings_v1";

export const PREMADE_NARRATOR_PRESETS: [PremadePreset, PremadePreset, PremadePreset] = [
  {
    id: "premade-narrator-guided",
    mode: "narrator",
    kind: "premade",
    label: "Narrator Guided Pace",
    description: "Narrator-paced preset paired with measured vertical scroll speed.",
    scrollSpeedPxPerSec: 82,
    narratorEnabled: true,
  },
  {
    id: "premade-narrator-reflective",
    mode: "narrator",
    kind: "premade",
    label: "Narrator Reflective Read",
    description: "Unrushed narration cadence for analytical notes and essays.",
    scrollSpeedPxPerSec: 68,
    narratorEnabled: true,
  },
  {
    id: "premade-narrator-brisk",
    mode: "narrator",
    kind: "premade",
    label: "Narrator Brisk Brief",
    description: "Energetic narration tempo for concise updates and summaries.",
    scrollSpeedPxPerSec: 98,
    narratorEnabled: true,
  },
];

export const PREMADE_SCROLL_ONLY_PRESETS: [PremadePreset, PremadePreset, PremadePreset] = [
  {
    id: "premade-scroll-calm",
    mode: "scroll_only",
    kind: "premade",
    label: "Default Premade — Calm Scroll Only",
    description: "Premade default scroll-only preset (no narrator voice) for steady silent reading.",
    scrollSpeedPxPerSec: 72,
    narratorEnabled: false,
  },
  {
    id: "premade-scroll-teleprompter",
    mode: "scroll_only",
    kind: "premade",
    label: "Scroll Only — Teleprompter",
    description: "Scroll-only preset without narrator voice for crisp script delivery.",
    scrollSpeedPxPerSec: 96,
    narratorEnabled: false,
  },
  {
    id: "premade-scroll-steady",
    mode: "scroll_only",
    kind: "premade",
    label: "Scroll Only — Studio Flow",
    description: "Balanced silent scroll speed for long-form visual passages.",
    scrollSpeedPxPerSec: 84,
    narratorEnabled: false,
  },
];

export function createEmptyCustomSlots(
  mode: PresetMode
): [CustomPresetSlot, CustomPresetSlot, CustomPresetSlot] {
  const prefix = mode === "narrator" ? "custom-narrator" : "custom-scroll";
  const narratorEnabled = mode === "narrator";
  return [0, 1, 2].map((idx) => ({
    slotIndex: idx as 0 | 1 | 2,
    id: `${prefix}-slot-${idx + 1}`,
    mode,
    kind: "custom" as const,
    label: "",
    scrollSpeedPxPerSec: null,
    narratorEnabled,
    savedAt: null,
  })) as [CustomPresetSlot, CustomPresetSlot, CustomPresetSlot];
}

export function createInitialStep3State(): Step3PresetState {
  return {
    narratorCustom: createEmptyCustomSlots("narrator"),
    scrollOnlyCustom: createEmptyCustomSlots("scroll_only"),
    selectedPresetId: PREMADE_SCROLL_ONLY_PRESETS[0].id,
    activePresetId: null,
  };
}
