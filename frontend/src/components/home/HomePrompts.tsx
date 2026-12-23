'use client';

import { useEffect, useState } from 'react';
import { onUserChange } from '@/lib/auth';
import { call, type Data } from '@/lib/api';
import { PassPrompts } from '@/components/passes/PassPrompts';

/** Resolves when the boot loader has handed over the page (the body is "locked" until then). */
function unlocked(): Promise<void> {
  return new Promise((ok) => {
    const free = () => !document.body.classList.contains('locked');
    if (free()) return ok();
    const mo = new MutationObserver(() => {
      if (!free()) return;
      mo.disconnect();
      ok();
    });
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  });
}

/** Home page: the pass holder's popups (events to register for, WhatsApp groups), after the loader. */
export function HomePrompts() {
  const [views, setViews] = useState<Data[] | null>(null);
  useEffect(() => {
    let gone = false;
    let uid = '';
    const stop = onUserChange(async (u) => {
      if (!u) {
        uid = '';
        return setViews(null);
      }
      if (u.id === uid) return; // a renewed token is not a new visit
      uid = u.id;
      const mine = await call('/api/me/teams');
      if (!mine.ok || !mine.data.teams?.length) return;
      const got = await Promise.all((mine.data.teams as Data[]).map((t) => call('/api/teams/' + encodeURIComponent(t.id))));
      await unlocked();
      if (!gone && uid === u.id) setViews(got.filter((r) => r.ok).map((r) => r.data));
    });
    return () => {
      gone = true;
      stop();
    };
  }, []);
  return <PassPrompts views={views} />;
}
