/* ==================================================================
   Who is calling? The browser sends its Supabase (Google sign-in)
   access token as "Authorization: Bearer <token>". We ask Supabase
   who that is, and read their saved profile (name, college, phone)
   with the same token. Only the public publishable key is used here;
   Row Level Security lets each user read only their own profile.
   ================================================================== */
const crypto = require('crypto');
const env = require('../config/env');
const stress = require('./stress.service');
const { HttpError } = require('../utils/errors');
const { fetchWithTimeout } = require('../utils/http');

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

// Sign-ins already checked with Supabase are remembered for 60 seconds, so busy
// pages (and event day) do not ask Supabase on every single request.
const seen = new Map(); // sha256(token) → { user, until }
const SEEN_MS = 60 * 1000;
const SEEN_MAX = 50000;

// → { id, email, token }   or throws 401
async function requireUser(req) {
  const test = stress.userFrom(req);
  if (test) return test;
  const m = /^Bearer\s+([A-Za-z0-9._-]{20,4096})$/.exec(req.get('authorization') || '');
  if (!m) throw new HttpError(401, 'please sign in first');
  const token = m[1];
  const k = crypto.createHash('sha256').update(token).digest('base64');
  const hit = seen.get(k);
  if (hit && hit.until > Date.now()) return { ...hit.user, token };
  const res = await supabaseGet('/auth/v1/user', token);
  if (res.status === 401 || res.status === 403) throw new HttpError(401, 'your sign-in has expired, please sign in again');
  if (!res.ok) {
    console.error('[auth] supabase /user answered', res.status);
    throw new HttpError(503, 'sign-in service unavailable, please try again');
  }
  const u = await res.json().catch(() => null);
  if (!u || !UUID_RE.test(String(u.id || '')) || !u.email) throw new HttpError(401, 'please sign in first');
  const user = { id: String(u.id).toLowerCase(), email: String(u.email).trim().toLowerCase() };
  if (seen.size >= SEEN_MAX) seen.clear();
  seen.set(k, { user, until: Date.now() + SEEN_MS });
  return { ...user, token };
}

// → { full_name, college, phone }   or null if the profile was never saved
async function getProfile(user) {
  if (user.stress) return { full_name: 'Stress ' + user.email.split('@')[0], college: 'Stress Test College', phone: '9000000000' };
  const q = `/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=full_name,college,phone`;
  const res = await supabaseGet(q, user.token);
  if (!res.ok) {
    console.error('[auth] supabase profiles answered', res.status);
    throw new HttpError(503, 'could not read your profile, please try again');
  }
  const rows = await res.json().catch(() => []);
  const p = Array.isArray(rows) && rows[0];
  if (!p || !p.full_name || !p.college || !p.phone) return null;
  return { full_name: String(p.full_name), college: String(p.college), phone: String(p.phone) };
}

module.exports = { requireUser, getProfile };
