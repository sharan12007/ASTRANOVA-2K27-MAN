/**
 * Schedule: day tabs + tech / non-tech tabs, and the route that draws itself as you scroll.
 * Ported from the original site's inline script. Changes: a second row of tabs picks the timeline
 * (tech or non-tech), and the dashed line now stops at the last checkpoint instead of running on
 * below it (the original drew it to the bottom of the panel).
 */
import { $$, $, clamp } from '../shared/dom';

/** @param {import('./types').HomeContext} ctx */
export function initSchedule(ctx) {
  const { Cat } = ctx;
  const panel = () => $('.day-panel:not([hidden])');
  // line length: from the first square's centre to the last square's centre
  function measure(p){
    const nodes = $$('.node', p); if (!nodes.length) return 0;
    const len = Math.max(0, nodes[nodes.length - 1].offsetTop + 9);
    p.style.setProperty('--len', len + 'px');
    return len;
  }
  function routeTick(){
    const p = panel(); if (!p) return;
    const len = measure(p), r = p.getBoundingClientRect();
    const k = len ? clamp((innerHeight * .72 - r.top - 6) / len, 0, 1) : 1;
    p.style.setProperty('--p', k.toFixed(3));
    const lim = 6 + k * len;
    $$('.node', p).forEach(n => n.classList.toggle('lit', n.offsetTop + 8 <= lim));
  }
  let routeQ = false;
  addEventListener('scroll', () => { if (!routeQ){ routeQ = true; requestAnimationFrame(() => { routeQ = false; routeTick(); }); } }, {passive:true});
  addEventListener('resize', routeTick);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(routeTick);

  const pick = (group, tab) => {
    if (tab.getAttribute('aria-selected') === 'true') return false;
    $$(group + ' .tab').forEach(t => t.setAttribute('aria-selected', t === tab));
    return true;
  };
  function show(tab){
    const d = $('#schedule .days .tab[aria-selected="true"]').dataset.d;
    const t = $('#schedule .tracks .tab[aria-selected="true"]').dataset.t;
    let shown;
    $$('.day-panel').forEach(p => { p.hidden = !(p.dataset.p === d && p.dataset.t === t); if (!p.hidden) shown = p; });
    $$('.node', shown).forEach((n, i) => { n.classList.remove('enter', 'lit'); void n.offsetWidth; n.style.setProperty('--i', i); n.classList.add('enter'); });
    routeTick();
    const count = $$('.node', shown).length, label = tab.textContent.trim();
    Cat.log(`ROUTE → ${label} · ${count} CHECKPOINTS`, {type:'info', bubble:`${label}!`, el:tab});
  }
  $$('#schedule .days .tab').forEach(tab => tab.addEventListener('click', () => { if (pick('#schedule .days', tab)) show(tab); }));
  $$('#schedule .tracks .tab').forEach(tab => tab.addEventListener('click', () => { if (pick('#schedule .tracks', tab)) show(tab); }));
  routeTick();
}
