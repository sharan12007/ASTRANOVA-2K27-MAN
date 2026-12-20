/**
 * REGISTER buttons. There are no Google Forms on the site.
 * An event's REGISTER opens the player's TEAM PAGE with that event's pass ticked, ready to pay
 * (or, when the team already has the pass approved, right at that event's REGISTER spot).
 * Signed out: sign in first; no team yet: make one on the pass desk, then the team page opens the same way.
 * Every other REGISTER button opens the pass desk (/passes).
 */
import { passForEvent } from '@/content/passes';

/** @param {import('./types').HomeContext} ctx */
export function initRegistration(ctx) {
  const { Cat } = ctx;
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-reg]');
    if (!t) return;
    e.preventDefault();
    const ev = t.dataset.ev || '';
    const pass = passForEvent(ev || t.dataset.reg || '');
    if (pass && /^[a-z0-9-]{2,60}$/.test(ev)) {
      Cat.log(`OFF TO YOUR TEAM · ${pass.title}`, {type:'nav', bubble:'TO YOUR TEAM!'});
      location.href = '/team?go=' + encodeURIComponent(ev);
      return;
    }
    if (pass) {
      Cat.log(`OFF TO THE ${pass.title}`, {type:'nav', bubble:'PICK A PASS!'});
      location.href = '/passes#pass-' + pass.id;
      return;
    }
    Cat.log('OFF TO THE PASS DESK', {type:'nav', bubble:'PICK A PASS!'});
    location.href = '/passes';
  });
}
