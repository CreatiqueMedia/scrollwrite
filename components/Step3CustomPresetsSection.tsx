"use client";

import React, { useEffect, useState } from "react";
import {
  CustomPresetSlot,
  PREMADE_NARRATOR_PRESETS,
  PREMADE_SCROLL_ONLY_PRESETS,
  PresetMode,
  Step3PresetState,
  createInitialStep3State,
  STORAGE_KEY_PREV_SLIDER_SETTINGS,
  STORAGE_KEY_STEP3_PRESETS,
} from "@/lib/scrollPresets";

interface Step3CustomPresetsSectionProps {
  currentScrollSpeed?: number;
  currentMode?: PresetMode;
  onApplyPreset?: (preset: {
    id: string;
    label: string;
    mode: PresetMode;
    scrollSpeedPxPerSec: number;
    narratorEnabled: boolean;
  }) => void;
}

export default function Step3CustomPresetsSection({
  currentScrollSpeed = 72,
  currentMode = "scroll_only",
  onApplyPreset,
}: Step3CustomPresetsSectionProps) {
  const [presetState, setPresetState] = useState<Step3PresetState>(() => {
    if (typeof window === "undefined") return createInitialStep3State();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY_STEP3_PRESETS);
      if (!raw) return createInitialStep3State();
      const parsed = JSON.parse(raw) as Step3PresetState;
      return {
        ...createInitialStep3State(),
        ...parsed,
        narratorCustom:
          Array.isArray(parsed.narratorCustom) && parsed.narratorCustom.length === 3
            ? (parsed.narratorCustom as Step3PresetState["narratorCustom"])
            : createInitialStep3State().narratorCustom,
        scrollOnlyCustom:
          Array.isArray(parsed.scrollOnlyCustom) && parsed.scrollOnlyCustom.length === 3
            ? (parsed.scrollOnlyCustom as Step3PresetState["scrollOnlyCustom"])
            : createInitialStep3State().scrollOnlyCustom,
      };
    } catch {
      return createInitialStep3State();
    }
  });

  const [draftLabels, setDraftLabels] = useState<Record<PresetMode, string>>({
    narrator: "",
    scroll_only: "",
  });
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_STEP3_PRESETS, JSON.stringify(presetState));
    } catch {
      // Ignore storage write issues
    }
  }, [presetState]);

  const getSavedSpeed = (mode: PresetMode): number => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY_PREV_SLIDER_SETTINGS);
      if (raw) {
        const parsed = JSON.parse(raw) as { scrollSpeedPxPerSec?: number; speed?: number };
        if (typeof parsed.scrollSpeedPxPerSec === "number") return parsed.scrollSpeedPxPerSec;
        if (typeof parsed.speed === "number") return parsed.speed;
      }
    } catch {
      // Fallback to prop
    }
    return mode === currentMode ? currentScrollSpeed : mode === "narrator" ? 82 : 72;
  };

  const handleSaveToSlot = (mode: PresetMode, slotIndex: 0 | 1 | 2) => {
    const speed = getSavedSpeed(mode);
    const typed = draftLabels[mode].trim();
    const fallbackName =
      mode === "narrator" ? `Narrator Custom ${slotIndex + 1}` : `Scroll Only Custom ${slotIndex + 1}`;
    const finalLabel = typed || fallbackName;

    setPresetState((prev) => {
      const key = mode === "narrator" ? "narratorCustom" : "scrollOnlyCustom";
      const nextList = [...prev[key]] as Step3PresetState["narratorCustom"];
      nextList[slotIndex] = {
        ...nextList[slotIndex],
        label: finalLabel,
        scrollSpeedPxPerSec: speed,
        narratorEnabled: mode === "narrator",
        savedAt: new Date().toISOString(),
      };
      return {
        ...prev,
        [key]: nextList,
        selectedPresetId: nextList[slotIndex].id,
      };
    });

    setDraftLabels((prev) => ({ ...prev, [mode]: "" }));
    setStatusNote(`Saved "${finalLabel}" (${speed} px/s). Click Activate to apply it.`);
  };

  const handleClearSlot = (mode: PresetMode, slotIndex: 0 | 1 | 2) => {
    setPresetState((prev) => {
      const key = mode === "narrator" ? "narratorCustom" : "scrollOnlyCustom";
      const nextList = [...prev[key]] as Step3PresetState["narratorCustom"];
      const targetId = nextList[slotIndex].id;
      nextList[slotIndex] = {
        ...nextList[slotIndex],
        label: "",
        scrollSpeedPxPerSec: null,
        savedAt: null,
      };
      return {
        ...prev,
        [key]: nextList,
        selectedPresetId: prev.selectedPresetId === targetId ? null : prev.selectedPresetId,
        activePresetId: prev.activePresetId === targetId ? null : prev.activePresetId,
      };
    });
    setStatusNote(`Cleared custom slot ${slotIndex + 1}.`);
  };

  const handleActivate = (preset: {
    id: string;
    label: string;
    mode: PresetMode;
    scrollSpeedPxPerSec: number;
    narratorEnabled: boolean;
  }) => {
    setPresetState((prev) => ({
      ...prev,
      selectedPresetId: preset.id,
      activePresetId: preset.id,
    }));
    onApplyPreset?.(preset);
    setStatusNote(`Activated "${preset.label}" (${preset.scrollSpeedPxPerSec} px/s).`);
  };

  const renderModeSection = (
    mode: PresetMode,
    title: string,
    badgeText: string,
    premades: typeof PREMADE_NARRATOR_PRESETS,
    customSlots: [CustomPresetSlot, CustomPresetSlot, CustomPresetSlot]
  ) => {
    return (
      <div className="rounded-xl border border-slate-700/80 bg-slate-950/60 p-3.5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="text-sm font-semibold text-white">{title}</span>
          <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300">
            {badgeText}
          </span>
        </div>

        <div className="mb-3">
          <label className="mb-1 block text-[11px] font-medium text-slate-400">
            Custom Preset Name (optional)
          </label>
          <input
            type="text"
            value={draftLabels[mode]}
            onChange={(e) =>
              setDraftLabels((prev) => ({ ...prev, [mode]: e.target.value }))
            }
            placeholder={`Name for ${title} custom preset...`}
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {/* Left Column: 3 Premade Presets */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              3 Premade Presets
            </div>
            {premades.map((preset) => {
              const isActive = presetState.activePresetId === preset.id;
              return (
                <div
                  key={preset.id}
                  className={`rounded-lg border p-2.5 transition ${
                    isActive
                      ? "border-emerald-400 bg-emerald-950/30"
                      : "border-slate-800 bg-slate-900/90"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-white">{preset.label}</div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {preset.description}
                      </div>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-slate-200">
                      {preset.scrollSpeedPxPerSec} px/s
                    </span>
                  </div>
                  <div className="mt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleActivate(preset)}
                      className={`rounded px-2.5 py-1 text-[11px] font-semibold transition ${
                        isActive
                          ? "bg-emerald-500 text-slate-950"
                          : "bg-slate-800 text-slate-200 hover:bg-slate-700"
                      }`}
                    >
                      {isActive ? "Active" : "Activate"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Column: 3 Custom Preset Blanks */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              3 Custom Preset Blanks
            </div>
            {customSlots.map((slot) => {
              const hasSaved = slot.scrollSpeedPxPerSec !== null;
              const isActive = presetState.activePresetId === slot.id;

              if (!hasSaved) {
                return (
                  <div
                    key={slot.id}
                    className="flex min-h-[82px] flex-col justify-between rounded-lg border border-dashed border-slate-700 bg-slate-900/40 p-2.5"
                  >
                    <div className="text-xs font-medium text-slate-400">
                      Blank Custom Slot {slot.slotIndex + 1}
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500">Empty</span>
                      <button
                        type="button"
                        onClick={() => handleSaveToSlot(mode, slot.slotIndex)}
                        className="rounded bg-indigo-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-400"
                      >
                        Save Here
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={slot.id}
                  className={`flex min-h-[82px] flex-col justify-between rounded-lg border p-2.5 ${
                    isActive
                      ? "border-indigo-400 bg-indigo-950/35"
                      : "border-slate-700 bg-slate-900/90"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-white">{slot.label}</div>
                      <div className="text-[11px] text-slate-300">
                        {slot.scrollSpeedPxPerSec} px/s
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleClearSlot(mode, slot.slotIndex)}
                      className="rounded px-1.5 py-0.5 text-[11px] text-slate-400 hover:bg-slate-800 hover:text-white"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="mt-2 flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        handleActivate({
                          id: slot.id,
                          label: slot.label,
                          mode: slot.mode,
                          scrollSpeedPxPerSec: slot.scrollSpeedPxPerSec!,
                          narratorEnabled: slot.narratorEnabled,
                        })
                      }
                      className={`rounded px-2.5 py-1 text-[11px] font-semibold transition ${
                        isActive
                          ? "bg-indigo-400 text-slate-950"
                          : "bg-emerald-600 text-white hover:bg-emerald-500"
                      }`}
                    >
                      {isActive ? "Active" : "Activate"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="mt-4 space-y-4">
      {renderModeSection(
        "narrator",
        "Narrator",
        "3 Premade + 3 Custom",
        PREMADE_NARRATOR_PRESETS,
        presetState.narratorCustom
      )}
      {renderModeSection(
        "scroll_only",
        "Scroll Only",
        "3 Premade + 3 Custom",
        PREMADE_SCROLL_ONLY_PRESETS,
        presetState.scrollOnlyCustom
      )}
      {statusNote && (
        <p className="text-xs text-emerald-300" role="status">
          {statusNote}
        </p>
      )}
    </div>
  );
}
