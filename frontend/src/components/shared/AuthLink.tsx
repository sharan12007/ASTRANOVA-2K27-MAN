'use client';

import { useEffect, useState } from 'react';

/** Nav link: SIGN IN, PROFILE, or ADMIN / STAFF for staff accounts. */
export function AuthLink() {
  const [label, setLabel] = useState({ text: 'SIGN IN', href: '/profile.html' });
  useEffect(() => {
    let off: (() => void) | undefined;
    let cancelled = false;
    import('@/lib/auth').then(({ onUserChange, staffInfo, staffHome }) => {
      if (cancelled) return;
      off = onUserChange(async (u) => {
        if (!u) return setLabel({ text: 'SIGN IN', href: '/profile.html' });
        setLabel({ text: 'PROFILE', href: '/profile.html' });
        const st = await staffInfo();
        if (st && !cancelled) setLabel({ text: st.role === 'admin' ? 'ADMIN' : 'STAFF', href: staffHome(st) });
      });
    });
    return () => {
      cancelled = true;
      off?.();
    };
  }, []);
  return (
    <a href={label.href} data-auth-link="">
      {label.text}
    </a>
  );
}
