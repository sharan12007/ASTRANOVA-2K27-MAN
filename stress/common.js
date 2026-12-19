// Shared settings for every k6 script. Values come from -e NAME=value on the command line.
import http from 'k6/http';

const trim = s => String(s || '').trim().replace(/\/+$/, '');
export const WEB = trim(__ENV.WEB);    // test website, e.g. https://pretty-reverence-production-xxxx.up.railway.app
export const API = trim(__ENV.API);    // test backend
export const HACK = trim(__ENV.HACK);  // test hackathon site
export const KEY = __ENV.STRESS_KEY || '';          // = STRESS_TEST_SECRET on the test services (never in a file)
export const FORM_SECRET = __ENV.FORM_SECRET || ''; // = FORM_SECRET on the test backend (never in a file)
export const USERS = Number(__ENV.USERS || 5000);   // players (4 per team)
export const TEAMS = Math.ceil(USERS / 4);

export function need(names) {
  const vals = { WEB, API, HACK, STRESS_KEY: KEY, FORM_SECRET };
  const missing = names.filter(n => !vals[n]);
  if (missing.length) throw new Error('missing -e ' + missing.join(', -e ') + ' (see stress/README.md)');
  for (const n of ['WEB', 'API', 'HACK']) {
    if (names.includes(n) && /astranova2k27\.com|lucky-vibrancy|ideal-playfulness/.test(vals[n])) {
      throw new Error(n + ' looks like the LIVE site. Use the test environment addresses only.');
    }
  }
}

// Test player n (1..USERS) = t<n>@astra.test; 'admin' = stress-admin@astra.test
export const as = (n, extra) => ({
  headers: { Authorization: 'Bearer stress-' + n, 'X-Stress-Key': KEY, 'Content-Type': 'application/json' },
  ...(extra || {})
});
export const json = (r) => { try { return r.json(); } catch (e) { return null; } };
export const pause = (a, b) => a + Math.random() * (b - a);

// Default load: up to USERS over RAMP, hold for HOLD, then down. Override with -e RAMP=5m -e HOLD=5m
export function stages(target) {
  return [
    { duration: __ENV.RAMP || '10m', target },
    { duration: __ENV.HOLD || '10m', target },
    { duration: __ENV.DOWN || '2m', target: 0 }
  ];
}

// Pass: 95% of requests under 1 s, fewer than 1% failed. Override with -e P95=800
export const thresholds = {
  http_req_failed: ['rate<0.01'],
  http_req_duration: [`p(95)<${Number(__ENV.P95 || 1000)}`]
};

// The pass rules, plus one line per request name so the report shows each request on its own.
export function rulesFor(names, extra) {
  const t = { ...thresholds };
  names.forEach(n => { t[`http_req_duration{name:${n}}`] = [`p(95)<${Number(__ENV.P95 || 1000)}`]; });
  return { ...t, ...(extra || {}) };
}

export { http };
