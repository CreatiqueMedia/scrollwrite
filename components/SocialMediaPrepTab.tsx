'use client';

import { useMemo, useState } from 'react';

export type LimitUnit = 'chars' | 'bytes' | 'graphemes' | 'weighted';

export interface PlatformSpec {
  id: string;
  name: string;
  titleLimit?: number;
  captionLimit: number;
  unit: LimitUnit;
  maxRecommendedHashtags: number;
  hardHashtagCap?: number;
  maxLinks?: number;
  rejectAngleBrackets?: boolean;
  hashtagPolicy: string;
  contentPolicy: string;
  defaultHashtags: string;
}

export const PLATFORM_SPECS: PlatformSpec[] = [
  {
    id: 'youtube',
    name: 'YouTube (Video & Shorts)',
    titleLimit: 100,
    captionLimit: 5000,
    unit: 'bytes',
    maxRecommendedHashtags: 3,
    hardHashtagCap: 60,
    rejectAngleBrackets: true,
    hashtagPolicy:
      'Up to 3 hashtags display near the title; over 60 hashtags causes YouTube to ignore all hashtags. Avoid tag-stuffing in descriptions.',
    contentPolicy:
      'No < or > brackets in titles/descriptions via API; avoid deceptive clickbait, spammy metadata, or unverified claims stated as settled fact.',
    defaultHashtags: '#Research #History #Chronology',
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    titleLimit: 90,
    captionLimit: 2200,
    unit: 'chars',
    maxRecommendedHashtags: 3,
    hardHashtagCap: 5,
    hashtagPolicy:
      'Hashtags count inside the caption limit; keep to 2–3 (up to 5) relevant, accurate hashtags and separate tags with spaces.',
    contentPolicy:
      'Front-load the hook in the first ~100–150 characters; avoid misleading claims, manipulative engagement bait, or unattributed quotes.',
    defaultHashtags: '#IndependentResearch #HistoryTok #DeepDive',
  },
  {
    id: 'instagram',
    name: 'Instagram (Reels & Posts)',
    titleLimit: 125,
    captionLimit: 2200,
    unit: 'chars',
    maxRecommendedHashtags: 5,
    hardHashtagCap: 5,
    hashtagPolicy:
      'Instagram Help Center limits posts to up to 5 hashtags (no spaces or special symbols like $/% inside tags; API docs note up to 30).',
    contentPolicy:
      'Hook viewers in the first ~125 characters before "more"; avoid repetitive/irrelevant tags and clearly credit sources.',
    defaultHashtags: '#ResearchNotes #ArchivalHistory #ScrollVideo',
  },
  {
    id: 'x',
    name: 'X (Twitter)',
    captionLimit: 280,
    unit: 'weighted',
    maxRecommendedHashtags: 2,
    hashtagPolicy:
      'Hashtags count toward the 280-unit post budget (25,000 for X Premium). Keep hashtags minimal and topic-specific.',
    contentPolicy:
      'URLs count as 23 units; CJK and most emoji count as 2. Avoid repetitive link/tag spam and break longer research into a thread.',
    defaultHashtags: '#Research #History',
  },
  {
    id: 'rumble',
    name: 'Rumble',
    titleLimit: 100,
    captionLimit: 5000,
    unit: 'chars',
    maxRecommendedHashtags: 5,
    hashtagPolicy:
      'Keep titles concise (up to 100 chars) and put source links, timestamps, and notes cleanly in the description.',
    contentPolicy:
      'Follow Rumble upload and community guidelines; avoid misleading titles and distinguish primary sources from commentary.',
    defaultHashtags: '#Research #IndependentMedia #Archive',
  },
  {
    id: 'linkedin',
    name: 'LinkedIn',
    titleLimit: 210,
    captionLimit: 3000,
    unit: 'chars',
    maxRecommendedHashtags: 3,
    hashtagPolicy:
      'Hashtags and full URLs count toward the 3,000-character limit. Keep to ~3 focused tags and place the core hook in the first ~140–210 chars.',
    contentPolicy:
      'Provide clear context and citations; avoid engagement bait or overusing stylized Unicode fonts that inflate character counts.',
    defaultHashtags: '#Research #Methodology #Analysis',
  },
  {
    id: 'threads',
    name: 'Threads',
    captionLimit: 500,
    unit: 'bytes',
    maxRecommendedHashtags: 1,
    hardHashtagCap: 1,
    maxLinks: 5,
    hashtagPolicy:
      'Threads allows 1 topic tag per post (1–50 chars; no periods or &). Emoji count by UTF-8 bytes.',
    contentPolicy:
      'Maximum 5 unique links per post; avoid link-flooding or repetitive posts, and use a thread or text attachment for longer notes.',
    defaultHashtags: '#Research',
  },
  {
    id: 'bluesky',
    name: 'Bluesky',
    captionLimit: 300,
    unit: 'graphemes',
    maxRecommendedHashtags: 3,
    hashtagPolicy:
      'Measured in graphemes up to 300 (3,000-byte ceiling). Hashtags and links count inside the post limit.',
    contentPolicy:
      'Include alt text for media when applicable, shorten long URLs when scheduling via API, and split multi-part findings into a thread.',
    defaultHashtags: '#Research #History',
  },
];

function measureByUnit(text: string, unit: LimitUnit): number {
  if (!text) return 0;
  if (unit === 'bytes') {
    return new TextEncoder().encode(text).length;
  }
  if (unit === 'graphemes') {
    try {
      const Seg = (
        Intl as unknown as {
          Segmenter?: new (
            locale?: string,
            opts?: { granularity: 'grapheme' }
          ) => { segment: (s: string) => Iterable<unknown> };
        }
      ).Segmenter;
      if (Seg) {
        return Array.from(new Seg('en', { granularity: 'grapheme' }).segment(text)).length;
      }
    } catch {}
    return Array.from(text).length;
  }
  if (unit === 'weighted') {
    let total = 0;
    const withoutUrls = text.replace(/https?:\/\/\S+/g, () => {
      total += 23;
      return '';
    });
    for (const ch of withoutUrls) {
      const code = ch.codePointAt(0) ?? 0;
      total += code > 0x10ff || code >= 0x2e80 ? 2 : 1;
    }
    return total;
  }
  return text.length;
}

function deriveTitleFromMarkdown(markdown: string): string {
  const lines = markdown
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return 'Research Scroll Video';
  return lines[0].replace(/^#{1,6}\s+/, '').replace(/[*_`<>]+/g, '').slice(0, 95);
}

function deriveSummaryFromMarkdown(markdown: string): string {
  const clean = markdown
    .replace(/\r\n/g, '\n')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.slice(0, 420);
}

export function SocialMediaPrepTab({
  markdown,
  lastExportedFilename,
}: {
  markdown: string;
  lastExportedFilename?: string | null;
}) {
  const [selectedPlatformId, setSelectedPlatformId] = useState<string>('youtube');
  const spec = useMemo(
    () => PLATFORM_SPECS.find((p) => p.id === selectedPlatformId) ?? PLATFORM_SPECS[0],
    [selectedPlatformId]
  );

  const [title, setTitle] = useState<string>(() => deriveTitleFromMarkdown(markdown));
  const [description, setDescription] = useState<string>(() => {
    const summary = deriveSummaryFromMarkdown(markdown);
    return summary ? `${summary}\n\n${spec.defaultHashtags}` : spec.defaultHashtags;
  });
  const [hashtags, setHashtags] = useState<string>(spec.defaultHashtags);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);

  const handleSelectPlatform = (nextId: string) => {
    setSelectedPlatformId(nextId);
    const nextSpec = PLATFORM_SPECS.find((p) => p.id === nextId) ?? PLATFORM_SPECS[0];
    setHashtags(nextSpec.defaultHashtags);
    setCopiedMsg(null);
  };

  const syncFromCurrentVideo = () => {
    const nextTitle = deriveTitleFromMarkdown(markdown);
    const summary = deriveSummaryFromMarkdown(markdown);
    setTitle(nextTitle);
    setDescription(summary ? `${summary}\n\n${hashtags}` : hashtags);
    setCopiedMsg('Synced draft from current Scroll Video text');
  };

  const combinedCaption = useMemo(() => {
    const tags = hashtags.trim();
    if (!tags) return description.trim();
    if (description.includes(tags)) return description.trim();
    return `${description.trim()}\n\n${tags}`.trim();
  }, [description, hashtags]);

  const titleCount = measureByUnit(
    title,
    spec.unit === 'bytes' || spec.unit === 'weighted' ? 'chars' : spec.unit
  );
  const captionCount = measureByUnit(combinedCaption, spec.unit);
  const isOverCaption = captionCount > spec.captionLimit;
  const isOverTitle = typeof spec.titleLimit === 'number' && titleCount > spec.titleLimit;

  const hashtagMatches = combinedCaption.match(/#[A-Za-z0-9_]+/g) ?? [];
  const linkMatches = combinedCaption.match(/https?:\/\/\S+/g) ?? [];
  const hasAngleBrackets = spec.rejectAngleBrackets && /[<>]/.test(`${title} ${combinedCaption}`);

  const warnings: string[] = [];
  if (isOverTitle && typeof spec.titleLimit === 'number') {
    warnings.push(`Title exceeds ${spec.titleLimit} characters (${titleCount} used).`);
  }
  if (isOverCaption) {
    warnings.push(`Caption exceeds ${spec.captionLimit} ${spec.unit} (${captionCount} used).`);
  }
  if (typeof spec.hardHashtagCap === 'number' && hashtagMatches.length > spec.hardHashtagCap) {
    warnings.push(`Found ${hashtagMatches.length} hashtags; ${spec.name} cap/limit is ${spec.hardHashtagCap}.`);
  } else if (hashtagMatches.length > spec.maxRecommendedHashtags) {
    warnings.push(`Found ${hashtagMatches.length} hashtags; recommended target for ${spec.name} is up to ${spec.maxRecommendedHashtags}.`);
  }
  if (typeof spec.maxLinks === 'number' && linkMatches.length > spec.maxLinks) {
    warnings.push(`Found ${linkMatches.length} links; maximum is ${spec.maxLinks}.`);
  }
  if (hasAngleBrackets) {
    warnings.push('Contains < or > characters, which YouTube rejects in titles and descriptions.');
  }

  const copyText = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedMsg(`Copied ${label} to clipboard`);
    } catch {
      setCopiedMsg(`Unable to copy ${label}`);
    }
  };

  return (
    <section className="mx-auto max-w-6xl space-y-5 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-white/5">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Social Media Preparation
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-white/70">
            Prepare titles, descriptions, and hashtags for your video using platform limits and policies.
            {lastExportedFilename ? ` Latest export: ${lastExportedFilename}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={syncFromCurrentVideo}
          className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
        >
          Generate From Scroll Text
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {PLATFORM_SPECS.map((p) => {
          const active = p.id === spec.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => handleSelectPlatform(p.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-white/80 dark:hover:bg-white/10'
              }`}
            >
              {p.name}
            </button>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-white/5 lg:col-span-2">
          {typeof spec.titleLimit === 'number' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="prep-title" className="font-medium text-slate-800 dark:text-white">
                  Title / Hook
                </label>
                <span
                  className={
                    isOverTitle
                      ? 'font-semibold text-rose-600 dark:text-rose-400'
                      : 'text-slate-500 dark:text-white/60'
                  }
                >
                  {titleCount} / {spec.titleLimit} chars
                </span>
              </div>
              <input
                id="prep-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/30 dark:text-white"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="prep-description" className="font-medium text-slate-800 dark:text-white">
                Description / Caption
              </label>
              <span
                className={
                  isOverCaption
                    ? 'font-semibold text-rose-600 dark:text-rose-400'
                    : 'text-slate-500 dark:text-white/60'
                }
              >
                {captionCount} / {spec.captionLimit} {spec.unit} (with hashtags)
              </span>
            </div>
            <textarea
              id="prep-description"
              rows={7}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/30 dark:text-white"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="prep-hashtags" className="font-medium text-slate-800 dark:text-white">
                Hashtags
              </label>
              <span className="text-slate-500 dark:text-white/60">
                {hashtagMatches.length} tags • {linkMatches.length} links
              </span>
            </div>
            <input
              id="prep-hashtags"
              type="text"
              value={hashtags}
              onChange={(e) => setHashtags(e.target.value)}
              placeholder="#Research #History #Chronology"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/30 dark:text-white"
            />
          </div>

          {warnings.length > 0 && (
            <div className="space-y-1 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
              <div className="font-semibold">Policy &amp; Limit Checks</div>
              <ul className="list-disc space-y-0.5 pl-4">
                {warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {typeof spec.titleLimit === 'number' && (
              <button
                type="button"
                onClick={() => copyText('Title', title)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-white/15 dark:text-white dark:hover:bg-white/10"
              >
                Copy Title
              </button>
            )}
            <button
              type="button"
              onClick={() => copyText('Description + Hashtags', combinedCaption)}
              className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950"
            >
              Copy Full Caption &amp; Hashtags
            </button>
            {copiedMsg && (
              <span className="text-xs text-emerald-700 dark:text-emerald-300">{copiedMsg}</span>
            )}
          </div>
        </div>

        <aside className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-white/5">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {spec.name} — Rules &amp; Policies
            </h3>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-white/60">
              Metered in: <strong>{spec.unit}</strong> • Max caption/desc: <strong>{spec.captionLimit}</strong>
              {typeof spec.titleLimit === 'number' ? ` • Max title/hook: ${spec.titleLimit}` : ''}
            </p>
          </div>

          <div className="space-y-1 rounded-lg bg-slate-50 p-3 text-xs dark:bg-black/25">
            <div className="font-semibold text-slate-900 dark:text-white">Hashtag Policy</div>
            <p className="leading-relaxed text-slate-700 dark:text-white/80">{spec.hashtagPolicy}</p>
          </div>

          <div className="space-y-1 rounded-lg bg-slate-50 p-3 text-xs dark:bg-black/25">
            <div className="font-semibold text-slate-900 dark:text-white">Platform &amp; Content Policy</div>
            <p className="leading-relaxed text-slate-700 dark:text-white/80">{spec.contentPolicy}</p>
          </div>
        </aside>
      </div>
    </section>
  );
}
