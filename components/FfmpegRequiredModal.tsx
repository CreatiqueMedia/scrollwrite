"use client";

import React, { useState } from "react";

type FfmpegRequiredModalProps = {
  open: boolean;
  featureName: string;
  onClose: () => void;
  onInstalled: () => void;
  onContinueWithoutFfmpeg?: () => void;
};

export default function FfmpegRequiredModal({
  open,
  featureName,
  onClose,
  onInstalled,
  onContinueWithoutFfmpeg,
}: FfmpegRequiredModalProps) {
  const [installing, setInstalling] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState("Local ffmpeg is required for this workflow.");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const startInstall = async () => {
    setInstalling(true);
    setErrorMsg(null);
    setProgress(8);
    setStage("Connecting to local ffmpeg installer...");

    try {
      const res = await fetch("/api/ffmpeg/install", { method: "POST" });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Unable to start ffmpeg installation.");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() || "";

        for (const block of lines) {
          const line = block.split("\n").find((l) => l.startsWith("data: "));
          if (!line) continue;
          const payload = JSON.parse(line.slice(6));
          if (typeof payload.percent === "number") {
            setProgress(Math.max(0, Math.min(100, payload.percent)));
          }
          if (typeof payload.stage === "string") {
            setStage(payload.stage);
          }
          if (payload.ok === false && payload.error) {
            throw new Error(payload.error);
          }
        }
      }

      setProgress(100);
      setStage("FFmpeg installed and ready.");
      setInstalling(false);
      onInstalled();
    } catch (err) {
      setInstalling(false);
      setErrorMsg(err instanceof Error ? err.message : "FFmpeg install failed.");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="FFmpeg Required"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-6 text-slate-100 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
              Local System Dependency
            </p>
            <h2 className="mt-1 text-xl font-bold text-white">FFmpeg Needed for {featureName}</h2>
          </div>
          <button
            type="button"
            disabled={installing}
            onClick={onClose}
            className="rounded-lg border border-white/10 px-2.5 py-1 text-xs text-slate-300 hover:bg-white/10 disabled:opacity-40"
          >
            Close
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-slate-300">
          {stage} You can install <strong>ffmpeg</strong> locally now, or choose how you want to proceed.
        </p>

        {(installing || progress > 0) && (
          <div className="mt-4">
            <div className="mb-1.5 flex justify-between text-xs text-slate-300">
              <span>{stage}</span>
              <span>{progress}%</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-cyan-400 transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-950/50 p-3 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={installing}
            onClick={onClose}
            className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-40"
          >
            Cancel
          </button>

          {onContinueWithoutFfmpeg && (
            <button
              type="button"
              disabled={installing}
              onClick={onContinueWithoutFfmpeg}
              className="rounded-xl border border-cyan-500/40 bg-cyan-950/50 px-4 py-2 text-sm font-medium text-cyan-200 hover:bg-cyan-900/60 disabled:opacity-40"
            >
              Use Browser / 5-Min Mode
            </button>
          )}

          <button
            type="button"
            disabled={installing}
            onClick={startInstall}
            className="rounded-xl bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-40"
          >
            {installing ? "Installing FFmpeg..." : "Install FFmpeg Now"}
          </button>
        </div>
      </div>
    </div>
  );
}
