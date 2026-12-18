/**
 * FAQ: animated open/close.
 * Ported from the original site's inline script; behaviour is unchanged.
 */
import { $$, $, reduce } from '../shared/dom';

/** @param {import('./types').HomeContext} ctx */
export function initFaq(ctx) {
  const { Cat, state } = ctx;
  $$('#faq details').forEach(d => {
    const s = $('summary', d), p = $('p', d);
    s.addEventListener('click', e => {
      e.preventDefault();
      if (d.dataset.busy) return;
      if (d.open){
        d.dataset.busy = 1;
        const a = p.animate([{height:p.offsetHeight + 'px', opacity:1}, {height:'0px', paddingBottom:'0px', opacity:0}], {duration:reduce ? 1 : 260, easing:'steps(5)'});
        a.onfinish = () => { d.open = false; delete d.dataset.busy; };
      } else {
        d.open = true; const h = p.offsetHeight;
        p.animate([{height:'0px', paddingBottom:'0px', opacity:0}, {height:h + 'px', paddingBottom:'20px', opacity:1}], {duration:reduce ? 1 : 380, easing:'cubic-bezier(.2,.9,.2,1)'});
        Cat.log(`READ FAQ · ${s.textContent.trim()}`, {type:'info', bubble:'GOOD QUESTION!', el:d});
      }
    });
  });

}
