/* ==================================================================
   The Hackathon (8 Jan, 9 AM to 5 PM), controlled from the main admin page.
   The hackathon site (its own Railway service, same database) reads
   these switches from hackathon_state and obeys them:
     submit_mode      auto (8 Jan 9 AM–5 PM, from event_rounds) | open | locked
     statements_mode  released (PUBLISH, planned 9:00 to 9:15 AM) | hidden
     (the statements themselves: statements.service.js)
     winners_at       set: the 1st, 2nd and 3rd place (hackathon_winners) are announced
     sync_requested   time an admin asked for a full sheet update
   The hackathon site writes back: last_full_sync, last_sheet_error.
   There is one round and no qualifiers: the admin chooses three places,
   and ANNOUNCE shows them with their project links on the hackathon site.
   ================================================================== */
const db = require('../db');
const { HttpError } = require('../utils/errors');
const { cached } = require('./cache');
const statements = require('./statements.service');

const EVENT = 'hackathon';
const PASS = 'hackathon';
const SUBMIT_MODES = ['auto', 'open', 'locked'];
const STATEMENT_MODES = ['released', 'hidden'];

async function getState(key) {
  const { rows } = await db.query('select value, updated_at from hackathon_state where key = $1', [key]);
  return rows[0] || null;
}

async function setState(key, value) {
  await db.query(
    `insert into hackathon_state (key, value) values ($1, $2)
     on conflict (key) do update set value = excluded.value, updated_at = now()`, [key, String(value)]);
}

async function summary() {
  const n = async (sql, p) => (await db.query(sql, p)).rows[0].n;
  const round = (await db.query(
    `select name, starts_at, ends_at from event_rounds where event_id = $1 and round_no = 1`,
    [EVENT])).rows[0] || null;
  const val = async (k, d) => { const s = await getState(k); return s ? s.value : d; };
  // Every team with a Hackathon Pass, approved or under review, and what it sent on the hackathon site.
  const teams = (await db.query(
    `with pass as (
       select team_id, bool_or(status = 'paid') as paid from orders
        where pass_id = $2 and status in ('paid', 'review') and team_id is not null group by team_id)
     select t.id as team_id, t.form_team_id, t.name as team_name, case when pass.paid then 'approved' else 'review' end as status,
            coalesce(tp.full_name, p.full_name) as captain, tp.email as captain_email, coalesce(tp.phone, p.phone) as captain_phone,
            (select count(*)::int from team_people x where x.team_id = t.id and x.status = 'accepted') as members,
            exists (select 1 from entries e where e.team_id = t.id and e.event_id = $1) as registered,
            s.statement_id, s.statement_title, s.project_title, s.live_url, s.repo_url, s.ppt_url, s.updated_at,
            (s.team_id is not null) as submitted,
            (s.sheet_synced_at is not null and s.sheet_synced_at >= s.updated_at) as in_sheet
       from teams t
       left join pass on pass.team_id = t.id
       join team_people tp on tp.team_id = t.id and tp.role = 'captain' and tp.status = 'accepted'
       left join participants p on p.user_id = tp.user_id
       left join hackathon_submissions s on s.team_id = t.id
      where pass.team_id is not null or s.team_id is not null
      order by s.updated_at desc nulls last, lower(t.name), t.id`, [EVENT, PASS])).rows;
  const submissions = teams.filter(t => t.submitted);
  const winners = (await db.query('select place, team_id from hackathon_winners order by place')).rows;
  const mode = await getState('statements_mode');
  return {
    round,
    submit_mode: await val('submit_mode', 'auto'),
    statements_mode: mode ? mode.value : 'hidden',
    statements_mode_at: mode ? mode.updated_at : null,
    statements: await statements.list(),
    teams_with_pass: await n(
      `select count(distinct o.team_id)::int as n from orders o where o.pass_id = $1 and o.status = 'paid' and o.team_id is not null`, [PASS]),
    submitted: submissions.length,
    waiting_for_sheet: submissions.filter(s => !s.in_sheet).length,
    sync_requested: await val('sync_requested', null),
    last_full_sync: await val('last_full_sync', null),
    last_sheet_error: await val('last_sheet_error', ''),
    final_sync_at: await val('final_sync_at', null),
    winners,
    winners_at: (await val('winners_at', '')) || null,
    teams
  };
}

// A place holds one team that has submitted (its links come from its submission); '' empties it.
async function setWinner(place, teamId) {
  await db.tx(async c => {
    await db.lockName(c, 'hackathon_winners');
    if (teamId && !(await c.query('select 1 from hackathon_submissions where team_id = $1', [teamId])).rows[0]) {
      throw new HttpError(409, 'this team has not submitted a project');
    }
    // a team moved to another place leaves its old one
    await c.query('delete from hackathon_winners where place = $1 or team_id = $2', [place, teamId]);
    if (teamId) await c.query('insert into hackathon_winners (place, team_id) values ($1, $2)', [place, teamId]);
  });
}

// One admin action: { action, value }
async function act(staffCtx, action, value) {
  if (action === 'submit_mode') {
    if (!SUBMIT_MODES.includes(value)) throw new HttpError(400, 'submit_mode: auto, open or locked');
    await setState('submit_mode', value);
  } else if (action === 'statements_mode') {
    if (!STATEMENT_MODES.includes(value)) throw new HttpError(400, 'statements_mode: released or hidden');
    await setState('statements_mode', value);
  } else if (action === 'sync') {
    await setState('sync_requested', new Date().toISOString());
  } else if (/^winner_[123]$/.test(action)) {
    await setWinner(Number(action.slice(-1)), String(value || ''));
  } else if (action === 'announce') {
    const on = value === true || value === 'true';
    if (on && !(await db.query('select 1 from hackathon_winners limit 1')).rows[0]) throw new HttpError(409, 'choose the winning teams first');
    await setState('winners_at', on ? new Date().toISOString() : '');
  } else {
    throw new HttpError(400, 'action: unknown');
  }
}

module.exports = { summary: cached('hackathon_summary', summary), act, SUBMIT_MODES, STATEMENT_MODES };
