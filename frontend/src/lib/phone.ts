/**
 * Phone numbers are exactly 10 digits (Indian mobile, no country code).
 * `typePhone` runs on every keystroke and paste: digits only, never more than 10.
 * An old saved value such as "+91 98765 43210" becomes "9876543210".
 */
export const PHONE_DIGITS = 10;

export function typePhone(v: string): string {
  let d = String(v || '').replace(/\D/g, '');
  // a pasted "+91 98765 43210" or "098765 43210": drop the country code / leading 0
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return d.slice(0, PHONE_DIGITS);
}

export const isPhone = (v: string) => /^\d{10}$/.test(v);
