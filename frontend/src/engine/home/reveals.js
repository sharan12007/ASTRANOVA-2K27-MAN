/**
 * Scroll reveals: typed kickers, big footer word, count-ups, wipes and pops.
 * Ported from the original site's inline script; behaviour is unchanged.
 */
import { $$, $, reduce, rndGlyph, typeInto } from '../shared/dom';

/** @param {import('./types').HomeContext} ctx */
export function initReveals(ctx) {
  
  $$('[data-fx="pop"], [data-fx="rows"], [data-fx="flip"]').forEach(c => [...c.children].forEach((k, i) => k.style.setProperty('--i', i)));
  $$('.kicker').forEach(k => { k.dataset.full = k.textContent.trim(); k.setAttribute('aria-label', k.dataset.full); k.textContent = ''; k.dataset.fx = 'type'; });
  (function splitBig(){
    const big = $('#bigWord'); let i = 0;
    const wrap = node => [...node.childNodes].forEach(n => {
      if (n.nodeType === 3){ const f = document.createDocumentFragment(); [...n.textContent].forEach(ch => { const s = document.createElement('span'); s.textContent = ch; s.style.setProperty('--i', i++); f.appendChild(s); }); n.replaceWith(f); }
      else if (n.nodeType === 1) wrap(n);
    });
    wrap(big);
  })();
  function countUp(el){
    const end = +el.dataset.count, pre = el.dataset.prefix || '', suf = el.dataset.suffix || '';
    const t1 = performance.now(), dur = 1500;
    (function f(now){
      const k = Math.min(1, (now - t1) / dur);
      const v = Math.round(end * (1 - Math.pow(1 - k, 3)));
      el.textContent = k < .7 && Math.random() < .3 ? pre + rndGlyph() + rndGlyph() + suf : pre + v.toLocaleString('en-IN') + suf;
      if (k < 1) requestAnimationFrame(f);
    })(t1);
  }
  const onReveal = entries => {
    let b = 0;
    entries.filter(en => en.isIntersecting)
      .sort((a, z) => a.boundingClientRect.top - z.boundingClientRect.top || a.boundingClientRect.left - z.boundingClientRect.left)
      .forEach(en => {
        let el = en.target; io.unobserve(el); tallIo.unobserve(el);
        if (wipeProxy.has(el)) el = wipeProxy.get(el); // clipped elements are watched through their parent
        el.style.setProperty('--d', (b++ * 80) + 'ms');
        el.classList.add('in');
        if (el.dataset.fx === 'type'){ el.classList.add('typing'); setTimeout(() => typeInto(el, el.dataset.full, 34, () => el.classList.remove('typing')), b * 80); }
        $$('[data-count]', el).forEach(countUp);
      });
  };
  const io = new IntersectionObserver(onReveal, {threshold:.15, rootMargin:'0px 0px -40px 0px'});
  // Fix: a block taller than the screen (e.g. the sponsor cards stacked on a phone) never reached
  // 15% visibility until scrolled far past its top, leaving a blank gap. Reveal those as soon as
  // their top edge is well inside the screen instead.
  const tallIo = new IntersectionObserver(onReveal, {threshold:0, rootMargin:'0px 0px -20% 0px'});
  const wipeProxy = new Map();
  const observeReveals = () => $$('[data-fx]').forEach(el => {
    if (el.dataset.fx === 'wipe'){ const s = document.createElement('i'); s.style.cssText = 'display:block;height:0'; el.before(s); wipeProxy.set(s, el); io.observe(s); }
    else (el.offsetHeight > innerHeight * .8 ? tallIo : io).observe(el);
  });
  if (reduce) observeReveals(); else addEventListener('astra:start', observeReveals);
}
