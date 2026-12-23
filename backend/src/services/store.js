/* ==================================================================
   Database reads and writes for passes and site profiles (participants).
   Registrations live in registrations.service.js; teams, entries and
   check-ins in teams.service.js and checkin.service.js.
   Amounts come back as strings with 2 decimals ("499.00").
   ================================================================== */
const db = require('../db');
const { cached } = require('./cache');

/* ---------------- passes ---------------- */
async function listPasses() {
  const { rows } = await db.query(`
    select p.id, p.title, p.amount::text as amount, p.sale_until,
           (p.sale_until is null or p.sale_until > now()) as on_sale,
           coalesce(bool_or(e.min_size <= 1), false) as solo_ok, -- has an event one person can play
           coalesce(min(e.min_size), 1)::int as min_team,            -- the smallest team that can play one of its events
           coalesce(max(e.max_size), 4)::int as max_team,
           coalesce(json_agg(json_build_object('id', e.id, 'title', e.title, 'category', e.category,
                      'min_size', e.min_size, 'max_size', e.max_size, 'capacity', e.capacity,
                      -- seats taken (entries of every team) and the first round's time, for the event picker
                      'taken', (select count(*)::int from entries x where x.event_id = e.id),
                      'starts_at', (select r.starts_at from event_rounds r where r.event_id = e.id and r.round_no = 1),
                      'ends_at', (select r.ends_at from event_rounds r where r.event_id = e.id and r.round_no = 1))
                    order by e.category, e.title) filter (where e.id is not null), '[]') as events
      from pass_types p
      left join pass_events pe on pe.pass_id = p.id
      left join events e on e.id = pe.event_id
     where p.active
     group by p.id
     order by p.sort_order, p.id`);
  return rows;
}

async function findPass(id) {
  const { rows } = await db.query(
    'select id, title, amount::text as amount from pass_types where id = $1 and active', [id]);
  return rows[0] || null;
}

/* ---------------- participants ---------------- */
async function upsertParticipant(user, profile) {
  await db.query(`
    insert into participants (user_id, email, full_name, college, phone)
    values ($1, $2, $3, $4, $5)
    on conflict (user_id) do update
       set email = excluded.email, full_name = excluded.full_name,
           college = excluded.college, phone = excluded.phone, updated_at = now()`,
    [user.id, user.email, profile.full_name, profile.college, profile.phone]);
}

// Called on every sign-in: captains can send requests only to people the site has seen.
async function markSeen(user) {
  await db.query(
    `insert into site_users (email, user_id) values ($1, $2::uuid)
     on conflict (email) do update set user_id = excluded.user_id, last_seen = now()`, [user.email, user.id]);
}

async function getParticipant(userId) {
  const { rows } = await db.query(
    'select user_id, email, full_name, college, phone from participants where user_id = $1', [userId]);
  return rows[0] || null;
}

module.exports = { listPasses: cached('passes', listPasses), findPass, upsertParticipant, getParticipant, markSeen };
