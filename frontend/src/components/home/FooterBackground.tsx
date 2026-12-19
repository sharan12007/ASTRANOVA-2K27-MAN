'use client';

import { useEffect, useRef, useState } from 'react';
import NeonGlyphs from '@/components/reactbits/NeonGlyphs';

/**
 * Footer background: React Bits NeonGlyphs in the site's mint and silver, behind the footer columns
 * below the big ASTRANOVA word. It fades in gradually from transparent (CSS mask), so it blends into
 * the page instead of reading as a separate band. Decorative and click-through.
 *
 * Speed: the WebGL effect is only created when the footer comes near the screen (not on page load),
 * draws at 1x pixel ratio with bigger, fewer glyphs and no trail pass, and is skipped for visitors
 * who asked for reduced motion. Phones get it too (it was hidden there before, so the bottom of the
 * home page looked empty), with still bigger glyphs, a shallower stack and a softer glow, which keeps it light.
 */
export function FooterBackground() {
  const box = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  const [small, setSmall] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setSmall(matchMedia('(max-width: 720px)').matches);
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
          cellSize={small ? 24 : 20}
          depth={small ? 7 : 10}
          tilt={25}
          turn={0}
          perspective={60}
          sway={0.5}
          density={small ? 0.12 : 0.08}
          speed={0.15}
          trails={0}
          glow={small ? 0.45 : 0.6}
          scramble={0.5}
          fade={0.75}
          aberration={0}
          opacity={0.8}
          dpr={1}
          mouseInteraction={!small}
          burstOnClick={true}
        />
      )}
    </div>
  );
}
