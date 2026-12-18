'use client';

import { useEffect } from 'react';

/**
 * Scroll animations for the simple content pages (About, Privacy Policy, Profile).
 * Each block steps in (pixel-style) as it scrolls into view; numbers in `.stat b` count up.
 * The matching CSS (.fx-rv / .fx-in) lives in each page's stylesheet.
 */
export function PageFx({ selector }: { selector: string }) {
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const els = [...document.querySelectorAll<HTMLElement>(selector)];
    els.forEach(el => el.classList.add('fx-rv'));
    const count = (b: HTMLElement) => {
      const m = /^(\D*)(\d[\d,]*)(.*)$/.exec(b.textContent || '');
      if (!m) return;
      const end = Number(m[2].replace(/,/g, '')), t0 = performance.now();
      const step = (t: number) => {
        const p = Math.min(1, (t - t0) / 1100), v = Math.round(end * (1 - Math.pow(1 - p, 3)));
        b.textContent = m[1] + v.toLocaleString('en-IN') + m[3];
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    const io = new IntersectionObserver(
      entries => {
        let n = 0; // blocks that appear together step in one after another
        entries.forEach(e => {
          if (!e.isIntersecting) return;
          const el = e.target as HTMLElement;
          el.style.setProperty('--fx-d', `${Math.min(n++, 6) * 90}ms`);
          el.classList.add('fx-in');
          el.querySelectorAll<HTMLElement>('.stat b').forEach(count);
          if (el.matches('.stat')) el.querySelectorAll<HTMLElement>('b').forEach(count);
          io.unobserve(el);
        });
      },
      { rootMargin: '0px 0px -8% 0px' },
    );
    els.forEach(el => io.observe(el));
    return () => io.disconnect();
  }, [selector]);
  return null;
}
