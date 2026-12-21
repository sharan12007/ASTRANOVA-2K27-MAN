/** Small text helpers shared by the passes, team, scanner, results and admin pages (India time). */
const IST = { timeZone: 'Asia/Kolkata' } as const;
type When = string | number | Date | null | undefined;

export const time = (ts: When) =>
  ts ? new Date(ts).toLocaleTimeString('en-IN', { ...IST, hour: 'numeric', minute: '2-digit' }) : '';
export const dateTime = (ts: When) =>
  ts
    ? new Date(ts).toLocaleString('en-IN', { ...IST, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
    : '';
export const day = (ts: When) => (ts ? new Date(ts).toLocaleDateString('en-IN', { ...IST, day: 'numeric', month: 'short' }) : '');
export const rupees = (a: unknown) => {
  const n = Number(a);
  return (
    '₹' +
    n.toLocaleString(
      'en-IN',
      Number.isInteger(n) ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 },
    )
  );
};
export const upper = (s: unknown) => String(s || 'Something went wrong').toUpperCase();

/** A status line under a form: '' hides it. */
export interface Msg {
  text: string;
  kind?: '' | 'ok' | 'err';
}
export const NO_MSG: Msg = { text: '' };

export function buzz(ok: boolean) {
  try {
    if (navigator.vibrate) navigator.vibrate(ok ? 80 : [60, 60, 60]);
  } catch {
    /* no vibration */
  }
}

export const storeGet = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
export const storeSet = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* private mode */
  }
};

export const isHttp = (u: unknown) => /^https?:\/\//i.test(String(u || ''));
