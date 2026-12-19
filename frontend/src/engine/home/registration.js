/**
 * REGISTER buttons (Google Forms version: no payments on this site).
 * - An event's REGISTER opens the Google Form of the pass that covers it (new tab):
 *   tech events → Tech Pass form, non-tech → Non-Tech Pass form, workshop → Workshop Pass form,
 *   Hackathon → Hackathon Pass form.
 * - Any other REGISTER (nav, schedule) opens the pass desk: /passes.
 * Passes, prices and form links live in src/content/passes.ts.
 */
import { passForEvent, formUrl } from '@/content/passes';

/** @param {import('./types').HomeContext} ctx */
export function initRegistration(ctx) {
  const { Cat } = ctx;
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-reg]');
    if (!t) return;
    e.preventDefault();
    const pass = passForEvent(t.dataset.reg || '');
    if (pass) {
      Cat.log(`OPENING THE ${pass.title} FORM`, {type:'nav', bubble:'FILL IT IN!'});
      const w = window.open(formUrl(pass), '_blank');
      if (w) w.opener = null;
      else location.href = formUrl(pass); // pop-up blocked: open it here
      return;
    }
    Cat.log('OFF TO THE PASS DESK', {type:'nav', bubble:'PICK A PASS!'});
    location.href = '/passes';
  });
}
