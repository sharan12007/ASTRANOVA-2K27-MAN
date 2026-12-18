/**
 * Small DOM and animation helpers shared by the page engines.
 * Only imported in the browser (engines are loaded from a useEffect).
 */
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const isMobile = matchMedia('(max-width: 820px)').matches || matchMedia('(pointer: coarse)').matches;
export const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const wait = ms => new Promise(r => setTimeout(r, ms));
const GLYPHS = '█▓▒░#$%&@*+=<>/\\?01';
export const rndGlyph = () => GLYPHS[(Math.random() * GLYPHS.length) | 0];

/** Scrambles each span through random glyphs before settling on its letter. */
export function decode(spans, text, stagger = 70, cycles = 6){
  spans.forEach((s, i) => {
    let n = 0; s.classList.add('scr');
    const id = setInterval(() => {
      n++;
      if (n > cycles + i * (stagger / 45)){ clearInterval(id); s.textContent = text[i]; s.classList.remove('scr'); }
      else s.textContent = rndGlyph();
    }, 45);
  });
}

/** Typewriter effect. */
export function typeInto(el, full, speed = 28, done){
  let i = 0; el.textContent = '';
  if (reduce){ el.textContent = full; done && done(); return; }
  const id = setInterval(() => { i++; el.textContent = full.slice(0, i); if (i >= full.length){ clearInterval(id); done && done(); } }, speed);
}
