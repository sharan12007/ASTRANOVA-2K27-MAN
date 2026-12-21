'use client';

import { useCallback, useEffect, useState } from 'react';
import { getConfig } from '@/lib/config';
import { getClient, onUserChange } from '@/lib/auth';
import { useLive } from '@/lib/live';

/** "INBOX (2)" in the header when team requests are waiting for the signed-in player. */
export function InboxBell() {
  const [n, setN] = useState(0);
  const [signedIn, setSignedIn] = useState(false);
  const load = useCallback(async () => {
    try {
      const s = (await getClient()?.auth.getSession())?.data.session;
      if (!s) return;
      const res = await fetch(getConfig().apiBase + '/api/me/invites', { headers: { Authorization: 'Bearer ' + s.access_token } });
      const d = await res.json().catch(() => ({}));
      setN(Array.isArray(d.invites) ? d.invites.length : 0);
    } catch {
      setN(0);
    }
  }, []);
  useEffect(
    () =>
      onUserChange((u) => {
        setSignedIn(!!u);
        if (!u) return setN(0);
        load();
      }),
    [load],
  );
  // Live: a new team request lights the bell at once.
  useLive(['team_people', 'teams'], load, undefined, signedIn);
  if (!n) return null;
  return (
    <a href="/passes#inbox" className="inbox-bell" style={{ color: '#4ef0b4' }} aria-label={n + ' team requests waiting'}>
      🔔 INBOX ({n})
    </a>
  );
}
