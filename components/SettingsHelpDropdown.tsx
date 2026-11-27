'use client';

interface SettingItem {
  name: string;
  desc: string;
}

interface SettingGroup {
  title: string;
  items: SettingItem[];
}

const SETTING_GROUPS: SettingGroup[] = [
  {
    title: 'Layout, Typography & Formatting',
    items: [
      {
        name: 'Alignment (Left, Center, Right, Justified)',
        desc: 'Sets text alignment across the canvas. Switching alignment in the viewer overrides default layout alignment immediately.',
      },
      {
        name: 'Font Style & Base Font Size',
        desc: 'Chooses the font family preset and scales body text and proportional heading sizes together across the scroll layout.',
      },
      {
        name: 'Auto-Capitalize',
        desc: 'Normalizes capitalization automatically when enabled during layout formatting.',
      },
    ],
  },
  {
    title: 'Colors, Padding, Edge Fade & Guides',
    items: [
      {
        name: 'Background & Text Color',
        desc: 'Sets the canvas background color and text color override so contrast stays sharp across light or dark themes.',
      },
      {
        name: 'Side Padding',
        desc: 'Controls left and right horizontal margins inside the video frame so lines wrap cleanly within safe margins.',
      },
      {
        name: 'Edge Fade (Enable & Size)',
        desc: 'Toggles top/bottom gradient fade bands and adjusts their pixel height for smooth entry and exit of scrolling lines.',
      },
      {
        name: 'Reading Guide & Mirror Toggles',
        desc: 'Shows a horizontal or vertical reference guide at the chosen position, or mirrors the canvas horizontally/vertically.',
      },
    ],
  },
  {
    title: 'Pacing, Duration & Video Export',
    items: [
      {
        name: 'Scroll Mode & Auto-Pace Speed (px/s)',
        desc: 'Switches between automatic playback and manual scrubbing/scrolling, and sets vertical scroll speed in pixels per second.',
      },
      {
        name: 'Duration (sec) & Fit Duration to Text',
        desc: 'Sets total video length in seconds, or calculates duration from total text height and pacing speed.',
      },
      {
        name: 'Frame Rate (FPS) & Keyframe Interval',
        desc: 'Controls output smoothness (such as 24, 30, or 60 FPS) and encoder keyframe spacing.',
      },
      {
        name: 'Export Format & Compression Preset',
        desc: 'Selects the container/codec format and bitrate/compression quality preset before rendering the video file.',
      },
    ],
  },
];

export function SettingsHelpDropdown() {
  return (
    <details
      data-details-guide="true"
      className="group w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs shadow-xs dark:border-white/10 dark:bg-[#121218] dark:shadow-none"
    >
      <summary className="flex w-full cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-slate-900 select-none dark:text-white">
        <span>Full Settings Assistance &amp; Reference</span>
        <span className="text-[11px] text-slate-500 transition-transform group-open:rotate-180 dark:text-white/60">
          ▼
        </span>
      </summary>

      <div className="mt-3 space-y-4 border-t border-slate-200 pt-3 dark:border-white/10">
        {SETTING_GROUPS.map((group) => (
          <div key={group.title} className="space-y-1.5">
            <h4 className="guide-section-heading">{group.title}</h4>
            <ul className="space-y-1.5 pl-1">
              {group.items.map((item) => (
                <li key={item.name} className="guide-entry">
                  <strong className="guide-term">{item.name}:</strong>{' '}
                  <span className="guide-def">{item.desc}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </details>
  );
}
