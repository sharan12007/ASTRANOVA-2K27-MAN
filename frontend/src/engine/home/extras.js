/**
 * Small things the cat notices: continue button, CTA presses, coming back to the tab.
 * Ported from the original site's inline script; behaviour is unchanged.
 */
import { $$, $ } from '../shared/dom';

/** @param {import('./types').HomeContext} ctx */
export function initExtras(ctx) {
  const { Cat, state } = ctx;
  addEventListener('astra:start', () => Cat.start());
  $('#continueBtn').addEventListener('click', () => Cat.log('CONTINUE ▲ · BACK TO LAUNCH PAD', {type:'nav', bubble:'RACE YOU UP!'}));
  $$('.cta .pbtn').forEach(b => b.addEventListener('click', () => Cat.log(`PRESSED ${b.textContent.replace('▶', '').trim()}`, {type:'nav', bubble:'LET\'S GO!'})));
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden){ hiddenAt = Date.now(); return; }
    const away = (Date.now() - hiddenAt) / 1000;
    if (hiddenAt && away > 30 && state.started) Cat.log(`WELCOME BACK · AWAY ${away > 120 ? Math.round(away / 60) + ' MIN' : Math.round(away) + ' SEC'}`, {type:'cat', react:'alert', bubble:'YOU CAME BACK!'});
  });

}
