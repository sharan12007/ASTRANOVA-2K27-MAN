/* ==================================================================
   The teams of each event, from the APPROVED passes.

   A team is listed under an event once a payment for a pass that
   covers the event is APPROVED (or its Google Form was approved):
   one row per team, whether or not the captain has pressed REGISTER
   for that event yet. The row says who is registered to play (each
   entry with its players) or NOT REGISTERED YET, how many members are
   paid, the captain's contact, the pass, and who approved it when.
   Teams whose payment is still under review are only counted
   (waiting), never listed as teams of the event. A rejected payment
   takes the team off the list.
   The Hackathon is left out (it has its own site and sheet).

   Used by the admin page (event dropdown + team search) and by the
   Google Sheet, which writes one tab per event from it (same field
   names as before, so the sheet's script needs no change).
   ================================================================== */
const db = require('../db');
const { cached } = require('./cache');
const { INDIVIDUAL } = require('./teams.service');

const SKIP_PASSES = ['hackathon'];

// Every list with its rows: [{ id, title, pass_ids, pass_titles, waiting, teams: [...] }].
async function lists() {
  const evs = (await db.query(
    `select e.id, e.title, e.sort_order, e.min_size, e.max_size, e.max_entries,
            array_agg(distinct pt.id) as pass_ids, array_agg(distinct pt.title) as pass_titles
       from events e join pass_events pe on pe.event_id = e.id join pass_types pt on pt.id = pe.pass_id
      where not (e.id = any(select event_id from pass_events where pass_id = any($1)))
      group by e.id order by e.sort_order, e.id`, [SKIP_PASSES])).rows;

  // one row per (event, team) with an approved pass covering the event
  const rows = (await db.query(
    `with bought as (
       select o.pass_id, o.team_id, o.payment_id, o.registration_id, o.paid_at
         from orders o where o.status = 'paid' and o.team_id is not null
       union -- a workshop someone bought while playing alone comes with them into the team they joined
       select o.pass_id, tp.team_id, o.payment_id, o.registration_id, o.paid_at
         from orders o join payments p on p.id = o.payment_id and p.status = 'approved'
         join team_people tp on tp.email = any(p.emails) and tp.status = 'accepted'
        where o.status = 'paid' and o.pass_id = any($1)),
     approved as (
       select pe.event_id, o.team_id,
              string_agg(distinct pt.title, ' + ') as pass_title,
              max(coalesce(p.decided_at, r.decided_at, o.paid_at)) as verified_at,
              string_agg(distinct coalesce(p.decided_by, r.decided_by), ', ') as verified_by
         from bought o
         join pass_events pe on pe.pass_id = o.pass_id
         join pass_types pt on pt.id = o.pass_id
         left join payments p on p.id = o.payment_id
         left join registrations r on r.id = o.registration_id
        group by pe.event_id, o.team_id)
     select a.event_id, a.pass_title, a.verified_at, a.verified_by,
            t.id as team_id, t.form_team_id, t.name as team_name,
            (select count(*)::int from team_people x where x.team_id = t.id and x.status = 'accepted') as members,
            -- a workshop is per person: only the members who hold a pass for it count as paid
            (select count(*)::int from team_people x where x.team_id = t.id and x.status = 'accepted'
                and case when a.event_id in (select event_id from pass_events where pass_id = any($1))
                    then exists (select 1 from payments p join pass_events y on y.pass_id = any(p.pass_ids) and y.event_id = a.event_id
                                  where p.status = 'approved' and x.email = any(p.emails))
                      or (x.paid and exists (select 1 from orders o join pass_events y on y.pass_id = o.pass_id and y.event_id = a.event_id
                                  where o.team_id = t.id and o.status = 'paid' and o.payment_id is null))
                    else x.paid end) as paid_members,
            (select json_build_object('name', coalesce(tp.full_name, pa.full_name), 'email', tp.email,
                                      'phone', coalesce(tp.phone, pa.phone), 'college', coalesce(tp.college, pa.college))
               from team_people tp left join participants pa on pa.user_id = tp.user_id
              where tp.team_id = t.id and tp.role = 'captain' and tp.status = 'accepted' limit 1) as captain,
            coalesce((select json_agg(json_build_object('label', e.label, 'players',
                         (select coalesce(json_agg(coalesce(tp.full_name, pa.full_name, m.email) order by m.email), '[]')
                            from entry_members m
                            left join team_people tp on tp.team_id = m.team_id and tp.email = m.email
                            left join participants pa on pa.user_id = tp.user_id
                           where m.entry_id = e.id)) order by e.label)
                        from entries e where e.team_id = t.id and e.event_id = a.event_id), '[]') as entries
       from approved a join teams t on t.id = a.team_id
      where exists (select 1 from team_people x where x.team_id = t.id and x.status = 'accepted')
      order by lower(coalesce(nullif(t.name, ''), t.id)), t.id`, [INDIVIDUAL])).rows;

  // teams that only have a payment under review for the event: counted, not listed
  const waiting = (await db.query(
    `select pe.event_id, count(distinct o.team_id)::int as n
       from orders o join pass_events pe on pe.pass_id = o.pass_id
      where o.status = 'review' and o.team_id is not null
        and not exists (select 1 from orders x join pass_events y on y.pass_id = x.pass_id
                         where x.team_id = o.team_id and y.event_id = pe.event_id and x.status = 'paid')
      group by pe.event_id`)).rows;
  const waitingBy = new Map(waiting.map(w => [w.event_id, w.n]));

  const out = evs.map(ev => ({
    id: ev.id, title: ev.title, pass_ids: ev.pass_ids, pass_titles: ev.pass_titles,
    min_size: ev.min_size, max_size: ev.max_size, max_entries: ev.max_entries,
    waiting: waitingBy.get(ev.id) || 0,
    registered: 0, entries: 0,
    teams: []
  }));
  const byId = new Map(out.map(l => [l.id, l]));
  for (const r of rows) {
    const l = byId.get(r.event_id);
    if (!l) continue;
    const cap = r.captain || {};
    const entries = (r.entries || []).map(e => ({ label: e.label, players: e.players || [] }));
    const many = entries.length > 1;
    const players = entries.reduce((s, e) => s + e.players.length, 0);
    if (entries.length) { l.registered += 1; l.entries += entries.length; }
    l.teams.push({
      team_id: r.team_id,
      form_team_id: r.form_team_id,
      team_name: r.team_name || '(no name yet)',
      registered: entries.length > 0,
      entries,
      players, // registered players for this event
      player_names: entries.length
        ? entries.map(e => (many ? e.label + ': ' : '') + e.players.join(', ')).join(' | ')
        : 'NOT REGISTERED YET',
      members: r.members,
      paid_members: r.paid_members,
      pass_title: r.pass_title || '',
      status: 'Approved',
      bought_by: cap.name || '',
      phone: cap.phone || '',
      email: cap.email || '',
      college: cap.college || '',
      verified_by: r.verified_by || '',
      verified_at: r.verified_at
    });
  }
  // registered teams first, then the rest; both by name
  out.forEach(l => l.teams.sort((a, b) => (b.registered - a.registered) || a.team_name.localeCompare(b.team_name)));
  return { updated_at: new Date().toISOString(), lists: out };
}

// For the admin page only: also the teams whose payment for the event is still under review (l.waiting_teams).
async function adminLists() {
  const out = await lists();
  const { rows } = await db.query(
    `select pe.event_id, t.id as team_id, t.form_team_id, coalesce(nullif(t.name, ''), '(no name yet)') as team_name,
            string_agg(distinct pt.title, ' + ') as pass_title,
            (select count(*)::int from team_people x where x.team_id = t.id and x.status = 'accepted') as members,
            max(coalesce(tp.full_name, pa.full_name, '')) as bought_by, max(coalesce(tp.phone, pa.phone, '')) as phone,
            max(tp.email) as email, max(coalesce(tp.college, pa.college, '')) as college
       from orders o join pass_events pe on pe.pass_id = o.pass_id
       join pass_types pt on pt.id = o.pass_id
       join teams t on t.id = o.team_id
       join team_people tp on tp.team_id = t.id and tp.role = 'captain' and tp.status = 'accepted'
       left join participants pa on pa.user_id = tp.user_id
      where o.status = 'review'
      group by pe.event_id, t.id order by lower(t.name), t.id`);
  for (const l of out.lists) {
    const have = new Set(l.teams.map(t => t.team_id));
    l.waiting_teams = rows.filter(r => r.event_id === l.id && !have.has(r.team_id))
      .map(({ event_id: _, ...r }) => ({ ...r, status: 'Under review', registered: false, entries: [], players: 0, player_names: '', paid_members: 0 }));
  }
  return out;
}

module.exports = { lists: cached('event_teams', lists), adminLists: cached('event_teams_admin', adminLists), SKIP_PASSES };
