/* ==================================================================
   Hackathon Round 1 (online), controlled from the main admin page.
   The hackathon site (its own Railway service, same database) reads
   these switches from hackathon_state and obeys them:
     submit_mode      auto (3 Jan 9 AM–9 PM, from event_rounds) | open | locked
     statements_mode  auto (shown when submissions open) | released | hidden
     sync_requested   time an admin asked for a full sheet update
   The hackathon site writes back: last_full_sync, last_sheet_error.
   Qualifiers are marked on the RESULTS page (Hackathon · Round 1) and
   released with the publish switch of that round.
   ================================================================== */
const db = require('../db');
const checkin = require('./checkin.service');
const { HttpError } = require('../utils/errors');
const { cached } = require('./cache');

const EVENT = 'hackathon';
const PASS = 'hackathon';
const SUBMIT_MODES = ['auto', 'open', 'locked'];
const STATEMENT_MODES = ['auto', 'released', 'hidden'];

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
    `select name, starts_at, ends_at, max_qualifiers, published_at from event_rounds where event_id = $1 and round_no = 1`,
    [EVENT])).rows[0] || null;
  const val = async (k, d) => { const s = await getState(k); return s ? s.value : d; };
  const submissions = (await db.query(
    `select s.team_id, t.name as team_name, coalesce(tp.full_name, p.full_name) as captain, tp.email as captain_email, coalesce(tp.phone, p.phone) as captain_phone,
            s.statement_id, s.statement_title, s.project_title, s.live_url, s.repo_url, s.ppt_url,
            s.submitted_by, s.updated_at, s.edits,
            (s.sheet_synced_at is not null and s.sheet_synced_at >= s.updated_at) as in_sheet,
            (select r.result from entries e join entry_rounds r on r.entry_id = e.id and r.round_no = 1
              where e.team_id = s.team_id and e.event_id = $1 limit 1) as result
       from hackathon_submissions s
       join teams t on t.id = s.team_id
       join team_people tp on tp.team_id = t.id and tp.role = 'captain'
       left join participants p on p.user_id = tp.user_id
      order by s.updated_at desc`, [EVENT])).rows;
  return {
    round,
    submit_mode: await val('submit_mode', 'auto'),
    statements_mode: await val('statements_mode', 'auto'),
    teams_with_pass: await n(
      `select count(distinct o.team_id)::int as n from orders o where o.pass_id = $1 and o.status = 'paid' and o.team_id is not null`, [PASS]),
    submitted: submissions.length,
    waiting_for_sheet: submissions.filter(s => !s.in_sheet).length,
    qualified: submissions.filter(s => s.result === 'qualified').length,
    sync_requested: await val('sync_requested', null),
    last_full_sync: await val('last_full_sync', null),
    last_sheet_error: await val('last_sheet_error', ''),
    final_sync_at: await val('final_sync_at', null),
    submissions
  };
}

// One admin action: { action, value }
async function act(staffCtx, action, value) {
  if (action === 'submit_mode') {
    if (!SUBMIT_MODES.includes(value)) throw new HttpError(400, 'submit_mode: auto, open or locked');
    await setState('submit_mode', value);
  } else if (action === 'statements_mode') {
    if (!STATEMENT_MODES.includes(value)) throw new HttpError(400, 'statements_mode: auto, released or hidden');
    await setState('statements_mode', value);
  } else if (action === 'sync') {
    await setState('sync_requested', new Date().toISOString());
  } else if (action === 'publish') {
    // releases (or hides) the Round 1 qualifiers on the team page and the hackathon site
    await checkin.publish(EVENT, 1, value === true || value === 'true');
  } else {
    throw new HttpError(400, 'action: unknown');
  }
}

module.exports = { summary: cached('hackathon_summary', summary), act, SUBMIT_MODES, STATEMENT_MODES };
