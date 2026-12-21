/* ==================================================================
   SHEET PUSH — the Google Sheet updates seconds after a payment is
   approved or rejected, instead of waiting for its time trigger.

   The database announces every committed change (channel astra_live,
   read by live.service). When a change touches what the sheet shows
   (registrations, payments, orders, teams, entries), this waits a few
   seconds for related changes to settle, then calls the Apps Script web
   app (doPost in sheet/site-sync.gs), which runs pullDecisions at once:
   Payment status, the EV · tabs and SITE PAYMENTS.

   Set SHEET_WEBHOOK_URL (the web app's /exec address) to turn it on.
   The sheet checks FORM_SECRET (its SITE_SECRET) in the request body,
   because a web app cannot read request headers. Without the variable,
   or if the call fails, the sheet's own time trigger still catches up.
   ================================================================== */
const env = require('../config/env');
const { fetchWithTimeout } = require('../utils/http');

const WATCH = new Set(['registrations', 'payments', 'orders', 'teams', 'team_people', 'entries', 'entry_members', 'team_pass_qr']);
const SETTLE_MS = 3000;          // changes inside this window go out as one call
const TIMEOUT_MS = 5 * 60 * 1000; // the sheet answers after it has rewritten its tabs

const url = () => String(process.env.SHEET_WEBHOOK_URL || '').trim();

let timer = null;
let running = false;
let again = false;

// Called for every change the database announces.
function noteChanged(table) {
  if (!WATCH.has(table) || !url() || !env.formSecret()) return;
  if (running) { again = true; return; }
  if (!timer) timer = setTimeout(push, SETTLE_MS);
}

async function push() {
  timer = null;
  running = true;
  again = false;
  try {
    const res = await fetchWithTimeout(url(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: env.formSecret(), action: 'sync' }),
      redirect: 'follow'
    }, TIMEOUT_MS);
    const text = (await res.text()).slice(0, 200);
    if (!res.ok || !/"ok"\s*:\s*true/.test(text)) console.warn('[sheet] push answered', res.status, text.replace(/\s+/g, ' '));
  } catch (err) {
    console.warn('[sheet] push failed (the sheet trigger will catch up):', err.message);
  } finally {
    running = false;
    // changes that came in while the sheet was busy: one more run (its own writes, like a saved
    // screenshot link, cause at most this one extra run)
    if (again && !timer) timer = setTimeout(push, SETTLE_MS);
  }
}

module.exports = { noteChanged };
