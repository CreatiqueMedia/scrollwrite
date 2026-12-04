import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans, Space_Grotesk } from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '@/components/ThemeProvider';

const uiSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-ui-sans',
  display: 'swap',
});

const brandDisplay = Space_Grotesk({
  subsets: ['latin'],
  weight: ['700'],
  variable: '--font-brand-display',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'ScrollWrite Studio',
  description: 'Turn essays, scripts and notes into narrated scrolling videos, social cuts and clips.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'ScrollWrite Studio',
  },
};

export const viewport: Viewport = {
  themeColor: '#0b0b0f',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`dark ${uiSans.variable} ${brandDisplay.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-[#f5f7fb] text-slate-900 antialiased dark:bg-[#0b0b0f] dark:text-slate-100">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
