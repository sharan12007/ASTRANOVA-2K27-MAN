/**
 * Sticky nav, XP (scroll progress) bar and the mobile menu.
 * Ported from the original site's inline script; behaviour is unchanged.
 */
import { $$, $ } from '../shared/dom';

/** @param {import('./types').HomeContext} ctx */
export function initNav(ctx) {
  const { Cat, state } = ctx;
  const nav = $('#nav'), xp = $('#xp'), burger = $('#burger');
  function onScroll(){
    const h = document.documentElement.scrollHeight - innerHeight;
    xp.style.width = (h > 0 ? scrollY / h * 100 : 0) + '%';
    nav.classList.toggle('solid', scrollY > 40);
  }
  addEventListener('scroll', onScroll, {passive:true}); onScroll();
  burger.addEventListener('click', () => {
    const open = document.body.classList.toggle('menu-open');
    burger.setAttribute('aria-expanded', open);
    if (open) Cat.perch(burger, true);
  });
  $$('#links a').forEach(a => a.addEventListener('click', () => {
    document.body.classList.remove('menu-open'); burger.setAttribute('aria-expanded', false);
    if (a.hasAttribute('data-reg')) return;
    Cat.log(`WARP → ${a.textContent.trim()}`, {type:'nav', bubble:'FOLLOW ME!'});
  }));
}
