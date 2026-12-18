/**
 * Zones: highlights the nav link of the section in view; the cat announces new zones.
 * Ported from the original site's inline script; behaviour is unchanged.
 */
import { $$, $ } from '../shared/dom';

/** @param {import('./types').HomeContext} ctx */
export function initZones(ctx) {
  const { Cat, state } = ctx;
  const ZONE = {home:'LAUNCH PAD', about:'PLAYER BRIEFING', events:'LEVEL SELECT', arcade:'ARCADE', schedule:'WORLD MAP', sponsors:'POWER-UPS', faq:'HELP SCREEN'};
  const seen = new Set(); let curZone = null;
  const zio = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting || e.target === curZone) return;
    curZone = e.target; const id = curZone.id;
    $$('#links a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + id && !a.hasAttribute('data-reg')));
    Cat.setZone(curZone);
    if (!state.started) return;
    if (!seen.has(id)){
      seen.add(id);
      if (id !== 'home') Cat.log(`DISCOVERED ZONE · ${ZONE[id]}`, {type:'nav', bubble:`${ZONE[id]}!`});
      if (seen.size === Object.keys(ZONE).length) setTimeout(() => Cat.log('ALL ZONES EXPLORED · +100 XP', {type:'ok', react:'happy', bubble:'EXPLORER! +100 XP'}), 1200);
    }
  }), {rootMargin:'-45% 0px -50% 0px'});
  $$('main > section').forEach(s => zio.observe(s));
}
