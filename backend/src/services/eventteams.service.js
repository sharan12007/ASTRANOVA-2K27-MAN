/* ==================================================================
   Who is registered for each event.

   A team appears under an event only once its captain has REGISTERED
   for it (an entry on the team page, or a line-up from an approved
   Google Form). A team that registers twice (two pairs) has two rows.
   Each row says whether the pass's payment is still under review or
   approved. Only the captain's name, mobile and email are listed.
   The Hackathon is left out (it has its own site and sheet).

   Used by the admin page (event dropdown + team search) and by the
   Google Sheet, which writes one tab per event from it.
   ================================================================== */
const db = require('../db');

const SKIP_PASSES = ['hackathon'];

// Every list with its rows: [{ id, title, pass_ids, pass_titles, teams: [...] }].
async function lists() {
  const evs = (await db.query(
    `select e.id, e.title, e.sort_order,
            array_agg(distinct pt.id) as pass_ids, array_agg(distinct pt.title) as pass_titles
       from events e join pass_events pe on pe.event_id = e.id join pass_types pt on pt.id = pe.pass_id
      where not (e.id = any(select event_id from pass_events where pass_id = any($1)))
      group by e.id order by e.sort_order, e.id`, [SKIP_PASSES])).rows;

  const rows = (await db.query(
    `select e.event_id, e.label, t.id as team_id, t.form_team_id, t.name as team_name,
            (select count(*)::int from entry_members m where m.entry_id = e.id) as players,
            (select string_agg(coalesce(tp.full_name, pa.full_name, m.email), ', ' order by m.email)
               from entry_members m
               left join team_people tp on tp.team_id = m.team_id and tp.email = m.email
               left join participants pa on pa.user_id = tp.user_id
              where m.entry_id = e.id) as player_names,
            (select json_build_object('name', coalesce(tp.full_name, pa.full_name), 'email', tp.email,
                                      'phone', coalesce(tp.phone, pa.phone))
               from team_people tp left join participants pa on pa.user_id = tp.user_id
              where tp.team_id = t.id and tp.role = 'captain' limit 1) as captain,
            (select string_agg(distinct pt.title, ' + ')
               from orders o join pass_events pe on pe.pass_id = o.pass_id join pass_types pt on pt.id = o.pass_id
              where o.team_id = t.id and pe.event_id = e.event_id and o.status in ('paid', 'review')) as pass_title,
            exists (select 1 from orders o join pass_events pe on pe.pass_id = o.pass_id
                     where o.team_id = t.id and pe.event_id = e.event_id and o.status = 'paid') as approved,
            (select max(coalesce(p.decided_at, o.paid_at)) from orders o left join payments p on p.id = o.payment_id
              join pass_events pe on pe.pass_id = o.pass_id
              where o.team_id = t.id and pe.event_id = e.event_id and o.status = 'paid') as verified_at,
            (select string_agg(distinct coalesce(p.decided_by, r.decided_by), ', ')
               from orders o left join payments p on p.id = o.payment_id left join registrations r on r.id = o.registration_id
               join pass_events pe on pe.pass_id = o.pass_id
              where o.team_id = t.id and pe.event_id = e.event_id and o.status = 'paid') as verified_by
       from entries e join teams t on t.id = e.team_id
      order by lower(t.name), t.id, e.label`)).rows;

  const out = evs.map(ev => ({ id: ev.id, title: ev.title, pass_ids: ev.pass_ids, pass_titles: ev.pass_titles, teams: [] }));
  const byId = new Map(out.map(l => [l.id, l]));
  for (const r of rows) {
    const l = byId.get(r.event_id);
    if (!l) continue;
    const cap = r.captain || {};
    l.teams.push({
      team_id: r.team_id,
      form_team_id: r.form_team_id,
      team_name: r.team_name + (r.label && r.label !== 'A' ? ' (' + r.label + ')' : ''),
      entry: r.label,
      players: r.players,
      player_names: r.player_names || '',
      pass_title: r.pass_title || '',
      status: r.approved ? 'Approved' : 'Under review',
      bought_by: cap.name || '',
      phone: cap.phone || '',
      email: cap.email || '',
      verified_by: r.verified_by || '',
      verified_at: r.verified_at
    });
  }
  return { updated_at: new Date().toISOString(), lists: out };
}

module.exports = { lists, SKIP_PASSES };
