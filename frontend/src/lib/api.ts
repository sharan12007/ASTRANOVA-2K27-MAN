/**
 * Calls to the backend (teams, scanner, results, admin) with the Google sign-in token.
 *   call(path, { method, body, auth, timeoutMs }) → { ok, status, data }
 * An expired token is renewed once and the call asked again. On staff pages a sign-in that really
 * ended shows a bar with SIGN IN AGAIN (see SessionBar).
 */
import { getConfig } from './config';
import { getClient } from './auth';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Data = Record<string, any>;
export interface ApiResult<T = Data> {
  ok: boolean;
  status: number;
  data: T;
}
export interface CallOpts {
  method?: string;
  body?: unknown;
  auth?: boolean;
  timeoutMs?: number;
}

export async function token(): Promise<string | null> {
  const c = getClient();
  if (!c) return null;
  const r = await c.auth.getSession();
  return r.data.session ? r.data.session.access_token : null;
}

/** A fresh sign-in token (Supabase swaps it every hour). */
export async function refreshed(): Promise<string | null> {
  const c = getClient();
  if (!c) return null;
  try {
    const r = await c.auth.refreshSession();
    return r.data.session ? r.data.session.access_token : null;
  } catch {
    return null;
  }
}

/* ---- "your sign-in has ended" (staff pages listen to this) ---- */
const endedSubs = new Set<(ended: boolean) => void>();
export function onSessionEnded(cb: (ended: boolean) => void): () => void {
  endedSubs.add(cb);
  return () => endedSubs.delete(cb);
}
export const setEnded = (v: boolean) => endedSubs.forEach((cb) => cb(v));

export async function call<T = Data>(path: string, opts: CallOpts = {}, retried = false): Promise<ApiResult<T>> {
  const base = getConfig().apiBase;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.auth !== false) {
    let t = await token();
    if (!t) t = await refreshed(); // a token lost while the laptop slept: try once to renew it
    if (!t) {
      setEnded(true);
      return { ok: false, status: 401, data: { error: 'please sign in first' } as T };
    }
    headers.Authorization = 'Bearer ' + t;
  }
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), opts.timeoutMs || 20000);
  try {
    const res = await fetch(base + path, {
      method: opts.method || 'GET',
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: ctl.signal,
    });
    let data: Data | null = null;
    try {
      data = await res.json();
    } catch {
      /* not JSON */
    }
    if (!data || typeof data !== 'object') {
      console.warn('[api] no JSON from ' + (base || '(no address)') + path + ' (HTTP ' + res.status + ')');
      data = { error: 'the server is not answering right now (error ' + res.status + '). Please try again in a minute' };
    }
    // An expired token (a tab left open for hours, a laptop asleep): renew it once and ask again.
    if (res.status === 401 && opts.auth !== false && !retried && (await refreshed())) {
      clearTimeout(timer);
      return call<T>(path, opts, true);
    }
    if (res.status === 401 && opts.auth !== false) setEnded(true);
    return { ok: res.ok, status: res.status, data: data as T };
  } catch (err) {
    const abort = (err as Error).name === 'AbortError';
    if (!abort) console.warn('[api] cannot reach ' + (base || '(no address)') + ': network error or blocked origin');
    return {
      ok: false,
      status: 0,
      data: {
        error: abort
          ? 'the server took too long to answer. Please try again'
          : 'cannot reach the server. Check your internet connection and try again',
      } as T,
    };
  } finally {
    clearTimeout(timer);
  }
}

/** A signed-in GET that answers with a file (e.g. a payment screenshot) → object URL, or throws. */
export async function blob(path: string): Promise<string> {
  const t = await token();
  if (!t) throw new Error('please sign in first');
  const res = await fetch(getConfig().apiBase + path, { headers: { Authorization: 'Bearer ' + t } });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return URL.createObjectURL(await res.blob());
}

/**
 * Staff pages stay signed in while open, all day: the token (about an hour) is renewed well before it
 * runs out: every 5 minutes, and when the tab comes back, the window gets focus or the network returns.
 */
export function keepStaffSignedIn(): () => void {
  const RENEW_BEFORE = 20 * 60;
  const tick = async () => {
    const c = getClient();
    if (!c) return;
    try {
      const s = (await c.auth.getSession()).data.session; // renews an expired token by itself
      if (!s) return;
      const left = (s.expires_at || 0) - Math.floor(Date.now() / 1000);
      if (left < RENEW_BEFORE) await refreshed();
      setEnded(false);
    } catch {
      /* offline: tried again on the next tick */
    }
  };
  const vis = () => {
    if (!document.hidden) tick();
  };
  const iv = setInterval(tick, 5 * 60 * 1000);
  document.addEventListener('visibilitychange', vis);
  window.addEventListener('focus', tick);
  window.addEventListener('online', tick);
  tick();
  return () => {
    clearInterval(iv);
    document.removeEventListener('visibilitychange', vis);
    window.removeEventListener('focus', tick);
    window.removeEventListener('online', tick);
  };
}
