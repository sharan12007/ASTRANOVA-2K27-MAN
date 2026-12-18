'use client';

import { useEffect } from 'react';

/** Starts the home page's animation and interaction engine once the page has hydrated. */
export function HomeEngine() {
  useEffect(() => {
    import('@/engine/home').then((m) => m.initHome());
  }, []);
  return null;
}
