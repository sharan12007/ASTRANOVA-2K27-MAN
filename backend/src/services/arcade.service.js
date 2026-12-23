/* ==================================================================
   Arcade leaderboard (Astro Dodge on the home page).
   Anyone can play; only players who hold at least one pass (payment
   approved) are on the shared leaderboard, which shows the top 5.
   ================================================================== */
const db = require('../db');
const auth = require('./auth.service');
const { HttpError } = require('../utils/errors');
const cache = require('./cache');

const MAX_SCORE = 999999; // the game shows 4 digits; anything near this is not a real run
const TOP = 5;

// SQL: the person with this email holds a pass, i.e. a payment (or Google Form) for it is APPROVED.
// The same rule as teams.service: a payment still under review does not count yet.
const holdsPass = email => `(
  exists (select 1 from payments p where p.status = 'approved' and p.emails @> array[${email}])
  or exists (select 1 from team_people tp join orders o on o.team_id = tp.team_id and o.status = 'paid'
              where tp.email = ${email} and tp.paid))`;

// 'approved' (holds a pass) | 'review' (paid, waiting for the organisers) | 'none'
const passState = cache.cached('arcade_pass', passStateDb);
async function passStateDb(email) {
  const { rows } = await db.query(
    `select ${holdsPass('$1::text')} as held,
            exists (select 1 from payments r where r.status = 'review' and r.emails @> array[$1::text]) as review`,
    [email]);
  return rows[0].held ? 'approved' : rows[0].review ? 'review' : 'none';
}

// "PRASANNA ADITHYAA R" → "PRASANNA R.", "kavin" → "KAVIN"
function shortName(full, email) {
  const words = String(full || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return String(email).split('@')[0].slice(0, 12).toUpperCase();
  const first = words[0].slice(0, 14).toUpperCase();
  return words.length > 1 ? `${first} ${words[words.length - 1][0].toUpperCase()}.` : first;
}

async function nameFor(user) {
  let full = '';
  try { const p = await auth.getProfile(user); full = p ? p.full_name : ''; } catch (e) { /* profile is optional */ }
  if (!full) {
    const r = await db.query(`select full_name from team_people where email = $1 and full_name is not null limit 1`, [user.email]);
    full = r.rows[0] ? r.rows[0].full_name : '';
  }
  return shortName(full, user.email);
}

// Pass holders only, checked on every read: a score whose pass is later rejected leaves the board.
const board = cache.cached('arcade_top', boardDb);
async function boardDb(email) {
  const { rows } = await db.query(
    `with ranked as (
       select a.email, a.name, a.best, (row_number() over (order by a.best desc, a.updated_at, a.email))::int as rank,
              (count(*) over ())::int as players
         from arcade_scores a where a.best > 0 and ${holdsPass('a.email')})
     select * from ranked where rank <= $1 or email = $2 order by rank`, [TOP, email]);
  const mine = rows.find(r => r.email === email);
  return {
    top: rows.filter(r => r.rank <= TOP).map(r => ({ rank: r.rank, name: r.name, score: r.best })),
    me: mine ? { best: mine.best, rank: mine.rank } : null,
    players: rows.length ? rows[0].players : 0
  };
}

// GET: pass holder → the leaderboard; signed in without a pass → { registered: false, review: payment being checked }
async function leaderboard(req) {
  const user = await auth.requireUser(req);
  const state = await passState(user.email);
  if (state !== 'approved') return { registered: false, review: state === 'review' };
  return { registered: true, ...(await board(user.email)) };
}

const lastPost = new Map(); // email → time of the last score, so a script cannot flood the table
async function submit(req) {
  const user = await auth.requireUser(req);
  const score = Number(req.body && req.body.score);
  if (!Number.isInteger(score) || score < 0 || score > MAX_SCORE) throw new HttpError(400, 'score: invalid');
  // one score per 3 seconds per player, shared by every server through Redis (this server's memory without it)
  const fresh = await cache.once('arcade:' + user.email, 3000);
  if (fresh === false) throw new HttpError(429, 'too many scores, wait a moment');
  if (fresh === null) {
    const now = Date.now();
    if (now - (lastPost.get(user.email) || 0) < 3000) throw new HttpError(429, 'too many scores, wait a moment');
    lastPost.set(user.email, now);
    if (lastPost.size > 5000) lastPost.clear();
  }
  if ((await passState(user.email)) !== 'approved') throw new HttpError(403, 'get a pass to join the leaderboard');
  const name = await nameFor(user);
  await db.query(
    `insert into arcade_scores (email, user_id, name, best, plays) values ($1, $2, $3, $4, 1)
     on conflict (email) do update set
       name = excluded.name, user_id = excluded.user_id, plays = arcade_scores.plays + 1,
       updated_at = case when excluded.best > arcade_scores.best then now() else arcade_scores.updated_at end,
       best = greatest(arcade_scores.best, excluded.best)`,
    [user.email, user.id, name, score]);
  return { registered: true, ...(await board(user.email)) };
}

module.exports = { leaderboard, submit, shortName };
