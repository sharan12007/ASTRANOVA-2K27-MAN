/**
 * Hero copy: typewriter tagline and the decoding ASTRANOVA title.
 * Ported from the original site's inline script; behaviour is unchanged.
 */
import { $, typeInto, decode } from '../shared/dom';

/** @param {import('./types').HomeContext} ctx */
export function initHeroText(ctx) {
  const { Cat, state } = ctx;
  const heroTitle = $('#heroTitle'), HT = heroTitle.textContent;
  heroTitle.innerHTML = [...HT].map(c => `<span aria-hidden="true">${c}</span>`).join('');
  const htSpans = [...heroTitle.children];
  addEventListener('astra:start', () => {
    typeInto($('#heroTag'), $('#heroTag').dataset.full, 26);
    setTimeout(() => decode(htSpans, HT, 70, 5), 250);
  });
  let reDecoding = false;
  heroTitle.addEventListener('pointerenter', () => {
    if (reDecoding || !state.started) return; reDecoding = true;
    decode(htSpans, HT, 40, 3); setTimeout(() => reDecoding = false, 1200);
  });
  setInterval(() => { // occasional single-letter glitch
    if (!state.started || reDecoding || document.hidden) return;
    const i = (Math.random() * htSpans.length) | 0; decode([htSpans[i]], [HT[i]], 0, 3);
  }, 4200);
  return { spans: htSpans, text: HT };
}
