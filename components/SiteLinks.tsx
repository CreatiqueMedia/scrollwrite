import Link from 'next/link';
import { MORE_APPS_URL } from '@/lib/contact';

/** About · Contact · More apps, shown in the studio header and on the start screen. They open in a new tab, so leaving
 * the studio never drops a running export or the session's music and clips. */
export function SiteLinks({ className = '' }: { className?: string }) {
  const a = 'text-slate-300 transition hover:text-cyan-300';
  const tab = { target: '_blank', rel: 'noopener noreferrer' } as const;
  return (
    <nav aria-label="ScrollWrite" className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-semibold ${className}`}>
      <Link href="/about" className={a} {...tab}>About</Link>
      <Link href="/contact" className={a} {...tab}>Contact</Link>
      <a href={MORE_APPS_URL} className={a} {...tab}>
        More apps
      </a>
    </nav>
  );
}
