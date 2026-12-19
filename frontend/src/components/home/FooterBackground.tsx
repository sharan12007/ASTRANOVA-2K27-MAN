'use client';

import { useEffect, useRef, useState } from 'react';
import NeonGlyphs from '@/components/reactbits/NeonGlyphs';

/**
 * Footer background: React Bits NeonGlyphs in the site's mint and silver, behind the footer columns
 * below the big ASTRANOVA word. It fades in gradually from transparent (CSS mask), so it blends into
 * the page instead of reading as a separate band. Decorative and click-through.
 *
 * Speed: the WebGL effect is only created when the footer comes near the screen (not on page load),
 * draws at 1x pixel ratio with bigger, fewer glyphs and no trail pass, and is skipped on small screens
 * and for visitors who asked for reduced motion. This keeps scrolling past the FAQ smooth.
 */
export function FooterBackground() {
  const box = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (matchMedia('(max-width: 720px), (prefers-reduced-motion: reduce)').matches) return;
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          setOn(true);
          io.disconnect();
        }
      },
      { rootMargin: '300px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div className="foot-bg" aria-hidden="true" ref={box}>
      {on && (
        <NeonGlyphs
          colors={['#4ef0b4', '#22c08a', '#e4e9eb', '#a8b3b8', '#0e5e46']}
          fontFamily='"VT323", ui-monospace, monospace'
          cellSize={20}
          depth={10}
          tilt={25}
          turn={0}
          perspective={60}
          sway={0.5}
          density={0.08}
          speed={0.15}
          trails={0}
          glow={0.6}
          scramble={0.5}
          fade={0.75}
          aberration={0}
          opacity={0.8}
          dpr={1}
          mouseInteraction={true}
          burstOnClick={true}
        />
      )}
    </div>
  );
}
