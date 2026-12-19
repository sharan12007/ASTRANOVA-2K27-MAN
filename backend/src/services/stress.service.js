/* ==================================================================
   STRESS TEST LOGIN (test environment ONLY).
   Turned on only when STRESS_TEST_SECRET is set. NEVER set it on the
   live site. k6 then acts as signed-in players without Google:
     Authorization: Bearer stress-<n>      → player t<n>@astra.test
     Authorization: Bearer stress-admin    → stress-admin@astra.test (admin)
     X-Stress-Key: <STRESS_TEST_SECRET>    required on every such call
   Real Google sign-ins keep working as usual.
   ================================================================== */
const crypto = require('crypto');
const { HttpError } = require('../utils/errors');

const ADMIN_EMAIL = 'stress-admin@astra.test';
const TOKEN_RE = /^Bearer\s+stress-(admin|\d{1,6})$/;

const secret = () => String(process.env.STRESS_TEST_SECRET || '').trim();
const on = () => secret().length >= 16;
const hash = s => crypto.createHash('sha256').update(String(s)).digest();

// A fixed user id for each test player (same every run).
function idOf(name) {
  const h = crypto.createHash('md5').update('astra-stress-' + name).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

// → a test user, or null when the request is not a stress-test call.
function userFrom(req) {
  if (!on()) return null;
  const m = TOKEN_RE.exec(req.get('authorization') || '');
  if (!m) return null;
  if (!crypto.timingSafeEqual(hash(req.get('x-stress-key') || ''), hash(secret()))) {
    throw new HttpError(401, 'wrong stress test key');
  }
  const name = m[1];
  return { id: idOf(name), email: name === 'admin' ? ADMIN_EMAIL : `t${name}@astra.test`, token: 'stress', stress: true };
}

module.exports = { on, userFrom, ADMIN_EMAIL };
