'use client';

import { useEffect } from 'react';

/** passes.html?pass=tech highlights that ticket and scrolls to it (links from the home page). */
export function PassHighlight() {
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('pass');
    if (!id || !/^[a-z-]{2,20}$/.test(id)) return;
    const el = document.getElementById('pass-' + id);
    if (!el) return;
    el.classList.add('hl');
    setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 400);
  }, []);
  return null;
}
