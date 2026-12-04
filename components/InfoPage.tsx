import Link from 'next/link';
import type { ReactNode } from 'react';
import { SiteLinks } from '@/components/SiteLinks';
import { APP_VERSION, COMPANY, COMPANY_SITE } from '@/lib/contact';

/** The frame of the About and Contact pages. */
export function InfoPage({ kicker, title, children }: { kicker: string; title: string; children: ReactNode }) {
  return (
    <main className="min-h-screen w-full bg-[#07090d] px-4 py-6 text-slate-100 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-5">
        <header className="sw-metal-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 sm:px-6">
          <Link href="/" className="sw-metal-pill inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-cyan-300">
            <span className="h-2 w-2 rounded-full bg-cyan-400" />
            ScrollWrite Studio
          </Link>
          <SiteLinks />
        </header>

        <article className="sw-metal-panel space-y-5 rounded-2xl p-6 sm:p-8">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-cyan-300">{kicker}</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">{title}</h1>
          </div>
          {children}
          <p>
            <Link href="/" className="inline-flex rounded-lg bg-cyan-400 px-4 py-2 text-sm font-bold text-slate-950 transition hover:bg-cyan-300">
              Open the studio
            </Link>
          </p>
        </article>

        <footer className="pb-4 text-center text-[11px] text-slate-500">
          ScrollWrite Studio {APP_VERSION} · © {new Date().getFullYear()}{' '}
          <a href={COMPANY_SITE} target="_blank" rel="noopener noreferrer" className="underline hover:text-slate-300">
            {COMPANY}
          </a>
        </footer>
      </div>
    </main>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-base font-bold text-white">{title}</h2>
      <div className="space-y-2 text-sm leading-relaxed text-slate-300">{children}</div>
    </section>
  );
}
