'use client';

import type { ClipboardEvent } from 'react';
import { cleanMarkdownInput } from '@/lib/cleanMarkdownInput';

type EditorProps = {
  value: string;
  onChange: (nextValue: string) => void;
  isLocked?: boolean;
  sampleText: string;
};

export function Editor({ value, onChange, isLocked = false, sampleText }: EditorProps) {
  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    if (isLocked) {
      e.preventDefault();
      return;
    }
    const pasted = e.clipboardData?.getData('text/plain');
    if (!pasted) return;
    const cleaned = cleanMarkdownInput(pasted);
    if (cleaned !== pasted) {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart ?? el.value.length;
      const end = el.selectionEnd ?? el.value.length;
      const nextValue = el.value.slice(0, start) + cleaned + el.value.slice(end);
      onChange(nextValue);
    }
  };

  const wordCount = value.trim()
    ? value.trim().split(/\s+/).filter(Boolean).length
    : 0;
  const charCount = value.length;

  return (
    <section className="flex h-full flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 text-slate-900 shadow-xs dark:border-white/10 dark:bg-[#121218] dark:text-white dark:shadow-none">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight">
            Markdown Text
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Supports #-#### headings, *italic*, and **bold** lines.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isLocked}
            onClick={() => onChange(sampleText)}
            className="rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-800 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/15 dark:bg-white/5 dark:text-zinc-200 dark:hover:bg-white/10"
          >
            Load Sample
          </button>
          <button
            type="button"
            disabled={isLocked}
            onClick={() => onChange('')}
            className="rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-800 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/15 dark:bg-white/5 dark:text-zinc-200 dark:hover:bg-white/10"
          >
            Clear
          </button>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-xl border border-zinc-800/90 bg-zinc-950/90">
        <textarea
          value={value}
          onChange={(e) => {
            if (isLocked) return;
            onChange(cleanMarkdownInput(e.target.value));
          }}
          onPaste={handlePaste}
          disabled={isLocked}
          placeholder="Paste or write your scroll text here..."
          rows={14}
          spellCheck
          className="block w-full resize-y border-0 bg-transparent p-3.5 text-sm leading-relaxed text-zinc-100 placeholder-zinc-500 focus:outline-none"
        />

        {isLocked && (
          <div
            role="status"
            aria-live="polite"
            className="absolute inset-0 z-20 flex items-center justify-center overflow-hidden bg-zinc-950/25 backdrop-blur-[2px] select-none"
          >
            <div className="flex w-[180%] -rotate-40 flex-col items-center justify-center border-y-2 border-red-200/75 bg-gradient-to-r from-red-700 via-red-600 to-red-700 py-3.5 text-center text-white shadow-[0_12px_32px_rgba(0,0,0,0.65)]">
              <div className="flex items-center gap-2 text-base sm:text-lg font-black tracking-[0.25em] uppercase">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4 shrink-0"
                >
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                <span>DISABLED</span>
              </div>
              <p className="mt-1 max-w-lg px-4 text-xs font-semibold text-red-50">
                Custom preset active — click Deactivate on the active custom preset to re-enable the text editor.
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
        <span>{wordCount.toLocaleString()} words</span>
        <span>{charCount.toLocaleString()} characters</span>
      </div>
    </section>
  );
}
