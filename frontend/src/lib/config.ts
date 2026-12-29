/**
 * Frontend config: Supabase (Google sign-in, player profiles), the backend API and the
 * site's one web address.
 *
 * Set these in `.env.local` (or your host's environment) — they are baked in at build time:
 *   NEXT_PUBLIC_SUPABASE_URL    Supabase project URL
 *   NEXT_PUBLIC_SUPABASE_KEY    Supabase PUBLISHABLE key (safe in the browser; Row Level Security protects the data)
 *   NEXT_PUBLIC_API_BASE        the backend (registrations, teams, QR, staff)
 *   NEXT_PUBLIC_SITE_URL        this website's one address, e.g. https://astranova2k27.com
 *   NEXT_PUBLIC_GA_ID           Google Analytics 4 measurement ID (G-XXXXXXXXXX); unset = no analytics (src/lib/analytics.ts)
 * Never put the sb_secret_… key here.
 */
const DEFAULT_SUPABASE_URL = 'https://nasvvqpfdhkjzovettlv.supabase.co';
const DEFAULT_SUPABASE_KEY = 'sb_publishable_y04IyRa4G5uK9K2YIdtqKg_b0X2knnD';
const DEFAULT_API_BASE = 'https://lucky-vibrancy-production-d01a0fc2.up.railway.app';

/** The website lives at ONE address: a Google sign-in belongs to one address (NEXT_PUBLIC_SITE_URL, set at build time). */
/** An address typed without https:// still works (e.g. "my-api.up.railway.app"). */
const asUrl = (v: string | undefined) => {
  const s = String(v || '').trim().replace(/\/+$/, '');
  return !s || /^https?:\/\//i.test(s) ? s : 'https://' + s;
};
export const SITE_ORIGIN = asUrl(process.env.NEXT_PUBLIC_SITE_URL) || 'https://astranova2k27.com';

export interface AstraConfig {
  supabaseUrl: string;
  supabaseKey: string;
  apiBase: string;
}

const isLocal = () =>
  typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);

export function getConfig(): AstraConfig {
  return {
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL,
    supabaseKey: process.env.NEXT_PUBLIC_SUPABASE_KEY || DEFAULT_SUPABASE_KEY,
    apiBase: asUrl(process.env.NEXT_PUBLIC_API_BASE) || (isLocal() ? 'http://localhost:4000' : DEFAULT_API_BASE),
  };
}

/** Where Google sends people back to after sign-in. */
// The address the visitor is on: sign-in comes back to the same site (Railway address or custom domain).
export const siteOrigin = () => (typeof window !== 'undefined' ? window.location.origin : SITE_ORIGIN);

/** Syntax Speedway has an address of its own (server.mjs) */
export const onRaceSite = () => typeof window !== 'undefined' && window.location.hostname.startsWith('syntaxspeedway.');

/** Hackathon Round 1 submission site (its own service). Shown only to Hackathon Pass teams. */
export const HACKATHON_URL =
  asUrl(process.env.NEXT_PUBLIC_HACKATHON_URL) || 'https://astrahack-27-master-production.up.railway.app';
