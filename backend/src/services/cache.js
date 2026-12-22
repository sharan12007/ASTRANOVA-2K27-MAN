/* ==================================================================
   REDIS CACHE — reads come from memory, Postgres stays the source of truth.

   Set REDIS_URL (Railway: the Redis service's private URL) to turn it on.
   Without it, or while Redis is down, every read simply goes to Postgres
   as before: the site never depends on Redis to work.

   How a cached read stays correct
   - Every table has a version number in Redis (hash astra:v).
   - Every write through db.query / db.tx raises the versions of the tables
     it wrote, right after it commits (and before the API answers). The
     database's live-update trigger (astra_live) raises them too, so a
     change made anywhere else is caught as well.
   - wrap(name, args, fn) remembers which tables fn read (from its SQL) and
     their versions as they were BEFORE fn started. A cached answer is used
     only while all those versions are unchanged: one changed row in one of
     those tables and the next read goes to Postgres again. A write that
     lands while fn runs therefore can never leave an old answer behind.
   - Answers that depend on the clock (the planner lock, an event's or a
     pass's closing time, round times) expire at the next such moment.
   - A read that writes or opens a transaction is never cached.
   - If Redis misses a version bump (it was unreachable), this server stops
     using the cache until it has raised every version once (all cached
     answers are dropped), so nothing old is ever served after an outage.

   Memory: REDIS_MAXMEMORY (default 3gb) with policy volatile-lru: only
   cached answers (they all expire) can be evicted, never the versions.
   ================================================================== */
const crypto = require('crypto');
const { AsyncLocalStorage } = require('async_hooks');

const PREFIX = 'astra:';
const VER = PREFIX + 'v';            // hash: table → version ('*' = all tables)
const ALL = '*';
const DEFAULT_TTL_MS = 10 * 60 * 1000; // an upper bound only: versions decide freshness
const MAX_ITEM_BYTES = 8 * 1024 * 1024;
// a code change must never read answers the old code saved
const BUILD = String(process.env.RAILWAY_GIT_COMMIT_SHA || process.env.SOURCE_VERSION || 'local').slice(0, 12);

// Deleting a parent row deletes its children too (on delete cascade): bump them with it.
const CASCADE = {
  teams: ['team_people', 'entries', 'entry_members', 'entry_rounds', 'hackathon_submissions', 'payments', 'team_pass_qr'],
  entries: ['entry_members', 'entry_rounds'],
  events: ['pass_events', 'event_rounds'],
  pass_types: ['pass_events']
};

const als = new AsyncLocalStorage();
let redis = null;
let ready = false;
let dirty = false;       // a version bump was lost: do not trust the cache until every version is raised
let healing = null;
const inflight = new Map(); // key → Promise<string>: one Postgres read for many requests asking at once

/* ---------------- the connection ---------------- */

// Read once, here, so that config/env.js stays as it is.
const url = () => String(process.env.REDIS_URL || '').trim();

// One round trip for a read: the answer if every table it read still has the same version;
// otherwise all current versions (the snapshot the new read is saved against).
const GET_LUA = `
local m = redis.call('HGET', KEYS[1], 'm')
if m then
  local ok = true
  for t, v in string.gmatch(m, '([^=,]+)=(%d+)') do
    local cur = redis.call('HGET', KEYS[2], t)
    if not cur then cur = '0' end
    if cur ~= v then ok = false break end
  end
  if ok then return {1, redis.call('HGET', KEYS[1], 'x')} end
end
return {0, redis.call('HGETALL', KEYS[2])}`;

function start() {
  if (redis || !url()) return;
  let Redis;
  try { Redis = require('ioredis'); } catch (e) {
    console.warn('[cache] "ioredis" is not installed: running without Redis (npm install in backend/)');
    return;
  }
  redis = new Redis(url(), {
    family: 0,                 // Railway's private network is IPv6
    enableOfflineQueue: false, // Redis down → fail at once and read Postgres, never wait
    maxRetriesPerRequest: 1,
    commandTimeout: 800,
    connectTimeout: 5000,
    retryStrategy: n => Math.min(n * 500, 5000),
    lazyConnect: false
  });
  redis.defineCommand('astraGet', { numberOfKeys: 2, lua: GET_LUA });
  redis.on('ready', async () => {
    ready = true;
    console.log('[cache] Redis connected');
    await configure();
    // anything may have changed while we were away: drop every cached answer once
    dirty = true;
    heal();
  });
  redis.on('end', () => { ready = false; });
  redis.on('close', () => { if (ready) console.warn('[cache] Redis connection lost: reading Postgres until it is back'); ready = false; });
  redis.on('error', err => { if (ready) console.warn('[cache] Redis error:', err.message); });
}

// maxmemory 3gb, evict only cached answers. Some hosted Redis plans block CONFIG: then set it there.
async function configure() {
  const max = String(process.env.REDIS_MAXMEMORY || '3gb').trim();
  try {
    await redis.config('SET', 'maxmemory', max);
    await redis.config('SET', 'maxmemory-policy', 'volatile-lru');
    console.log(`[cache] maxmemory ${max}, policy volatile-lru`);
  } catch (err) {
    console.warn(`[cache] could not set maxmemory (${err.message}): set maxmemory ${max} and maxmemory-policy volatile-lru on the Redis server`);
  }
}

function heal() {
  if (healing || !dirty) return healing;
  healing = (async () => {
    try {
      await redis.hincrby(VER, ALL, 1);
      dirty = false;
    } catch (e) {
      setTimeout(() => { healing = null; heal(); }, 2000).unref();
      return;
    }
    healing = null;
  })();
  return healing;
}

const usable = () => !!redis && ready && !dirty;

/* ---------------- which tables a statement reads or writes ---------------- */

const READ_RE = /\b(?:from|join)\s+([a-z_][a-z0-9_]*)\b(?!\s*\()/gi;
const WRITE_RE = /\b(?:insert\s+into|delete\s+from|truncate(?:\s+table)?|(?<!\b(?:for|do)\s+)update)\s+([a-z_][a-z0-9_]*)\b/gi;
const SQL_WORDS = new Set(['set', 'select', 'only', 'lateral', 'of']);

function tablesOf(re, sql) {
  const out = new Set();
  if (typeof sql !== 'string') sql = sql && sql.text;
  if (!sql) return out;
  for (const m of sql.matchAll(re)) {
    const t = m[1].toLowerCase();
    if (!SQL_WORDS.has(t)) out.add(t);
  }
  return out;
}
const writesOf = sql => tablesOf(WRITE_RE, sql);

/* ---------------- called by db/index.js on every statement ---------------- */

// A statement is about to run: note what a cached read reads; a write makes it uncacheable.
function noteQuery(sql) {
  const ctx = als.getStore();
  const w = writesOf(sql);
  if (ctx) {
    if (w.size) ctx.uncacheable = true;
    else for (const t of tablesOf(READ_RE, sql)) ctx.deps.add(t);
  }
  return w;
}

function noteTx() {
  const ctx = als.getStore();
  if (ctx) ctx.uncacheable = true;
}

// Tables were written (and committed): raise their versions before anyone reads them again.
async function bump(tables) {
  if (!redis || !tables) return;
  const all = new Set();
  for (const t of tables) { all.add(t); (CASCADE[t] || []).forEach(c => all.add(c)); }
  if (!all.size) return;
  if (!ready) { dirty = true; return; }
  try {
    const p = redis.pipeline();
    for (const t of all) p.hincrby(VER, t, 1);
    const res = await p.exec();
    if (res.some(([err]) => err)) throw new Error('bump failed');
  } catch (e) {
    dirty = true; // the cache may now be behind: stop using it until every version is raised
    heal();
  }
}

/* ---------------- values (Dates stay Dates) ---------------- */

function encode(v) {
  return JSON.stringify(v, function (k, val) {
    const raw = this[k];
    return raw instanceof Date ? { $d: isNaN(raw) ? null : raw.toISOString() } : val;
  });
}
function decode(s) {
  return JSON.parse(s, (k, v) => (v && typeof v === 'object' && Object.keys(v).length === 1 && '$d' in v
    ? (v.$d === null ? new Date(NaN) : new Date(v.$d)) : v));
}

function keyOf(name, args) {
  const h = crypto.createHash('sha1').update(JSON.stringify(args || [])).digest('base64url');
  return `${PREFIX}c:${BUILD}:${name}:${h}`;
}

/* ---------------- clock deadlines ---------------- */

// The moments after which some cached answer would change on its own (lock, closing times, rounds).
// Remembered while the tables that hold those times keep their versions (and 30 s at most).
const TIME_TABLES = ['app_settings', 'events', 'pass_types', 'event_rounds', ALL];
let deadlineMemo = null;
async function nextDeadline(snap) {
  const now = Date.now();
  const tag = TIME_TABLES.map(t => snap[t] || '0').join(',');
  if (deadlineMemo && deadlineMemo.tag === tag && deadlineMemo.until > now) return deadlineMemo.next;
  const db = require('../db');
  // the early bird offer's end is not in a table
  let next = Math.min(Infinity, ...require('./pricing').deadlines().filter(t => t > now));
  try {
    const { rows } = await als.exit(() => db.query(`
      select value as t from app_settings where key = 'planner_lock_at'
      union all select register_until::text from events where register_until > now()
      union all select sale_until::text from pass_types where sale_until > now()
      union all select starts_at::text from event_rounds where starts_at > now()
      union all select ends_at::text from event_rounds where ends_at > now()`));
    for (const r of rows) {
      const ms = r.t ? new Date(r.t).getTime() : NaN; // the same reading of the lock time as teams.service
      if (ms > now && ms < next) next = ms;
    }
  } catch (e) {
    next = now; // cannot tell: do not cache answers that depend on the clock
  }
  deadlineMemo = { tag, next, until: Math.min(now + 30000, next) };
  return next;
}

/* ---------------- the cached read ---------------- */

// fn() runs at most once per change of what it read; every caller gets its own copy.
async function wrap(name, args, fn, opts = {}) {
  if (!usable()) return fn();
  const key = keyOf(name, args);
  const outer = als.getStore();
  let hit;
  try {
    hit = await redis.astraGet(key, VER);
  } catch (e) {
    return fn();
  }
  if (hit[0] === 1 && hit[1] != null) {
    try {
      const meta = await (outer ? redis.hget(key, 'm') : null);
      if (outer && meta) meta.split(',').forEach(p => outer.deps.add(p.split('=')[0]));
      return decode(hit[1]);
    } catch (e) { /* fall through to a fresh read */ }
  }
  // versions now, before reading Postgres
  const flat = hit[1] || [];
  const snap = {};
  for (let i = 0; i < flat.length; i += 2) snap[flat[i]] = flat[i + 1];

  // only requests that saw exactly the same versions share one read (a later request never gets an older answer)
  const flightKey = key + '#' + crypto.createHash('sha1').update(flat.join(',')).digest('base64url');
  let p = inflight.get(flightKey);
  if (!p) {
    p = (async () => {
      const ctx = { deps: new Set([ALL]), uncacheable: false };
      const value = await als.run(ctx, fn);
      const s = encode(value === undefined ? null : value);
      if (outer) { ctx.deps.forEach(t => outer.deps.add(t)); if (ctx.uncacheable) outer.uncacheable = true; }
      if (!ctx.uncacheable && s.length <= MAX_ITEM_BYTES) save(key, s, ctx.deps, snap, opts.ttl).catch(() => {});
      return s;
    })();
    inflight.set(flightKey, p);
    p.finally(() => inflight.delete(flightKey)).catch(() => {});
  }
  return decode(await p);
}

async function save(key, s, deps, snap, ttl) {
  let ms = Math.min(ttl || DEFAULT_TTL_MS, DEFAULT_TTL_MS);
  const dl = await nextDeadline(snap);
  ms = Math.min(ms, dl - Date.now());
  if (!(ms >= 1000) || !usable()) return;
  const meta = [...deps].map(t => `${t}=${snap[t] || '0'}`).join(',');
  await redis.multi().hset(key, 'm', meta, 'x', s).pexpire(key, Math.floor(ms)).exec();
}

// A cached version of a read-only function. key(...args) picks the arguments that decide its answer.
function cached(name, f, key = (...a) => a) {
  return (...a) => wrap(name, key(...a), () => f(...a));
}

/* ---------------- small helpers for other modules ---------------- */

// Plain key/value with a time limit (sign-in tokens). Returns null when Redis is not usable.
async function getJson(key) {
  if (!redis || !ready) return null;
  try { const s = await redis.get(PREFIX + key); return s ? JSON.parse(s) : null; } catch (e) { return null; }
}
async function setJson(key, value, ms) {
  if (!redis || !ready || !(ms >= 1000)) return;
  try { await redis.set(PREFIX + key, JSON.stringify(value), 'PX', Math.floor(ms)); } catch (e) { /* memory only */ }
}

// Rate limit shared by every server: true if `key` was not used in the last `ms`. null = Redis not usable.
async function once(key, ms) {
  if (!redis || !ready) return null;
  try { return (await redis.set(PREFIX + 'rl:' + key, '1', 'PX', ms, 'NX')) === 'OK'; } catch (e) { return null; }
}

const hash = s => crypto.createHash('sha256').update(String(s)).digest('base64url');

module.exports = { start, wrap, cached, bump, noteQuery, noteTx, getJson, setJson, once, hash, usable, writesOf };
