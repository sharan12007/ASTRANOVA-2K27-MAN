'use client';

import { useSyncExternalStore } from 'react';
import { WhatsAppGroups } from './WhatsAppGroups';

/**
 * "I've filled the form" on a pass: shows a success message with the pass's WhatsApp group link(s).
 * Remembered in this browser (localStorage), so the message stays on reload and also shows on the profile page.
 */
const KEY = 'astra_filled';

let mem = ''; // fallback when localStorage is blocked (private mode)
const parse = (raw: string): string[] => {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

// tiny store so every button and notice on the page sees the same list
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const snapshot = () => {
  if (mem) return mem;
  try {
    return localStorage.getItem(KEY) || '[]';
  } catch {
    return '[]';
  }
};
const useFilled = () => parse(useSyncExternalStore(subscribe, snapshot, () => '[]'));

function remember(passId: string) {
  const list = parse(snapshot());
  if (!list.includes(passId)) list.push(passId);
  mem = JSON.stringify(list);
  try {
    localStorage.setItem(KEY, mem);
  } catch {
    /* private mode: remembered until reload only */
  }
  listeners.forEach((fn) => fn());
}

export function FilledForm({ passId }: { passId: string }) {
  const done = useFilled().includes(passId);

  if (!done) {
    return (
      <button
        type="button"
        className="filled-btn"
        onClick={() => remember(passId)}
      >
        ✓ I HAVE FILLED THE FORM
      </button>
    );
  }
  return (
    <WhatsAppGroups
      passIds={[passId]}
      title="✓ REGISTRATION SENT · JOIN THE GROUP"
      text="Thanks! We check your payment and approve it soon. Join the WhatsApp group for updates:"
    />
  );
}

/** Profile page: success message with the group links of every pass this browser said it filled. */
export function FilledNotice() {
  const ids = useFilled();
  if (!ids.length) return null;
  return (
    <WhatsAppGroups
      passIds={ids}
      title="✓ REGISTRATION SENT · YOUR WHATSAPP GROUP"
      text="You filled the pass form. Join the WhatsApp group for updates while we check your payment:"
    />
  );
}
