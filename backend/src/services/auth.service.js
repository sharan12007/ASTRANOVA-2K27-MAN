/* ==================================================================
   Who is calling? The browser sends its Supabase (Google sign-in)
   access token as "Authorization: Bearer <token>". We ask Supabase
   who that is, and read their saved profile (name, college, phone)
   with the same token. Only the public publishable key is used here;
   Row Level Security lets each user read only their own profile.
   ================================================================== */
const env = require('../config/env');
const { HttpError } = require('../utils/errors');
const { fetchWithTimeout } = require('../utils/http');
const cache = require('./cache');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function supabaseGet(path, token) {
  try {
    return await fetchWithTimeout(env.supabaseUrl() + path, {
      headers: { apikey: env.supabaseKey(), Authorization: `Bearer ${token}`, Accept: 'application/json' }
    }, 8000);
  } catch (err) {
    console.error('[auth] supabase unreachable:', err.name === 'AbortError' ? 'timeout' : err.message);
    throw new HttpError(503, 'sign-in service unavailable, please try again');
  }
}

// Tokens Supabase has confirmed are remembered for a short while, so a page that makes
// several API calls asks Supabase once instead of on every call. Never past the token's own expiry.
// In this server's memory for a minute, and in Redis (shared by every server) for 5 minutes,
// stored under a hash of the token, never the token itself.
const USER_CACHE_MS = 60 * 1000;
const REDIS_USER_MS = 5 * 60 * 1000;
const USER_CACHE_MAX = 5000;
const userCache = new Map(); // token → { user, until }

function tokenExpiry(token) {
  try {
    const body = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    return Number(body.exp) > 0 ? Number(body.exp) * 1000 : 0;
  } catch (e) {
    return 0;
  }
}

function cachedUser(token) {
  const hit = userCache.get(token);
  if (!hit) return null;
  if (Date.now() >= hit.until) { userCache.delete(token); return null; }
  return hit.user;
}

function rememberUser(token, user) {
  const exp = tokenExpiry(token);
  const until = Math.min(Date.now() + USER_CACHE_MS, exp || 0);
  if (until <= Date.now()) return;
  if (userCache.size >= USER_CACHE_MAX) {
    const now = Date.now();
    for (const [k, v] of userCache) if (v.until <= now) userCache.delete(k);
    while (userCache.size >= USER_CACHE_MAX) userCache.delete(userCache.keys().next().value);
  }
  userCache.set(token, { user, until });
}

// → { id, email, token }   or throws 401
async function requireUser(req) {
  const m = /^Bearer\s+([A-Za-z0-9._-]{20,4096})$/.exec(req.get('authorization') || '');
  if (!m) throw new HttpError(401, 'please sign in first');
  const token = m[1];
  const known = cachedUser(token);
  if (known) return { ...known, token };
  const tokenKey = 'tok:' + cache.hash(token);
  const shared = await cache.getJson(tokenKey);
  if (shared && UUID_RE.test(String(shared.id || '')) && shared.email && Date.now() < tokenExpiry(token)) {
    rememberUser(token, shared);
    return { id: shared.id, email: shared.email, token };
  }
  const res = await supabaseGet('/auth/v1/user', token);
  if (res.status === 401 || res.status === 403) throw new HttpError(401, 'your sign-in has expired, please sign in again');
  if (!res.ok) {
    console.error('[auth] supabase /user answered', res.status);
    throw new HttpError(503, 'sign-in service unavailable, please try again');
  }
  const u = await res.json().catch(() => null);
  if (!u || !UUID_RE.test(String(u.id || '')) || !u.email) throw new HttpError(401, 'please sign in first');
  const user = { id: String(u.id).toLowerCase(), email: String(u.email).trim().toLowerCase() };
  rememberUser(token, user);
  const exp = tokenExpiry(token);
  if (exp) await cache.setJson(tokenKey, user, Math.min(REDIS_USER_MS, exp - Date.now()));
  return { ...user, token };
}

// → { full_name, college, phone }   or null if the profile was never saved
async function getProfile(user) {
  const q = `/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=full_name,college,phone`;
  const res = await supabaseGet(q, user.token);
  if (!res.ok) {
    console.error('[auth] supabase profiles answered', res.status);
    throw new HttpError(503, 'could not read your profile, please try again');
  }
  const rows = await res.json().catch(() => []);
  const p = Array.isArray(rows) && rows[0];
  if (!p || !p.full_name || !p.college || !p.phone) return null;
  const phone = tenDigitPhone(p.phone);
  if (!phone) return null; // not 10 digits: the player must fix their profile first
  return { full_name: String(p.full_name), college: String(p.college), phone };
}

// Phone numbers are exactly 10 digits. An older saved "+91 98765 43210" is read as "9876543210".
// Anything else → '' (not valid).
function tenDigitPhone(v) {
  let d = String(v || '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^\d{10}$/.test(d) ? d : '';
}

module.exports = { requireUser, getProfile, tenDigitPhone };
