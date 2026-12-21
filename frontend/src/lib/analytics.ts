/**
 * Google Analytics 4. Set NEXT_PUBLIC_GA_ID (the "G-XXXXXXXXXX" measurement ID) at build time
 * to turn it on. When it is not set, nothing loads and track() does nothing.
 *
 * What is sent (see src/components/shared/Analytics.tsx):
 *   page_view            every page, and each registration step (the team page changes its address)
 *   <name>_click         every link and button press, with its label, the section it is in and where it goes
 *   register_step_view, sign_up, team_created, team_joined, begin_checkout, payment_submitted,
 *   event_registered     the registration funnel (sent from the register and team pages)
 * No names, emails, phone numbers, team ids or invite codes are sent: addresses are cleaned first.
 */
export const GA_ID = (process.env.NEXT_PUBLIC_GA_ID || '').trim();
export const GA_ON = /^G-[A-Z0-9]+$/i.test(GA_ID);

type Params = Record<string, string | number | boolean | undefined>;

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

/** Sends one custom event to GA4 (no-op when analytics is off or blocked). */
export function track(name: string, params: Params = {}): void {
  if (!GA_ON || typeof window === 'undefined' || typeof window.gtag !== 'function') return;
  try {
    window.gtag('event', name, params);
  } catch {
    /* never let analytics break the site */
  }
}

/** Sends an event, then runs next() once GA has it (or after 400 ms, or at once when analytics is off). Use before leaving the page. */
export function trackThen(name: string, params: Params, next: () => void): void {
  if (!GA_ON || typeof window === 'undefined' || typeof window.gtag !== 'function') return next();
  let done = false;
  const go = () => {
    if (!done) {
      done = true;
      next();
    }
  };
  setTimeout(go, 400);
  try {
    window.gtag('event', name, { ...params, event_callback: go, transport_type: 'beacon' });
  } catch {
    go();
  }
}
