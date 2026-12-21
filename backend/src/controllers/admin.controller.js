/* ==================================================================
   Admin (ADMIN_EMAILS or staff role 'admin'). Events, rounds and the lock
   time are fixed in the database; the admin page is a dashboard plus
   staff access (who may scan, who may approve results).
   GET    /api/admin/overview
   GET    /api/admin/staff
   POST   /api/admin/staff            { email, role, events:[…] }
   DELETE /api/admin/staff/:email
   GET    /api/admin/teams            every team, captain contact, planner progress
   GET    /api/admin/export.csv?event_id=   team lists per event (for the desk)
   GET    /api/admin/event-teams            payment-verified teams for every event (a pass puts a team in all its events)
   GET    /api/admin/hackathon              Hackathon Round 1: switches, counts, submissions
   POST   /api/admin/hackathon              { action: submit_mode|statements_mode|sync|publish, value }
   ================================================================== */
const db = require('../db');
const staffSvc = require('../services/staff.service');
const teams = require('../services/teams.service');
const { HttpError } = require('../utils/errors');
const hackathon = require('../services/hackathon.service');
const { wrap: cachedRead } = require('../services/cache');
const eventTeams = require('../services/eventteams.service');

const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);

const overview = wrap(async (req, res) => {
  await staffSvc.requireAdmin(req);
  const q = async sql => (await db.query(sql)).rows[0].n;
  res.set('Cache-Control', 'no-store');
  // kept in Redis until a team, order, check-in or entry changes
  res.json(await cachedRead('admin_overview', [], async () => ({
    lock_at: await teams.lockAt(),
    locked: await teams.isLocked(),
    // a team still in use: it has a captain (a solo player who joined another team leaves an empty team behind)
    teams: await q(`select count(*)::int as n from teams t
                     where exists (select 1 from team_people cp where cp.team_id = t.id and cp.role = 'captain' and cp.status = 'accepted')`),
    people: await q(`select count(distinct email)::int as n from team_people where status = 'accepted'`),
    paid_orders: await q(`select count(*)::int as n from orders where status = 'paid'`),
    collected: (await db.query(`select coalesce(sum(amount), 0)::text as v from orders where status = 'paid'`)).rows[0].v,
    gate_day1: await q(`select count(*)::int as n from gate_checkins where day = 'day1'`),
    gate_day2: await q(`select count(*)::int as n from gate_checkins where day = 'day2'`),
    events: (await db.query(
      `select e.id, e.title, count(distinct en.team_id)::int as teams, e.capacity,
              count(distinct em.email)::int as players
         from events e left join entries en on en.event_id = e.id
         left join entry_members em on em.entry_id = en.id
        group by e.id order by e.sort_order`)).rows
  })));
});

const listStaff = wrap(async (req, res) => {
  await staffSvc.requireAdmin(req);
  res.json(await staffSvc.listStaff());
});

const saveStaff = wrap(async (req, res) => {
  const { user } = await staffSvc.requireAdmin(req);
  const b = req.body || {};
  const email = String(b.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'email: invalid');
  if (!['admin', 'coordinator', 'volunteer'].includes(b.role)) throw new HttpError(400, 'role: admin, coordinator or volunteer');
  const known = new Set((await db.query('select id from events')).rows.map(r => r.id).concat('gate'));
  const events = [...new Set((Array.isArray(b.events) ? b.events : []).map(String))];
  const bad = events.find(e => !known.has(e));
  if (bad) throw new HttpError(400, `events: unknown "${bad}"`);
  if (b.role !== 'admin' && !events.length) throw new HttpError(400, 'tick at least one event (or GATE) for this person');
  await staffSvc.saveStaff(user.email, email, b.role, events);
  res.json(await staffSvc.listStaff());
});

const deleteStaff = wrap(async (req, res) => {
  const { user } = await staffSvc.requireAdmin(req);
  await staffSvc.deleteStaff(user.email, String(req.params.email || '').toLowerCase());
  res.json(await staffSvc.listStaff());
});

// Every team (empty, closed teams left out): approved passes, passes under review, people paid,
// events of the approved passes and how many of them the team has registered for.
const teamList = wrap(async (req, res) => {
  await staffSvc.requireAdmin(req);
  res.set('Cache-Control', 'no-store');
  res.json(await cachedRead('admin_teams', [], teamListDb));
});

async function teamListDb() {
  const { rows } = await db.query(
    `select t.id, t.form_team_id, t.name, t.created_at,
            coalesce(cp.full_name, p.full_name) as captain, cp.email as captain_email,
            coalesce(cp.phone, p.phone) as captain_phone, coalesce(cp.college, p.college) as college,
            (select count(*)::int from team_people x where x.team_id = t.id and x.status = 'accepted') as people,
            (select count(*)::int from team_people x where x.team_id = t.id and x.status = 'accepted' and x.paid) as paid_people,
            (select count(*)::int from team_people x where x.team_id = t.id and x.status = 'invited') as waiting,
            (select string_agg(pt.title, ' + ' order by pt.sort_order) from pass_types pt
              where pt.id in (select o.pass_id from orders o where o.team_id = t.id and o.status = 'paid')) as passes,
            (select string_agg(pt.title, ' + ' order by pt.sort_order) from pass_types pt
              where pt.id in (select o.pass_id from orders o where o.team_id = t.id and o.status = 'review')
                and pt.id not in (select o.pass_id from orders o where o.team_id = t.id and o.status = 'paid')) as review_passes,
            (select max(coalesce(py.decided_at, r.decided_at, o.paid_at)) from orders o
               left join payments py on py.id = o.payment_id left join registrations r on r.id = o.registration_id
              where o.team_id = t.id and o.status = 'paid') as approved_at,
            (select count(distinct pe.event_id)::int from orders o join pass_events pe on pe.pass_id = o.pass_id
              where o.team_id = t.id and o.status = 'paid') as events_total,
            (select count(distinct e.event_id)::int from entries e
              where e.team_id = t.id and e.event_id in (select pe.event_id from orders o join pass_events pe on pe.pass_id = o.pass_id
                                                         where o.team_id = t.id and o.status = 'paid')) as events_planned,
            coalesce((select json_agg(distinct e.event_id) from entries e where e.team_id = t.id), '[]') as registered_events
       from teams t
       join team_people cp on cp.team_id = t.id and cp.role = 'captain' and cp.status = 'accepted'
       left join participants p on p.user_id = cp.user_id
      order by t.created_at`);
  rows.forEach(r => {
    r.status = r.passes ? 'approved' : r.review_passes ? 'review' : 'unpaid';
  });
  const order = { approved: 0, review: 1, unpaid: 2 };
  rows.sort((a, b) => order[a.status] - order[b.status]
    || String(a.name || '').localeCompare(String(b.name || '')) || a.id.localeCompare(b.id));
  const counts = rows.reduce((o, r) => ({ ...o, [r.status]: o[r.status] + 1 }), { approved: 0, review: 0, unpaid: 0 });
  return { counts, teams: rows };
}

const csvCell = v => {
  const s = v == null ? '' : String(v);
  const safe = /^[=+\-@]/.test(s) ? "'" + s : s; // stop spreadsheet formulas
  return /[",\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
};

const exportCsv = wrap(async (req, res) => {
  await staffSvc.requireAdmin(req);
  const eventId = req.query.event_id ? String(req.query.event_id) : null;
  const { rows } = await db.query(
    `select ev.title as event, t.id as team_id, t.form_team_id, t.name as team, e.label as entry, m.email,
            coalesce(tp.full_name, p.full_name) as full_name, coalesce(tp.college, p.college) as college,
            coalesce(tp.phone, p.phone) as phone, tp.reg_no
       from entries e
       join events ev on ev.id = e.event_id
       join teams t on t.id = e.team_id
       join entry_members m on m.entry_id = e.id
       left join team_people tp on tp.team_id = t.id and tp.email = m.email
       left join participants p on p.user_id = tp.user_id
      where ($1::text is null or e.event_id = $1)
      order by ev.sort_order, t.name, e.label, 7`, [eventId]);
  const head = ['event', 'team_id', 'sheet_team_id', 'team', 'entry', 'name', 'college', 'register_no', 'email', 'phone'];
  const lines = [head.join(',')].concat(rows.map(r =>
    [r.event, r.team_id, r.form_team_id, r.team, r.entry, r.full_name, r.college, r.reg_no, r.email, r.phone].map(csvCell).join(',')));
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="astranova-${eventId || 'all-events'}.csv"`);
  res.send('\ufeff' + lines.join('\r\n'));
});

const eventTeamLists = wrap(async (req, res) => {
  await staffSvc.requireAdmin(req);
  res.set('Cache-Control', 'no-store');
  res.json(await eventTeams.lists());
});

const hackathonView = wrap(async (req, res) => {
  await staffSvc.requireAdmin(req);
  res.set('Cache-Control', 'no-store');
  res.json(await hackathon.summary());
});

const hackathonAct = wrap(async (req, res) => {
  const ctx = await staffSvc.requireAdmin(req);
  const b = req.body || {};
  const action = String(b.action || '');
  const value = typeof b.value === 'boolean' ? b.value : String(b.value == null ? '' : b.value);
  await hackathon.act(ctx, action, value);
  await staffSvc.audit(ctx.user.email, 'hackathon:' + action, { value });
  res.set('Cache-Control', 'no-store');
  res.json(await hackathon.summary());
});

module.exports = { overview, listStaff, saveStaff, deleteStaff, teamList, exportCsv, eventTeamLists, hackathonView, hackathonAct };
