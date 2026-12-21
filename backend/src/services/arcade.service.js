/* ==================================================================
   Arcade leaderboard (Astro Dodge on the home page).
   Anyone can play; only REGISTERED players (an approved form, or a
   member of a team) are on the shared leaderboard.
   ================================================================== */
const db = require('../db');
const auth = require('./auth.service');
const { HttpError } = require('../utils/errors');
const cache = require('./cache');

const MAX_SCORE = 999999; // the game shows 4 digits; anything near this is not a real run
const TOP = 10;

// Is this signed-in person registered for any event?
const isRegistered = cache.cached('arcade_registered', isRegisteredDb);
async function isRegisteredDb(email) {
  const { rows } = await db.query(
    `select exists (select 1 from team_people where email = $1 and status = 'accepted')
         or exists (select 1 from registrations where status = 'approved'
                       and (captain_email = $1 or form_email = $1
                            or people @> jsonb_build_array(jsonb_build_object('email', $1::text)))) as ok`,
    [email]);
  return !!(rows[0] && rows[0].ok);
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

const board = cache.cached('arcade_board', boardDb);
async function boardDb(email) {
  const top = (await db.query(
    `select name, best from arcade_scores where best > 0 order by best desc, updated_at asc limit $1`, [TOP])).rows;
  const mine = (await db.query(
    `select a.best, (select count(*) + 1 from arcade_scores b
                      where b.best > a.best or (b.best = a.best and b.updated_at < a.updated_at))::int as rank
       from arcade_scores a where a.email = $1 and a.best > 0`, [email])).rows[0] || null;
  const players = Number((await db.query(`select count(*)::int as n from arcade_scores where best > 0`)).rows[0].n);
  return { top: top.map((r, i) => ({ rank: i + 1, name: r.name, score: r.best })), me: mine, players };
}

// GET: registered → the leaderboard; signed in but not registered → { registered: false }
async function leaderboard(req) {
  const user = await auth.requireUser(req);
  if (!(await isRegistered(user.email))) return { registered: false };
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
  if (!(await isRegistered(user.email))) throw new HttpError(403, 'register for an event to join the leaderboard');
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
