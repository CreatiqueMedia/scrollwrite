'use client';

import { useState } from 'react';
import { IntroSplash } from '@/components/IntroSplash';
import { HorizontalStudioDeck } from '@/components/HorizontalStudioDeck';

export default function HomePage() {
  const [showIntro, setShowIntro] = useState<boolean>(true);

  return (
    <>
      {showIntro && (
        <IntroSplash durationMs={3000} onComplete={() => setShowIntro(false)} />
      )}
      <main className="min-h-screen w-full bg-[#07090d] px-4 py-6 text-slate-100 sm:px-6 lg:px-8">
        <HorizontalStudioDeck />
      </main>
    </>
  );
}
