'use client';

import type { ClipboardEvent } from 'react';
import { cleanMarkdownInput } from '@/lib/cleanMarkdownInput';

type EditorProps = {
  value: string;
  onChange: (nextValue: string) => void;
  isEditorDisabled?: boolean;
  isLocked?: boolean;
  sampleText: string;
  onPaste?: () => void;
};

export function Editor({
  value,
  onChange,
  isEditorDisabled,
  isLocked = false,
  onPaste,
  sampleText,
}: EditorProps) {
  const locked = Boolean(isEditorDisabled ?? isLocked);

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    if (locked) {
      e.preventDefault();
      return;
    }
    onPaste?.();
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
            disabled={locked}
            onClick={() => {
  if (locked) return;
  onChange("# Welcome to ScrollWrite\n\n## Smooth Scrolling & Narration\nTurn **Markdown** into clean scrolling video with optional voice narration.\n\n- Fine-tune **font size**, **padding**, and **scroll speed**.\n- Preview layouts before exporting.");
}}
            className="rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-800 transition hover:bg-slate-200 disabled:cursor-not-allowed dark:border-white/15 dark:bg-white/5 dark:text-zinc-200 dark:hover:bg-white/10"
          >
            Load Sample
          </button>
          <button
            type="button"
            disabled={locked}
            onClick={() => {
              if (locked) return;
              onChange('');
            }}
            className="rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-800 transition hover:bg-slate-200 disabled:cursor-not-allowed dark:border-white/15 dark:bg-white/5 dark:text-zinc-200 dark:hover:bg-white/10"
          >
            Clear
          </button>
        </div>
      </div>

      <div
        style={{ position: 'relative', overflow: 'hidden' }}
        className="min-h-[340px] rounded-xl border border-zinc-800/90 bg-zinc-950/90"
      >
        <textarea
          value={value}
          onChange={(e) => {
            if (locked) return;
            onChange(cleanMarkdownInput(e.target.value));
          }}
          onPaste={handlePaste}
          disabled={locked}
          placeholder="Paste or write your scroll text here..."
          rows={14}
          spellCheck
          className="block h-full min-h-[340px] w-full resize-y border-0 bg-transparent p-3.5 text-sm leading-relaxed text-zinc-100 placeholder-zinc-500 focus:outline-none"
        />

        {locked && (
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 30,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              backgroundColor: 'transparent',
              userSelect: 'none',
              pointerEvents: 'auto',
            }}
          >
            <div
              style={{
                display: 'flex',
                width: '160%',
                flexShrink: 0,
                transform: 'rotate(-29deg)',
                alignItems: 'center',
                justifyContent: 'center',
                borderTop: '1px solid rgba(255, 255, 255, 0.3)',
                borderBottom: '1px solid rgba(255, 255, 255, 0.3)',
                backgroundColor: 'rgba(34, 34, 38, 0.52)',
                backdropFilter: 'blur(7px)',
                WebkitBackdropFilter: 'blur(7px)',
                padding: '16px 0',
                boxShadow: '0 4px 24px rgba(0, 0, 0, 0.45)',
              }}
            >
              <span
                style={{
                  color: '#ffffff',
                  fontSize: '1.45rem',
                  fontWeight: 700,
                  letterSpacing: '0.24em',
                  textTransform: 'uppercase',
                }}
              >
                DISABLED
              </span>
            </div>
          </div>
        )}
      </div>

      {locked && (
        <div
          role="status"
          aria-live="polite"
          className="text-center"
        >
          <p className="text-xs font-semibold tracking-wider text-zinc-300 uppercase">
            DISABLED
          </p>
          <p className="mt-1 text-xs text-zinc-300">
            Custom preset active — click Deactivate on the active custom preset to re-enable the text editor.
          </p>
        </div>
      )}

      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
        <span>{wordCount.toLocaleString()} words</span>
        <span>{charCount.toLocaleString()} characters</span>
      </div>
    </section>
  );
}
