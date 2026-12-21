'use client';
/** Header used by the About, Passes, Contact and Privacy Policy pages. On phones the links fold into a burger menu. */
import { useEffect, useState } from 'react';
import { InboxBell } from './InboxBell';
import '@/styles/simple-header.css';

type Current = 'about' | 'privacy' | 'contact' | 'passes';

export function SimpleHeader({ current }: { current: Current }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [open]);
  return (
    <header className={'top sh' + (open ? ' open' : '')}>
      <a className="brand" href="/">
        ASTRA<em>NOVA</em>
      </a>
      <button
        type="button"
        className="sh-burger"
        aria-label={open ? 'Close menu' : 'Open menu'}
        aria-expanded={open}
        aria-controls="sh-links"
        onClick={() => setOpen((o) => !o)}
      >
        <i />
        <i />
        <i />
      </button>
      <nav id="sh-links" onClick={(e) => (e.target as HTMLElement).closest('a') && setOpen(false)}>
        <a href="/">HOME</a>
        <a href="/about" aria-current={current === 'about' ? 'page' : undefined}>
          ABOUT
        </a>
        <a href="/#events">EVENTS</a>
        <a href="/passes" aria-current={current === 'passes' ? 'page' : undefined}>
          PASSES
        </a>
        <a href="/committee">CREW</a>
        <a href="/profile">PROFILE</a>
        <InboxBell />
        <a href="/contact" aria-current={current === 'contact' ? 'page' : undefined}>
          CONTACT
        </a>
      </nav>
    </header>
  );
}
