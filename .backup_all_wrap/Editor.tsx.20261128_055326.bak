'use client';

import type { ClipboardEvent } from 'react';
import { cleanMarkdownInput } from '@/lib/cleanMarkdownInput';

type EditorProps = {
  value: string;
  onChange: (nextValue: string) => void;
  sampleText: string;
};

export function Editor({ value, onChange, sampleText }: EditorProps) {
  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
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
          <p className="text-xs text-slate-500 dark:text-white/60">
            Supports <code className="text-slate-700 dark:text-white/80">#</code>-
            <code className="text-slate-700 dark:text-white/80">####</code> headings,{' '}
            <code className="text-slate-700 dark:text-white/80">*italic*</code>, and{' '}
            <code className="text-slate-700 dark:text-white/80">**bold**</code> lines.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onChange(sampleText)}
            className="rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800 transition hover:bg-slate-200 dark:border-white/15 dark:bg-white/5 dark:text-white/85 dark:hover:bg-white/10"
          >
            Load Sample
          </button>
          <button
            type="button"
            onClick={() => onChange('')}
            className="rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800 transition hover:bg-slate-200 dark:border-white/15 dark:bg-white/5 dark:text-white/85 dark:hover:bg-white/10"
          >
            Clear
          </button>
        </div>
      </div>

      <textarea
        onPaste={handlePaste}
        value={value}
        onChange={(e) => onChange(cleanMarkdownInput(e.target.value))}
        placeholder="Paste or write your scroll text here..."
        rows={14}
        spellCheck
        className="w-full flex-1 resize-y rounded-lg border border-slate-200 bg-slate-50 p-3.5 font-mono text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none dark:border-white/10 dark:bg-[#0b0b0f] dark:text-white/90 dark:placeholder:text-white/30 dark:focus:border-white/30"
      />

      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-white/50">
        <span>{wordCount.toLocaleString()} words</span>
        <span>{charCount.toLocaleString()} characters</span>
      </div>
    </section>
  );
}
