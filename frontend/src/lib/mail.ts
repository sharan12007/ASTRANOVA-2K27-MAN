/**
 * Email links that work everywhere: the link itself is a Gmail compose page (opens in a new tab on
 * computers, and works inside previews that block mailto:), and on phones a tiny script swaps it to
 * the mailto: link so the phone's mail app (Gmail on most phones) opens instead. See PHONE_MAIL.
 */
const q = (o: Record<string, string>) =>
  Object.entries(o)
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');

export function mailLinks(to: string, subject = '', body = '') {
  return {
    gmail: `https://mail.google.com/mail/?${q({ view: 'cm', fs: '1', to, su: subject, body })}`,
    mailto: `mailto:${to}${subject || body ? `?${q({ subject, body })}` : ''}`,
  };
}

/** Props for an <a> that opens a ready email (Gmail on computers, the mail app on phones). */
export function mailAnchor(to: string, subject = '', body = '') {
  const l = mailLinks(to, subject, body);
  return { href: l.gmail, 'data-mailto': l.mailto, target: '_blank', rel: 'noopener' } as const;
}

/** Inline script for every page: on phones, email links open the mail app instead of Gmail web. */
export const PHONE_MAIL = `addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[data-mailto]');if(!a)return;if(matchMedia('(pointer: coarse)').matches||/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)){a.href=a.getAttribute('data-mailto');a.removeAttribute('target')}},true);`;
