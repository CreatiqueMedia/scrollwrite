import type { Metadata } from 'next';
import Link from 'next/link';
import { InfoPage, Section } from '@/components/InfoPage';
import { COMPANY, COMPANY_SITE, CONTACT_EMAIL, MORE_APPS_URL } from '@/lib/contact';

export const metadata: Metadata = {
  title: 'About | ScrollWrite Studio',
  description: 'ScrollWrite Studio turns your writing into narrated scrolling videos, right in your browser. Made by CreatiqueMedia LLC.',
};

const CREDITS: { name: string; license: string; url: string }[] = [
  { name: 'Mediabunny', license: 'MPL-2.0, unmodified', url: 'https://github.com/Vanilagy/mediabunny' },
  { name: 'mp4-muxer', license: 'MIT', url: 'https://github.com/Vanilagy/mp4-muxer' },
  { name: 'kokoro-js (Kokoro-82M voice)', license: 'Apache-2.0', url: 'https://github.com/hexgrad/kokoro' },
  { name: 'pdf.js', license: 'Apache-2.0', url: 'https://github.com/mozilla/pdf.js' },
  { name: 'tesseract.js', license: 'Apache-2.0', url: 'https://github.com/naptha/tesseract.js' },
  { name: 'marked', license: 'MIT', url: 'https://github.com/markedjs/marked' },
  { name: 'DOMPurify', license: 'MPL-2.0 or Apache-2.0', url: 'https://github.com/cure53/DOMPurify' },
  { name: 'JSZip', license: 'MIT', url: 'https://github.com/Stuk/jszip' },
  { name: 'Next.js and React', license: 'MIT', url: 'https://github.com/vercel/next.js' },
];

export default function AboutPage() {
  return (
    <InfoPage kicker="About" title="Turn your writing into scrolling videos">
      <Section title="What ScrollWrite does">
        <p>
          ScrollWrite Studio turns essays, scripts, notes and PDFs into narrated scrolling videos. Paste or load your text, pick a
          look, and export an MP4 with a neural narrator and a music bed mixed in. From the same text it makes social cuts for
          TikTok, Reels, Shorts and YouTube, excerpts, captions (.srt and .vtt), thumbnails, and intro and outro clips.
        </p>
      </Section>

      <Section title="It runs on your computer">
        <p>
          Everything happens in your own browser, using your computer&apos;s video hardware. Your text, voice, music and clips are
          never uploaded: there is no server doing the work and no account to create. Once installed (the Install icon in the
          address bar), it works offline too.
        </p>
        <p>
          In Chrome and Edge, long videos save straight to a file with no length limit. Other browsers build the video in memory,
          which suits videos up to about 20 to 30 minutes.
        </p>
      </Section>

      <Section title="Your privacy">
        <p>
          ScrollWrite has no tracking and no analytics. Your project is saved only in this browser on this device. The first time
          you use the neural narrator, the voice model is downloaded once from Hugging Face and then kept on your computer.
        </p>
      </Section>

      <Section title="Who makes it">
        <p>
          ScrollWrite Studio is made by{' '}
          <a href={COMPANY_SITE} target="_blank" rel="noopener noreferrer" className="font-semibold text-cyan-300 underline">
            {COMPANY}
          </a>
          , a veteran-owned studio that builds web apps, mobile apps and websites. See{' '}
          <a href={MORE_APPS_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-cyan-300 underline">
            our other apps
          </a>
          , including MuseIonTrivia and CloudChomp.
        </p>
        <p>
          Questions, ideas or a bug to report? Write to{' '}
          <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-cyan-300 underline">
            {CONTACT_EMAIL}
          </a>{' '}
          or use the <Link href="/contact" className="font-semibold text-cyan-300 underline">contact page</Link>.
        </p>
      </Section>

      <Section title="Open-source credits">
        <p>ScrollWrite is built with these open-source projects. Each keeps its own license.</p>
        <ul className="grid gap-1 sm:grid-cols-2">
          {CREDITS.map((c) => (
            <li key={c.name}>
              <a href={c.url} target="_blank" rel="noopener noreferrer" className="text-cyan-300 underline">
                {c.name}
              </a>{' '}
              <span className="text-slate-500">({c.license})</span>
            </li>
          ))}
        </ul>
      </Section>
    </InfoPage>
  );
}
