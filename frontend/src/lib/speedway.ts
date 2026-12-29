'use client';
/**
 * Syntax Speedway, live. One stream per page (GET /api/speedway/live) brings the whole race once, then
 * only what changed. If the stream cannot be kept open, the page asks every 4 seconds and keeps trying.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { call, token } from './api';
import { onUserChange } from './auth';
import { getConfig } from './config';

export type Card = 'boost' | 'double' | 'shield' | 'reverse' | 'freeze' | 'oil' | 'steal';
export interface Race {
  heat: number; /** 0 before the first lap was opened */ round: 0 | 1 | 2; status: 'closed' | 'lobby' | 'running' | 'paused' | 'finished'; minutes: number;
  starts: number; ends: number; paused: number; cut: boolean; shop: boolean; rehearsal: boolean; checkpoints: number;
  /** what each card costs the first time, in coins */
  prices: Record<Card, number>;
  /** a right answer: easy, medium, hard. And what the first cars home get on top */
  points: number[]; bonus: number[];
  /** when the last flash sale (half price) ends */ sale: number;
  /** the Crossroads: the coins each road costs, detours a lap, ms until it opens, ms in the pit after a lost gamble */
  road: { clue: number; detour: number; gamble: number; detours: number; wait: number; pit: number };
  start_coins: number;
}
export interface Car {
  no: number; /** its team opened the page since this round was opened */ here: boolean; /** its pit box: its number, or its place on the final's grid */ box: number;
  name: string; cleared: number; score: number; ok: number; pit: number; frozen: number; rev: number; oil: boolean;
  cards: number; fin: number; r1: number | null; q: boolean | null; dq: boolean; /** gambles lost in this lap */ lost: number;
  /** nobody can freeze it before this */ thaw: number;
  /** where it is on the road: see engine/speedway/circuit.ts */
  run?: [d: number, at: number, nitro: number, end?: number];
  /** slides on oil until then */ slip: number; /** safe from Steal until then */ loot: number; /** no card and no coins to steal */ bare: boolean;
}
export interface FeedItem {
  id: number; at: number; no: number | null; kind: string; card?: Card; target?: number; effect?: 'hit' | 'blocked' | 'bounced';
  cp?: number; points?: number; pos?: number | null; bonus?: number; road?: 'detour' | 'gamble'; via?: 'boost' | 'detour' | 'gamble' | 'lost'; seconds?: number; count?: number; minutes?: number; loot?: number; cards?: number; back?: { card: Card; no: number }[];
}
export const KIND = {
  output: 'Predict the output', bug: 'Find the bug', logic: 'Crack the pattern', puzzle: 'Logic puzzle', numbers: 'Quick maths', picture: 'Picture round',
  computer: 'Inside the computer', network: 'Networks', data: 'Databases', ai: 'How AI works', tech: 'Tech world',
};
export const LEVEL = ['', 'Easy', 'Medium', 'Hard'];
export interface Question {
  id: string; slot: number; /** 1 easy, 2 medium, 3 hard */ level: number; kind: keyof typeof KIND; title: string; prompt: string;
  /** a table as plain text, or an SVG picture */ figure: string; c: string; py: string;
}
export interface Me {
  no: number; coins: number; /** what each card costs this team now */ prices: Record<Card, number>; hand: Card[]; dbl: boolean; played: boolean; /** the last checkpoint was a Boost */ boosted: boolean; last_target: number | null; /** the same team can be hit again from then on */ again: number; /** the next right answer brings no coins */ half: boolean;
  in_round: boolean; shop: boolean; question: Question | null;
  /** the Crossroads of this question: when it opens, the road taken, and what is on offer. `clue` and `choices` only once chosen. */
  cross: { at: number; road: 'detour' | 'gamble' | null; clue: string | null; choices: string[] | null; has_clue: boolean; has_detour: boolean; detours: number } | null;
}
export interface Gate { pass: 'approved' | 'review' | 'none'; team: string | null; registered: boolean; /** the organisers still test the race */ closed: boolean; staff: boolean; admin: boolean }
export interface RaceState {
  view: 'loading' | 'signed-out' | 'gate' | 'in' | 'error';
  error: string;
  gate: Gate | null;
  race: Race | null;
  cars: Car[];
  feed: FeedItem[];
  me: Me | null;
  live: boolean;
}

/** Leaders first: points, then the earlier last correct answer. The server uses the same order. */
export const byPlace = (a: Car, b: Car) => b.score - a.score || (a.ok || Infinity) - (b.ok || Infinity) || a.no - b.no;
/** Cars that belong in this round, also when their team has not come yet; and those that race in it */
export const called = (race: Race, c: Car) => !c.dq && (race.round < 2 || c.q === true);
export const inRound = (race: Race, c: Car) => called(race, c) && c.here;
/** ms left of a flash sale; 0 = the normal prices */
export const saleLeft = (race: Race, now: number) => (race.status === 'running' ? Math.max(0, race.sale - now) : race.status === 'paused' ? Math.max(0, race.sale - race.paused) : 0);
export const halfPrice = (coins: number) => Math.ceil(coins / 2);
export const ROUND_NAME = ['Syntax Speedway', 'Qualifying Lap', 'Grand Final Lap'];

export const clock = (msLeft: number) => {
  const s = Math.max(0, Math.ceil(msLeft / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor(s / 60) % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(s % 60).padStart(2, '0');
};

/**
 * The server's clock, so that GO comes at the same moment on every screen. Of the last messages, the one that
 * travelled fastest is the best guess. It counts on performance.now(): a wrong device clock, or one that is
 * corrected in the middle of the countdown, changes nothing.
 */
const offsets: number[] = [];
function noteNow(now: number) {
  offsets.push(now - performance.now());
  if (offsets.length > 12) offsets.shift();
}
export const serverNow = () => (offsets.length ? performance.now() + Math.max(...offsets) : Date.now());

const START: RaceState = { view: 'loading', error: '', gate: null, race: null, cars: [], feed: [], me: null, live: false };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Msg = any;

function merge(s: RaceState, m: Msg): RaceState {
  const n = { ...s };
  if (m.gate) n.gate = m.gate;
  if (m.race) n.race = m.race;
  if (m.all) {
    n.cars = m.cars;
    n.feed = m.feed;
  } else {
    if (m.cars) {
      const by = new Map(n.cars.map((c) => [c.no, c]));
      (m.cars as Car[]).forEach((c) => by.set(c.no, c));
      n.cars = [...by.values()];
    }
    if (m.feed) n.feed = [...n.feed, ...m.feed].slice(-60);
  }
  if ('me' in m) n.me = m.me;
  if (n.race && (m.all || m.cars)) n.view = 'in';
  return n;
}

export function useRace() {
  const [s, setS] = useState<RaceState>(START);
  const reloadRef = useRef<() => void>(() => {});

  const apply = useCallback((m: Msg) => {
    noteNow(m.now);
    if (Object.keys(m).length > 1) setS((p) => merge(p, m)); // else only the time
  }, []);

  useEffect(() => {
    let off = false;
    let ctl: AbortController | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let user: string | null | undefined;
    let wait = 1000;

    const later = (fn: () => void, t: number) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(fn, t);
    };

    async function ask() {
      if (off || user === undefined) return;
      if (!user) return setS({ ...START, view: 'signed-out' });
      const r = await call<Msg>('/api/speedway/state');
      if (off) return;
      if (!r.ok) {
        if (r.status === 401) return setS({ ...START, view: 'signed-out' });
        setS((p) => (p.view === 'in' ? { ...p, live: false } : { ...p, view: 'error', error: String(r.data.error) }));
        return later(ask, 4000);
      }
      if (!r.data.allowed) {
        noteNow(r.data.now);
        setS({ ...START, view: 'gate', gate: r.data.gate });
        return later(ask, 12000); // a payment approved or a line-up saved meanwhile opens the door by itself
      }
      apply(r.data);
      if (!ctl) listen();
    }

    async function listen() {
      const mine = new AbortController();
      ctl = mine;
      const opened = Date.now();
      let watchdog: ReturnType<typeof setInterval> | null = null;
      try {
        const res = await fetch(getConfig().apiBase + '/api/speedway/live', {
          headers: { Authorization: 'Bearer ' + (await token()), Accept: 'text/event-stream' }, cache: 'no-store', signal: mine.signal,
        });
        if (!res.ok || !res.body) throw new Error('HTTP ' + res.status);
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = '';
        let heard = Date.now();
        // Wi-Fi that dies quietly: the server pings every 20 seconds
        watchdog = setInterval(() => Date.now() - heard > 45000 && mine.abort(), 5000);
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          heard = Date.now();
          buf += dec.decode(value, { stream: true });
          let i;
          while ((i = buf.indexOf('\n\n')) >= 0) {
            const block = buf.slice(0, i);
            buf = buf.slice(i + 2);
            if (!block.startsWith('data: ')) continue;
            apply(JSON.parse(block.slice(6)));
            setS((p) => (p.live ? p : { ...p, live: true }));
          }
        }
      } catch {
        /* lost or refused: asked again below */
      } finally {
        if (watchdog) clearInterval(watchdog);
        if (ctl === mine) ctl = null;
        if (!off) {
          setS((p) => ({ ...p, live: false }));
          wait = Date.now() - opened > 30000 ? 300 : Math.min(wait * 1.7, 8000);
          later(ask, wait + Math.random() * 700); // not the whole room in the same instant
        }
      }
    }

    const back = () => {
      if (document.hidden) return;
      later(ask, 50);
    };
    reloadRef.current = () => later(ask, 0);
    document.addEventListener('visibilitychange', back);
    window.addEventListener('online', back);
    const stop = onUserChange((u) => {
      const id = u ? u.id : null;
      if (id === user) return;
      user = id;
      ctl?.abort();
      ctl = null;
      ask();
    });
    return () => {
      off = true;
      stop();
      ctl?.abort();
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('online', back);
    };
  }, [apply]);

  /** A change by this page: the answer holds the new state, so it shows without waiting for the stream. */
  const send = useCallback(async (path: 'answer' | 'road' | 'card', body: unknown) => {
    const r = await call<Msg>('/api/speedway/' + path, { method: 'POST', body, timeoutMs: 12000 });
    if (r.ok) apply(r.data);
    else if (r.status === 409) reloadRef.current();
    return r;
  }, [apply]);

  return { s, send };
}

/** Re-renders a few times a second, only where a clock is shown. */
export function useNow(every = 250) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(serverNow());
    const first = setTimeout(tick, 0);
    const iv = setInterval(tick, every);
    return () => {
      clearTimeout(first);
      clearInterval(iv);
    };
  }, [every]);
  return now;
}
