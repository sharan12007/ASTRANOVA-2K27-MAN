'use client';

import NeonGlyphs from '@/components/reactbits/NeonGlyphs';

/**
 * Footer background: React Bits NeonGlyphs in the site's mint and silver, behind the footer columns
 * below the big ASTRANOVA word. It fades in gradually from transparent (CSS mask), so it blends into
 * the page instead of reading as a separate band. Decorative and click-through.
 */
export function FooterBackground() {
  return (
    <div className="foot-bg" aria-hidden="true">
      <NeonGlyphs
        colors={['#4ef0b4', '#22c08a', '#e4e9eb', '#a8b3b8', '#0e5e46']}
        fontFamily='"VT323", ui-monospace, monospace'
        cellSize={16}
        depth={12}
        tilt={25}
        turn={0}
        perspective={60}
        sway={0.5}
        density={0.1}
        speed={0.15}
        trails={0.25}
        glow={0.75}
        scramble={0.5}
        fade={0.75}
        aberration={0.5}
        opacity={0.8}
        dpr={1.5}
        mouseInteraction={true}
        burstOnClick={true}
      />
    </div>
  );
}
