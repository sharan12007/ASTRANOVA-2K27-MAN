/* ==================================================================
   LIVE UPDATES — open pages hear about changes the moment they are saved.

   The database announces every committed change to a team, payment, entry,
   check-in, result or setting on channel `astra_live` (migration 14:
   { t: table, team, emails }). One listening connection per server reads
   them, groups them for a moment and sends each open page a short
   "something changed" message over GET /api/live (Server-Sent Events):

     data: {"t":["payments","orders"],"teams":["AN27TM-…"]}

   The page then loads its data again. No data travels on this channel:
   only which tables changed (and, for staff, which teams), so every page
   still reads through the normal, checked API routes.

   Who hears what:
     staff (volunteer, coordinator, admin)  every change
     a signed-in player                     changes to their own teams, to
                                            requests sent to their email, and
                                            public settings (passes, rounds…)
     not signed in                          public settings only
   ================================================================== */
const env = require('../config/env');
const db = require('../db');
const auth = require('./auth.service');
const staffSvc = require('./staff.service');
const cache = require('./cache');
const sheetPush = require('./sheetpush.service');

const speedway = () => require('./speedway.service'); // loaded on first use
const CHANNEL = 'astra_live';
const FLUSH_MS = 250;             // changes inside this window go out as one message
const PING_MS = 20 * 1000;        // keeps proxies from closing a quiet connection
const MAX_AGE_MS = 25 * 60 * 1000; // the page reconnects with a fresh sign-in token
const MAX_CLIENTS = Math.max(Number(process.env.LIVE_MAX_CLIENTS) || 6000, 100);

// Changes every page may hear about (prices, rounds published, UPI id, the arcade board).
const PUBLIC = new Set(['app_settings', 'pass_types', 'events', 'pass_events', 'event_rounds', 'arcade_scores']);
// Only for staff pages (the hackathon switches; the hackathon site reads them itself).
const STAFF_ONLY = new Set(['hackathon_state', 'hackathon_statements', 'hackathon_winners']);

const clients = new Set(); // { res, email, uid, staff, teams:Set, ready:Promise }
let listener = null;
let starting = null;
let queue = [];
let flushTimer = null;
let retryMs = 1000;

/* ---------------- the listening connection ---------------- */

function start() {
  if (listener || starting || !env.databaseUrl()) return;
  starting = (async () => {
    let Client;
    try { ({ Client } = require('pg')); } catch (e) { return; }
    const c = new Client(db.connectionOptions());
    c.on('notification', msg => {
      if (msg.channel !== CHANNEL) return;
      let n;
      try { n = JSON.parse(msg.payload); } catch (e) { return; }
      if (n && n.t === 'speedway') return speedway().changed(); // the race has its own stream
      queue.push(n);
      noteChanged(n && n.t);
      sheetPush.noteChanged(n && n.t); // the Google Sheet updates within seconds
      if (!flushTimer) flushTimer = setTimeout(flush, FLUSH_MS);
    });
    const lost = err => {
      if (listener !== c) return;
      listener = null;
      console.warn('[live] database listener lost:', (err && err.message) || 'closed', '· reconnecting');
      try { c.end(); } catch (e) { /* already closed */ }
      // pages missed changes while it was down: tell them all to load again (and drop cached answers)
      broadcastAll();
      speedway().changed();
      cache.bump(['*']);
      setTimeout(start, retryMs);
      retryMs = Math.min(retryMs * 2, 30000);
    };
    c.on('error', lost);
    c.on('end', () => lost(null));
    try {
      await db.ensureSchema(); // the trigger comes with migration 14
      await c.connect();
      await c.query('LISTEN ' + CHANNEL);
      listener = c;
      retryMs = 1000;
      console.log('[live] listening for changes');
    } catch (err) {
      console.warn('[live] could not listen yet:', err.message);
      try { c.end(); } catch (e) { /* ignore */ }
      setTimeout(start, retryMs);
      retryMs = Math.min(retryMs * 2, 30000);
    }
  })().finally(() => { starting = null; });
}

/* ---------------- Redis: a change saved anywhere drops the cached answers that read it ---------------- */
// (writes through this API already did this before answering; this also catches the hackathon site
// and any other program writing to the same database)
let changed = new Set();
function noteChanged(t) {
  if (typeof t !== 'string') return;
  if (!changed.size) setImmediate(() => { const s = changed; changed = new Set(); cache.bump(s); });
  changed.add(t);
}

/* ---------------- sending ---------------- */

function send(cl, obj) {
  try { cl.res.write('data: ' + JSON.stringify(obj) + '\n\n'); } catch (e) { /* closed */ }
}

function broadcastAll() {
  for (const cl of clients) send(cl, { t: ['*'] });
}

async function flush() {
  flushTimer = null;
  const batch = queue;
  queue = [];
  if (!batch.length || !clients.size) return;

  const tables = new Set(), teams = new Set(), emails = new Set(), pub = new Set();
  for (const n of batch) {
    if (!n || typeof n.t !== 'string') continue;
    tables.add(n.t);
    if (PUBLIC.has(n.t)) pub.add(n.t);
    if (n.team) teams.add(n.team);
    if (Array.isArray(n.emails)) n.emails.forEach(e => { if (e) emails.add(String(e).toLowerCase()); });
  }
  const staffMsg = { t: [...tables], teams: [...teams] };

  for (const cl of clients) {
    if (cl.staff) { send(cl, staffMsg); continue; }
    const t = new Set(pub);
    let mine = false;
    if (cl.email) {
      // a request to my email, or my team list changed: read my teams again first
      if (emails.has(cl.email)) { await refreshTeams(cl); mine = true; }
      for (const n of batch) {
        if (!n || STAFF_ONLY.has(n.t)) continue;
        if ((n.team && cl.teams.has(n.team)) || (mine && Array.isArray(n.emails) && n.emails.includes(cl.email))) t.add(n.t);
      }
    }
    if (t.size) send(cl, { t: [...t] });
  }
}

async function refreshTeams(cl) {
  try {
    const rows = await cache.wrap('live_teams', [cl.email, cl.uid], async () => (await db.query(
      'select distinct team_id from team_people where email = $1 or user_id = $2::uuid', [cl.email, cl.uid])).rows);
    cl.teams = new Set(rows.map(r => r.team_id));
  } catch (e) { /* keep the old list */ }
}

/* ---------------- GET /api/live ---------------- */

async function stream(req, res) {
  start();
  if (clients.size >= MAX_CLIENTS) {
    // the page falls back to checking every 30 seconds
    return res.status(503).json({ error: 'live updates are busy, the page checks by itself instead' });
  }
  const cl = { res, email: '', uid: null, staff: false, teams: new Set() };
  if (req.get('authorization')) {
    try {
      const user = await auth.requireUser(req);
      cl.email = user.email;
      cl.uid = user.id;
      cl.staff = !!(await staffSvc.staffOf(user.email));
      if (!cl.staff) await refreshTeams(cl);
    } catch (err) {
      return res.status(err.status || 401).json({ error: err.message || 'please sign in first' });
    }
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no' // no buffering in proxies
  });
  res.write('retry: 3000\n');
  send(cl, { ready: true, staff: cl.staff });
  clients.add(cl);

  const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch (e) { /* closed */ } }, PING_MS);
  const age = setTimeout(() => { try { res.end(); } catch (e) { /* closed */ } }, MAX_AGE_MS);
  const done = () => { clearInterval(ping); clearTimeout(age); clients.delete(cl); };
  req.on('close', done);
  res.on('error', done);
}

module.exports = { start, stream, clientCount: () => clients.size };
