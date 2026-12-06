import type { Metadata } from 'next';
import { Suspense } from 'react';
import { InfoPage, Section } from '@/components/InfoPage';
import { CarePlanPanel } from '@/components/CarePlanPanel';
import { CARE_PRICE } from '@/lib/distribution';

export const metadata: Metadata = {
  title: 'ScrollWrite Care Plan | ScrollWrite Studio',
  description: `Keep ScrollWrite Studio and its FFmpeg up to date automatically for ${CARE_PRICE}. Cancel any time.`,
};

export default function PlanPage() {
  return (
    <InfoPage kicker="ScrollWrite Care Plan" title={`Always up to date, for ${CARE_PRICE}`}>
      <Section title="What the plan does">
        <ul className="list-disc space-y-1 pl-5">
          <li>New versions of the ScrollWrite Studio desktop app download in the background and install when you quit.</li>
          <li>FFmpeg, the video engine that assembles your long videos, is kept current with builds we test and verify before they reach you.</li>
          <li>Cancel any time from the billing portal. Your copy keeps working; it just stops updating.</li>
        </ul>
      </Section>
      <Section title="What stays free">
        <p>
          The browser studio, every export, and the version of the desktop app you installed keep working without the plan. You can
          always install or point the app to your own FFmpeg from Check System Requirements.
        </p>
      </Section>
      <Suspense fallback={null}>
        <CarePlanPanel />
      </Suspense>
    </InfoPage>
  );
}
