'use client';

import { useRef, useState, type FormEvent } from 'react';
import { CONTACT_ENDPOINT, QUERIES_EMAIL } from '@/content/contact';
import { mailAnchor } from '@/lib/mail';

type Stage = 'idle' | 'sending' | 'sent' | 'error';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Participant query form: name, email, message. Delivered to the queries mailbox by email. */
export function ContactForm() {
  const [stage, setStage] = useState<Stage>('idle');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [shake, setShake] = useState(false);
  const nudge = () => {
    setShake(false);
    requestAnimationFrame(() => setShake(true));
  };
  const form = useRef<HTMLFormElement>(null);
  const [draft, setDraft] = useState({ name: '', email: '', message: '' });

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (stage === 'sending') return;
    const data = new FormData(e.currentTarget);
    const name = String(data.get('name') || '').trim();
    const email = String(data.get('email') || '').trim();
    const message = String(data.get('message') || '').trim();
    const found: Record<string, string> = {};
    if (name.length < 2) found.name = 'Enter your name';
    if (!EMAIL_RE.test(email)) found.email = 'Enter a valid email';
    if (message.length < 5) found.message = 'Write your message';
    setErrors(found);
    if (Object.keys(found).length) {
      nudge();
      return;
    }
    if (data.get('_honey')) return; // bots fill the hidden field
    setDraft({ name, email, message });
    setStage('sending');
    try {
      const res = await fetch(CONTACT_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          name,
          email,
          message,
          _subject: `ASTRANOVA 2K27 query from ${name}`,
          _template: 'table',
          _captcha: 'false',
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false || json.success === 'false') throw new Error('send failed');
      setStage('sent');
      form.current?.reset();
    } catch {
      setStage('error');
      nudge();
    }
  };

  if (stage === 'sent') {
    return (
      <div className="sent" role="status">
        <div className="sent-burst" aria-hidden="true">
          {Array.from({ length: 14 }, (_, i) => (
            <i key={i} style={{ '--a': `${i * (360 / 14)}deg` } as React.CSSProperties} />
          ))}
        </div>
        <b>MESSAGE RECEIVED</b>
        <p>Thanks! Our team will reply to your email soon.</p>
        <button type="button" className="btn ghost" onClick={() => setStage('idle')}>
          SEND ANOTHER
        </button>
      </div>
    );
  }

  return (
    <form
      ref={form}
      className={`cform${shake ? ' shake' : ''}`}
      onAnimationEnd={e => e.target === e.currentTarget && setShake(false)}
      onSubmit={submit}
      noValidate
    >
      <label className="field" style={{ '--i': 0 } as React.CSSProperties}>
        <span>NAME</span>
        <input name="name" autoComplete="name" placeholder="Your full name" aria-invalid={!!errors.name} />
        {errors.name && <em>{errors.name}</em>}
      </label>
      <label className="field" style={{ '--i': 1 } as React.CSSProperties}>
        <span>EMAIL</span>
        <input
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          aria-invalid={!!errors.email}
        />
        {errors.email && <em>{errors.email}</em>}
      </label>
      <label className="field" style={{ '--i': 2 } as React.CSSProperties}>
        <span>MESSAGE</span>
        <textarea name="message" rows={6} placeholder="Ask about events, registration, schedule or rules" aria-invalid={!!errors.message} />
        {errors.message && <em>{errors.message}</em>}
      </label>
      <input type="text" name="_honey" tabIndex={-1} autoComplete="off" className="hp" aria-hidden="true" />
      <div className="actions" style={{ '--i': 3 } as React.CSSProperties}>
        <button type="submit" className="btn" disabled={stage === 'sending'}>
          {stage === 'sending' ? 'SENDING…' : 'SEND'}
        </button>
        {stage === 'error' && (
          <p className="err" role="alert">
            Could not send from this page.{' '}
            <a
              className="btn ghost gmail"
              {...mailAnchor(
                QUERIES_EMAIL,
                `ASTRANOVA 2K27 query from ${draft.name}`,
                `${draft.message}\n\n${draft.name}\n${draft.email}`,
              )}
            >
              SEND WITH GMAIL INSTEAD
            </a>
          </p>
        )}
      </div>
    </form>
  );
}
