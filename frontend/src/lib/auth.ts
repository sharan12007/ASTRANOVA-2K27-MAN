/**
 * Google sign-in through Supabase (browser only).
 * Google sends the visitor back to https://astranova2k27.com/profile.html, which must be listed under
 * Supabase → Authentication → URL Configuration → Redirect URLs. The profile page then sends them on
 * to the page that asked for the sign-in, or (for staff accounts) to the scanner / admin page.
 *
 * syntaxspeedway.astranova2k27.com has its own sign-in and comes back to the same page: list
 * https://syntaxspeedway.astranova2k27.com/** there too.
 */
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { getConfig, onRaceSite, siteOrigin } from './config';

let client: SupabaseClient | null | undefined;

/** The shared Supabase client, or null when Supabase is not configured. */
export function getClient(): SupabaseClient | null {
  if (client !== undefined) return client;
  const cfg = getConfig();
  client =
    cfg.supabaseUrl && cfg.supabaseKey
      ? createClient(cfg.supabaseUrl, cfg.supabaseKey, {
          auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
        })
      : null;
  return client;
}

export const isReady = () => !!getClient();

// Kept as /profile.html: it is the address listed in Supabase's Redirect URLs (the server then shows it as /profile).
const profileUrl = () => siteOrigin() + '/profile.html';

/** Only plain pages of this site may be the page to return to after sign-in. */
const safeNext = (p: string | null | undefined) =>
  /^[a-z0-9-]+\.html(\?[A-Za-z0-9_=&%.-]*)?$/.test(String(p || '')) ? String(p) : '';

const store = {
  get: (s: 'localStorage' | 'sessionStorage', k: string) => {
    try {
      return window[s].getItem(k);
    } catch {
      return null;
    }
  },
  set: (s: 'localStorage' | 'sessionStorage', k: string, v: string) => {
    try {
      window[s].setItem(k, v);
    } catch {
      /* private mode */
    }
  },
  del: (s: 'localStorage' | 'sessionStorage', k: string) => {
    try {
      window[s].removeItem(k);
    } catch {
      /* private mode */
    }
  },
};

export async function signIn(next?: string): Promise<void> {
  const c = getClient();
  if (!c) throw new Error('SIGN-IN IS NOT SET UP');
  const n = safeNext(next);
  if (n) store.set('localStorage', 'astra_next', n);
  else store.del('localStorage', 'astra_next');
  const r = await c.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: onRaceSite() ? window.location.origin + window.location.pathname : profileUrl(), queryParams: { prompt: 'select_account' } },
  });
  if (r.error) throw r.error;
}

/** The page to open after sign-in (asked for once), or ''. */
export function takeNext(fromUrl?: string | null): string {
  const n = safeNext(store.get('localStorage', 'astra_next')) || safeNext(fromUrl);
  store.del('localStorage', 'astra_next');
  return n;
}

export async function signOut(): Promise<void> {
  store.del('sessionStorage', 'astra_staff');
  store.del('localStorage', 'astra_next');
  await getClient()?.auth.signOut();
}

export async function getUser(): Promise<User | null> {
  const c = getClient();
  if (!c) return null;
  const r = await c.auth.getSession();
  return r.data.session?.user ?? null;
}

export interface StaffInfo {
  email: string;
  role: 'admin' | 'coordinator' | 'volunteer';
  events?: { id: string; title: string; can_judge?: boolean }[];
}

/** Is this account staff (volunteer / coordinator / admin)? Only a staff answer is cached (10 min). */
export async function staffInfo(): Promise<StaffInfo | null> {
  const c = getClient();
  if (!c) return null;
  const s = (await c.auth.getSession()).data.session;
  if (!s) return null;
  try {
    const cached = JSON.parse(store.get('sessionStorage', 'astra_staff') || 'null');
    if (cached && cached.staff && cached.uid === s.user.id && Date.now() - cached.t < 600000) return cached.staff;
  } catch {
    /* ignore */
  }
  try {
    const res = await fetch(getConfig().apiBase + '/api/staff/me', {
      headers: { Authorization: 'Bearer ' + s.access_token },
    });
    if (!res.ok) return null;
    const staff = (await res.json()) as StaffInfo;
    store.set('sessionStorage', 'astra_staff', JSON.stringify({ uid: s.user.id, t: Date.now(), staff }));
    return staff;
  } catch {
    return null;
  }
}

export const staffHome = (s: StaffInfo) => (s.role === 'admin' ? '/admin' : '/scanner');

/** Tells the site this Google account has signed in (once per tab), so captains can send it team requests. */
let seenFor = '';
function markSeen(user: User | null): void {
  if (!user || seenFor === user.id) return;
  if (store.get('sessionStorage', 'astra_seen') === user.id) {
    seenFor = user.id;
    return;
  }
  seenFor = user.id;
  getClient()
    ?.auth.getSession()
    .then(({ data }) => {
      const s = data.session;
      if (!s) return;
      fetch(getConfig().apiBase + '/api/me/hello', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + s.access_token },
      })
        .then((r) => {
          if (r.ok) store.set('sessionStorage', 'astra_seen', user.id);
          else seenFor = '';
        })
        .catch(() => {
          seenFor = '';
        });
    });
}

/** Calls `cb` now and whenever the visitor signs in or out. Returns an unsubscribe function. */
export function onUserChange(cb: (user: User | null) => void): () => void {
  const c = getClient();
  if (!c) return () => {};
  getUser().then(
    (u) => {
      markSeen(u);
      cb(u);
    },
    () => cb(null),
  );
  const { data } = c.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') store.del('sessionStorage', 'astra_staff');
    // outside the auth callback: supabase-js must not be awaited inside it
    setTimeout(() => {
      markSeen(session?.user ?? null);
      cb(session?.user ?? null);
    }, 0);
  });
  return () => data.subscription.unsubscribe();
}
