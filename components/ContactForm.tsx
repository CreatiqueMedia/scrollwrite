'use client';

import { useState } from 'react';
import { btn, Field, inputCls, Status } from '@/components/studio/ui';
import { APP_VERSION, CONTACT_EMAIL, mailto } from '@/lib/contact';

const TOPICS = ['A question', 'A bug to report', 'A feature idea', 'Business or partnership'] as const;

/** Writes the email for the visitor and opens their mail app. Nothing is sent from the page itself. */
export function ContactForm() {
  const [topic, setTopic] = useState<(typeof TOPICS)[number]>(TOPICS[0]);
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [details, setDetails] = useState(true);
  const [copied, setCopied] = useState(false);

  const technical = () =>
    `\n\n---\nScrollWrite Studio ${APP_VERSION}\n${navigator.userAgent}\nScreen ${window.screen.width}x${window.screen.height}`;

  const send = () => {
    const body = `${message.trim()}${name.trim() ? `\n\n${name.trim()}` : ''}${topic === 'A bug to report' && details ? technical() : ''}`;
    window.location.href = mailto(`ScrollWrite: ${topic}`, body);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-4">
      <Field label="What is it about?">
        <select className={inputCls} value={topic} onChange={(e) => setTopic(e.target.value as (typeof TOPICS)[number])}>
          {TOPICS.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </Field>
      <Field label="Your name (optional)">
        <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
      </Field>
      <Field label="Message">
        <textarea className={`${inputCls} min-h-36`} value={message} onChange={(e) => setMessage(e.target.value)} />
      </Field>
      {topic === 'A bug to report' && (
        <label className="flex items-start gap-2 text-xs text-slate-300">
          <input type="checkbox" className="mt-0.5" checked={details} onChange={(e) => setDetails(e.target.checked)} />
          Add my browser and the ScrollWrite version to the email (helps us find the bug)
        </label>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btn.primary} disabled={!message.trim()} onClick={send}>
          Write the email
        </button>
        <span className="text-xs text-slate-400">Opens your email app, addressed to {CONTACT_EMAIL}.</span>
      </div>
      <Status tone="info">
        No email app? Write to <strong>{CONTACT_EMAIL}</strong> from any mailbox.{' '}
        <button type="button" className="font-bold underline" onClick={() => void copy()}>
          {copied ? 'Copied' : 'Copy the address'}
        </button>
      </Status>
    </div>
  );
}
