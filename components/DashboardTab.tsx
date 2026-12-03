"use client";

import React, { useState } from "react";

type DashboardTabProps = {
  markdownText: string;
  ffmpegInstalled: boolean;
  ffmpegVersion: string | null;
  onOpenScrollWrite: () => void;
  onOpenIntroOutro: () => void;
  onOpenFfmpegModal: (featureName: string) => void;
  onRefreshFfmpegStatus: () => void;
};

export default function DashboardTab({
  markdownText,
  ffmpegInstalled,
  ffmpegVersion,
  onOpenScrollWrite,
  onOpenIntroOutro,
  onOpenFfmpegModal,
  onRefreshFfmpegStatus,
}: DashboardTabProps) {
  const [topicHint, setTopicHint] = useState("");
  const [generatedMeta, setGeneratedMeta] = useState<{
    titles: string[];
    description: string;
    hashtags: string[];
  } | null>(null);

  const generateSocialMetadata = () => {
    const cleanSource = (topicHint.trim() || markdownText.trim() || "ScrollWrite Video")
      .replace(/[#*_`>]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const shortTopic = cleanSource.slice(0, 64) || "Scrolling Text Story";
    const words = shortTopic
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, "")
      .split(/\s+/)
      .filter((w) => w.length > 2)
      .slice(0, 5);

    const tags = Array.from(
      new Set(["#ScrollWrite", "#TextVideo", "#Storytelling", ...words.map((w) => `#${w}`)])
    ).slice(0, 8);

    setGeneratedMeta({
      titles: [
        `${shortTopic} — Full Scroll Edition`,
        `Watch This: ${shortTopic}`,
        `${shortTopic} (Read & Follow Along)`,
      ],
      description: `${shortTopic} — Created with ScrollWrite. Follow along with smooth scrolling typography and share your thoughts below.`,
      hashtags: tags,
    });
  };

  const handleIntroOutroClick = () => {
    if (!ffmpegInstalled) {
      onOpenFfmpegModal("Create and Add Intro/Outro Clips");
      return;
    }
    onOpenIntroOutro();
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#121218]">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-cyan-500">
            Dashboard
          </p>
          <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
            What would you like to create today?
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Start a scrolling text video, generate social copy, or assemble intro/outro clips.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <span
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              ffmpegInstalled
                ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
            }`}
          >
            {ffmpegInstalled ? `FFmpeg Ready${ffmpegVersion ? ` · ${ffmpegVersion.split(" ")[2] || ""}` : ""}` : "FFmpeg Optional / Not Installed"}
          </span>
          <button
            type="button"
            onClick={() => {
              onRefreshFfmpegStatus();
              if (!ffmpegInstalled) onOpenFfmpegModal("Local FFmpeg Setup");
            }}
            className="rounded-xl border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-200 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
          >
            {ffmpegInstalled ? "Recheck FFmpeg" : "Check / Install FFmpeg"}
          </button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#121218]">
          <div>
            <span className="inline-block rounded-md bg-cyan-500/15 px-2.5 py-0.5 text-xs font-semibold text-cyan-400">
              Core Workflow
            </span>
            <h3 className="mt-3 text-lg font-semibold text-slate-900 dark:text-white">
              Create ScrollWrite Video
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
              Write or paste your script, adjust scroll speed and styling, and export in-browser (up to 5 min) or via local FFmpeg.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenScrollWrite}
            className="mt-5 w-full rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
          >
            Open ScrollWrite Studio
          </button>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#121218]">
          <div>
            <span className="inline-block rounded-md bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-400">
              Social Metadata
            </span>
            <h3 className="mt-3 text-lg font-semibold text-slate-900 dark:text-white">
              Create Social Media Titles, Descriptions, Hashtags
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
              Generate ready-to-paste titles, descriptions, and hashtags from your current script or a custom topic.
            </p>
          </div>
          <button
            type="button"
            onClick={generateSocialMetadata}
            className="mt-5 w-full rounded-xl border border-indigo-400/40 bg-indigo-500/15 px-4 py-2.5 text-sm font-semibold text-indigo-200 hover:bg-indigo-500/25"
          >
            Generate Titles, Descriptions &amp; Hashtags
          </button>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#121218]">
          <div>
            <span className="inline-block rounded-md bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
              {ffmpegInstalled ? "FFmpeg Ready" : "Requires FFmpeg"}
            </span>
            <h3 className="mt-3 text-lg font-semibold text-slate-900 dark:text-white">
              Create and Add Intro/Outro Clips
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
              Stitch intro bumpers, scrolling text segments, and outro cards into a single video using local FFmpeg.
            </p>
          </div>
          <button
            type="button"
            onClick={handleIntroOutroClick}
            className="mt-5 w-full rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2.5 text-sm font-semibold text-amber-200 hover:bg-amber-500/25"
          >
            {ffmpegInstalled ? "Configure Intro / Outro Clips" : "Add Intro / Outro Clips (Prompt FFmpeg)"}
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#121218]">
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Social Copy Topic / Hook Override (Optional)
        </label>
        <div className="mt-2 flex flex-wrap gap-2.5">
          <input
            type="text"
            value={topicHint}
            onChange={(e) => setTopicHint(e.target.value)}
            placeholder="Leave blank to use your current script, or type a video title/topic..."
            className="min-w-[240px] flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
          />
          <button
            type="button"
            onClick={generateSocialMetadata}
            className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
          >
            Build Copy
          </button>
        </div>

        {generatedMeta && (
          <div className="mt-4 grid gap-4 border-t border-slate-200 pt-4 dark:border-white/10 md:grid-cols-3">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-400">Titles</h4>
              <ul className="mt-2 space-y-1.5 text-sm text-slate-700 dark:text-slate-200">
                {generatedMeta.titles.map((t) => (
                  <li key={t} className="rounded-lg bg-slate-100 p-2 dark:bg-white/5">
                    {t}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-400">Description</h4>
              <p className="mt-2 rounded-lg bg-slate-100 p-2.5 text-sm text-slate-700 dark:bg-white/5 dark:text-slate-200">
                {generatedMeta.description}
              </p>
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-400">Hashtags</h4>
              <p className="mt-2 rounded-lg bg-slate-100 p-2.5 text-sm font-medium text-cyan-700 dark:bg-white/5 dark:text-cyan-300">
                {generatedMeta.hashtags.join(" ")}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
