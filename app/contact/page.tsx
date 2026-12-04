import type { Metadata } from 'next';
import { ContactForm } from '@/components/ContactForm';
import { InfoPage, Section } from '@/components/InfoPage';
import { COMPANY, COMPANY_SITE, CONTACT_EMAIL } from '@/lib/contact';

export const metadata: Metadata = {
  title: 'Contact | ScrollWrite Studio',
  description: `Questions, bug reports and ideas for ScrollWrite Studio: ${CONTACT_EMAIL}.`,
};

export default function ContactPage() {
  return (
    <InfoPage kicker="Contact" title="Get in touch">
      <Section title="Email us">
        <p>
          Questions, bug reports, feature ideas and business enquiries all go to{' '}
          <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-cyan-300 underline">
            {CONTACT_EMAIL}
          </a>
          . A real person at{' '}
          <a href={COMPANY_SITE} target="_blank" rel="noopener noreferrer" className="font-semibold text-cyan-300 underline">
            {COMPANY}
          </a>{' '}
          reads every message and replies by email.
        </p>
        <p>
          Reporting a bug? Say what you were doing, what you expected and what happened, and attach a screenshot if you can. Please
          don&apos;t send your whole project: ScrollWrite never needs your files to help you.
        </p>
      </Section>
      <ContactForm />
    </InfoPage>
  );
}
