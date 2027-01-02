'use client';
/**
 * The offer that runs now, if any (backend/src/services/pricing.js). The server decides whether it runs and what
 * each pass costs; the site only shows it. The built pages hold the ORIGINAL prices (content/passes.ts),
 * so an expired offer price can never stay in a saved page or a search result. When the offer ends, open
 * pages go back to the original prices by themselves.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { getConfig } from './config';
import { rupees, dateTime } from './ui';
import { passById } from '@/content/passes';

/** As the API sends it: `offer` in GET /api/passes and in the team page's answer. null = no offer now. */
export interface OfferInfo {
  label: string;
  /** rupees less per pass and person */
  off: number;
  /** the passes it covers (ids); null = every pass */
  passes: string[] | null;
  ends_at: string;
  ends_in_ms: number;
  /** the end by this device's clock (set by takeOffer) */
  until?: number;
}
export interface OfferState {
  offer: OfferInfo | null;
  /** pass id → price now and original price */
  prices: Record<string, { now: number; list: number }>;
}
interface ApiPass {
  id: string;
  amount: string;
  list_amount?: string;
}

const NONE: OfferState = { offer: null, prices: {} };
let state = NONE;
let asked = false;
let timer: ReturnType<typeof setTimeout> | null = null;
const subs = new Set<() => void>();
const set = (s: OfferState) => {
  state = s;
  subs.forEach((cb) => cb());
};

/** "24 Dec, 11:59 pm": the last minute of the offer (it ends as the next minute begins). */
export const offerEnds = (o: OfferInfo) => dateTime(new Date(o.ends_at).getTime() - 1000);

/** Takes in an answer of GET /api/passes. */
export function takeOffer(d: { offer?: OfferInfo | null; passes?: ApiPass[] } | null) {
  if (!d || !Array.isArray(d.passes)) return;
  asked = true;
  if (timer) clearTimeout(timer);
  timer = null;
  const o = d.offer;
  if (!o || !(o.ends_in_ms > 0)) return set(NONE);
  const prices: OfferState['prices'] = {};
  d.passes.forEach((p) => {
    prices[p.id] = { now: Number(p.amount), list: Number(p.list_amount ?? p.amount) };
  });
  set({ offer: { ...o, until: Date.now() + o.ends_in_ms }, prices });
  // counted by the server's clock, not the visitor's
  timer = setTimeout(() => set(NONE), Math.min(o.ends_in_ms, 2 ** 31 - 1));
}

export async function loadOffer() {
  if (asked) return;
  asked = true;
  try {
    const r = await fetch(getConfig().apiBase + '/api/passes');
    if (r.ok) takeOffer(await r.json());
    else asked = false;
  } catch {
    asked = false; // the original prices stay on show
  }
}

export const getOffer = () => state;

export function useOffer(): OfferState {
  const s = useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    getOffer,
    () => NONE,
  );
  useEffect(() => {
    loadOffer();
  }, []);
  return s;
}

/** A pass's prices as text; `was` is '' when no offer runs. */
export function passPrice(id: string, s: OfferState = state): { now: string; was: string } {
  const p = s.offer ? s.prices[id] : null;
  if (!p || p.now >= p.list) return { now: passById(id)?.price || '', was: '' };
  return { now: rupees(p.now), was: rupees(p.list) };
}
