'use client';

export type ResearcherTabId = 'scroll' | 'sources' | 'excerpts' | 'log';

export interface ResearcherTabItem {
  id: ResearcherTabId;
  label: string;
  badge?: string;
}

export const RESEARCHER_TABS: ResearcherTabItem[] = [
  { id: 'scroll', label: '1. Scroll Video' },
  { id: 'sources', label: '2. Social Media Prep' },
  { id: 'excerpts', label: '3. Excerpt Builder' },
  { id: 'log', label: '4. Research Log' },
];

export function ResearchTabs({
  activeTab,
  onSelectTab,
  sourceCount = 0,
  excerptCount = 0,
  exportCount = 0,
}: {
  activeTab: ResearcherTabId;
  onSelectTab: (tab: ResearcherTabId) => void;
  sourceCount?: number;
  excerptCount?: number;
  exportCount?: number;
}) {
  const counts: Record<ResearcherTabId, number | undefined> = {
    scroll: undefined,
    sources: sourceCount > 0 ? sourceCount : undefined,
    excerpts: excerptCount > 0 ? excerptCount : undefined,
    log: exportCount > 0 ? exportCount : undefined,
  };

  return (
    <nav
      aria-label="Independent researcher workspace tabs"
      className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/90 px-4 py-2.5 dark:border-white/10 dark:bg-[#0d0d14]"
    >
      {RESEARCHER_TABS.map((tab) => {
        const isActive = activeTab === tab.id;
        const count = counts[tab.id];
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSelectTab(tab.id)}
            aria-current={isActive ? 'page' : undefined}
            className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              isActive
                ? 'bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-950'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-white/80 dark:hover:bg-white/10'
            }`}
          >
            <span>{tab.label}</span>
            {typeof count === 'number' && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                  isActive
                    ? 'bg-white/20 text-white dark:bg-slate-900/15 dark:text-slate-900'
                    : 'bg-slate-200/80 text-slate-700 dark:bg-white/10 dark:text-white/75'
                }`}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
