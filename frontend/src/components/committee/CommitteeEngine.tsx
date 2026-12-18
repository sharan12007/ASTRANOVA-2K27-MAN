'use client';

import { useEffect } from 'react';

/** Starts the committee page engine (cat, nav, 3D ID cards) after hydration. */
export function CommitteeEngine() {
  useEffect(() => {
    import('@/engine/committee').then((m) => m.initCommittee());
  }, []);
  return null;
}
