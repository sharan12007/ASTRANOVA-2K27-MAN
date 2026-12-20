/**
 * REGISTER buttons. There are no Google Forms on the site: every REGISTER opens the pass desk (/passes),
 * where the team is made and passes are bought. An event's REGISTER jumps to the pass that covers it.
 */
import { passForEvent } from '@/content/passes';

/** @param {import('./types').HomeContext} ctx */
export function initRegistration(ctx) {
  const { Cat } = ctx;
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-reg]');
    if (!t) return;
    e.preventDefault();
    const pass = passForEvent(t.dataset.reg || '');
    if (pass) {
      Cat.log(`OFF TO THE ${pass.title}`, {type:'nav', bubble:'PICK A PASS!'});
      location.href = '/passes#pass-' + pass.id;
      return;
    }
    Cat.log('OFF TO THE PASS DESK', {type:'nav', bubble:'PICK A PASS!'});
    location.href = '/passes';
  });
}
