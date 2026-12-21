/**
 * REGISTER buttons. There are no Google Forms on the site.
 * An event's REGISTER (on its card or in its briefing) opens the guided registration (/register?go=<event>):
 * it says what is missing ("you need the Tech Pass and 1 more member") and opens that step, with the
 * pass ticked (or, when the team already has the pass approved, right at that event's card).
 * Every other REGISTER button opens the guided registration from the start.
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
      location.href = '/register?go=' + encodeURIComponent(ev);
      return;
    }
    if (pass) {
      Cat.log(`OFF TO THE ${pass.title}`, {type:'nav', bubble:'PICK A PASS!'});
      location.href = '/passes#pass-' + pass.id;
      return;
    }
    Cat.log('OFF TO REGISTRATION', {type:'nav', bubble:'LET\'S GO!'});
    location.href = '/register';
  });
}
