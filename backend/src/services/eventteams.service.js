/* ==================================================================
   Teams per event, from payment-verified passes only.

   A paid order (made when an admin APPROVES a form) puts the team in
   EVERY event of that pass: an approved Tech Pass lists the team under
   all tech events, a Non-Tech Pass under all non-tech events, and the
   same for the Flagship Pass. A pass with no events yet (Flagship until
   its event is decided) is one list of its own.
   The Hackathon is left out for now.

   Used by the admin page (event dropdown + team search) and by the
   Google Sheet, which writes one tab per event from it.
   ================================================================== */
const db = require('../db');

const SKIP_PASSES = ['hackathon'];

// Every list with its teams: [{ id, title, pass_ids, pass_titles, teams: [...] }].
async function lists() {
  const passes = (await db.query(
    `select id, title from pass_types where not (id = any($1)) order by sort_order, id`, [SKIP_PASSES])).rows;
  const evRows = (await db.query(
    `select pe.pass_id, e.id, e.title, e.sort_order
       from pass_events pe join events e on e.id = pe.event_id
      where not (pe.pass_id = any($1))
      order by e.sort_order, e.id`, [SKIP_PASSES])).rows;

  // The lists, in pass order then event order. An event in two passes is one list.
  const out = [], byId = new Map();
  for (const p of passes) {
    const evs = evRows.filter(r => r.pass_id === p.id);
    const items = evs.length ? evs.map(e => ({ id: e.id, title: e.title })) : [{ id: 'pass:' + p.id, title: p.title }];
    for (const it of items) {
      let l = byId.get(it.id);
      if (!l) { l = { id: it.id, title: it.title, pass_ids: [], pass_titles: [], teams: [] }; byId.set(it.id, l); out.push(l); }
      if (!l.pass_ids.includes(p.id)) { l.pass_ids.push(p.id); l.pass_titles.push(p.title); }
    }
  }

  // Every verified pass a team holds, with who bought it (the captain on the form): only the captain's
  // name, mobile and email are listed, not the other members.
  const orders = (await db.query(
    `select o.pass_id, pt.title as pass_title, t.id as team_id, t.form_team_id, t.name as team_name,
            r.people, r.captain_email, r.decided_by, coalesce(r.decided_at, o.paid_at) as verified_at,
            (select json_build_object('name', coalesce(tp.full_name, pa.full_name), 'email', tp.email,
                                      'phone', coalesce(tp.phone, pa.phone))
               from team_people tp left join participants pa on pa.user_id = tp.user_id
              where tp.team_id = t.id and tp.role = 'captain' limit 1) as captain
       from orders o
       join teams t on t.id = o.team_id
       join pass_types pt on pt.id = o.pass_id
       left join registrations r on r.id = o.registration_id
      where o.status = 'paid' and not (o.pass_id = any($1))
      order by lower(t.name), t.id`, [SKIP_PASSES])).rows;

  for (const o of orders) {
    const formCaptain = (o.people || []).find(p => p.slot === 'Captain') || {};
    const cap = o.captain || {};
    const row = {
      team_id: o.team_id,
      form_team_id: o.form_team_id,
      team_name: o.team_name,
      pass_id: o.pass_id,
      pass_title: o.pass_title,
      bought_by: formCaptain.name || cap.name || '',
      phone: formCaptain.phone || cap.phone || '',
      email: o.captain_email || cap.email || '',
      verified_by: o.decided_by || '',
      verified_at: o.verified_at
    };
    for (const l of out) {
      if (!l.pass_ids.includes(o.pass_id)) continue;
      if (l.teams.some(t => t.team_id === row.team_id)) continue; // one row per team
      l.teams.push(row);
    }
  }
  return { updated_at: new Date().toISOString(), lists: out };
}

module.exports = { lists, SKIP_PASSES };
