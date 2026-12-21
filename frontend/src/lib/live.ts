'use client';
/**
 * Live updates: one connection per tab to the backend's GET /api/live (Server-Sent Events, read with
 * fetch so the sign-in token can go in a header). The backend says which tables changed; each part of
 * the page that shows them loads its data again, so nobody has to refresh.
 *
 * If the connection cannot be made (offline, server busy), the page checks by itself every 30 seconds
 * and reconnects in the background. When the tab comes back to the front, everything loads once more.
 *
 *   useLive(['payments', 'orders'], reload)   reload() runs ~0.3 s after a matching change
 *   useLive(null, reload)                     any change
 */
import { useEffect, useRef } from 'react';
import { getConfig } from './config';
import { onUserChange } from './auth';
import { token } from './api';

export interface LiveMsg {
  /** changed tables; '*' = load everything again (reconnected, tab back in front, fallback check) */
  t: string[];
  /** staff only: the teams that changed */
  teams?: string[];
}
type Sub = (m: LiveMsg) => void;

const ALL: LiveMsg = { t: ['*'] };
const POLL_MS = 30 * 1000;

const subs = new Set<Sub>();
let ctl: AbortController | null = null;
let connected = false;
let everConnected = false;
let retryMs = 1500;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let userKey: string | null = null; // the signed-in user this connection belongs to ('' = nobody)
let stopUser: (() => void) | null = null;
let wired = false;

const emit = (m: LiveMsg) => subs.forEach((cb) => cb(m));

function startPoll() {
  if (!pollTimer) pollTimer = setInterval(() => !document.hidden && emit(ALL), POLL_MS);
}
function stopPoll() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
}

function scheduleRetry() {
  if (retryTimer || !subs.size) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    connect();
  }, retryMs);
  retryMs = Math.min(retryMs * 2, 60000);
}

async function connect() {
  if (ctl || !subs.size) return;
  const mine = new AbortController();
  ctl = mine;
  const openedAt = Date.now();
  try {
    const t = userKey ? await token() : null;
    const res = await fetch(getConfig().apiBase + '/api/live', {
      headers: t ? { Authorization: 'Bearer ' + t, Accept: 'text/event-stream' } : { Accept: 'text/event-stream' },
      cache: 'no-store',
      signal: mine.signal,
    });
    if (!res.ok || !res.body) throw new Error('HTTP ' + res.status);
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const block = buf.slice(0, i);
        buf = buf.slice(i + 2);
        const data = block
          .split('\n')
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.slice(5).trim())
          .join('\n');
        if (!data) continue;
        let m: (LiveMsg & { ready?: boolean }) | null = null;
        try {
          m = JSON.parse(data);
        } catch {
          continue;
        }
        if (!m) continue;
        if (m.ready) {
          connected = true;
          stopPoll();
          // changes may have happened while we were not connected
          if (everConnected) emit(ALL);
          everConnected = true;
          continue;
        }
        if (Array.isArray(m.t)) emit(m);
      }
    }
  } catch {
    /* network error, server busy or aborted: handled below */
  } finally {
    const aborted = mine.signal.aborted;
    if (ctl === mine) ctl = null;
    connected = false;
    if (!aborted && subs.size) {
      startPoll();
      // a long, healthy connection that the server closed on schedule: reconnect at once
      if (Date.now() - openedAt > 60000) retryMs = 500;
      scheduleRetry();
    }
  }
}

function reconnect() {
  ctl?.abort();
  ctl = null;
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  retryMs = 1500;
  connect();
}

function onVisible() {
  if (document.hidden) return;
  emit(ALL); // the tab was in the background: phones pause it, so load once more
  if (!connected && !ctl) reconnect();
}
function onOnline() {
  emit(ALL);
  if (!connected) reconnect();
}

function wire() {
  if (wired) return;
  wired = true;
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('online', onOnline);
  stopUser = onUserChange((u) => {
    const key = u ? u.id : '';
    if (key === userKey) return;
    const first = userKey === null;
    userKey = key;
    if (!first) emit(ALL);
    reconnect();
  });
  // Supabase not set up: onUserChange never answers
  setTimeout(() => {
    if (userKey === null) {
      userKey = '';
      connect();
    }
  }, 1500);
}

function unwire() {
  wired = false;
  document.removeEventListener('visibilitychange', onVisible);
  window.removeEventListener('online', onOnline);
  stopUser?.();
  stopUser = null;
  userKey = null;
  ctl?.abort();
  ctl = null;
  stopPoll();
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
}

export function subscribe(cb: Sub): () => void {
  subs.add(cb);
  wire();
  if (userKey !== null) connect();
  return () => {
    subs.delete(cb);
    if (!subs.size) unwire();
  };
}

/**
 * Runs `reload` shortly after a change to one of `tables` (null = any table). `match` can narrow it
 * further (e.g. the scanner only cares about the team on screen). Reloads never overlap: a change that
 * arrives while one runs is loaded right after it.
 */
export function useLive(
  tables: string[] | null,
  reload: () => unknown,
  match?: (m: LiveMsg) => boolean,
  enabled = true,
) {
  const reloadRef = useRef(reload);
  const matchRef = useRef(match);
  useEffect(() => {
    reloadRef.current = reload;
    matchRef.current = match;
  });
  const key = tables ? tables.join(',') : '';
  useEffect(() => {
    if (!enabled) return;
    const want = key ? new Set(key.split(',')) : null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let running = false;
    let again = false;
    const run = async () => {
      timer = null;
      if (running) {
        again = true;
        return;
      }
      running = true;
      try {
        await reloadRef.current();
      } catch {
        /* the part shows its own error */
      } finally {
        running = false;
        if (again) {
          again = false;
          timer = setTimeout(run, 300);
        }
      }
    };
    const unsub = subscribe((m) => {
      const any = m.t.includes('*');
      if (!any && want && !m.t.some((t) => want.has(t))) return;
      if (!any && matchRef.current && !matchRef.current(m)) return;
      if (!timer) timer = setTimeout(run, 300);
    });
    return () => {
      unsub();
      if (timer) clearTimeout(timer);
    };
  }, [key, enabled]);
}
