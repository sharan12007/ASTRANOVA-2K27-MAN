/* ==================================================================
   Teams, people, the team planner (entries per event) and the lock.

   A team = one captain + up to 3 members, one team QR. Its events are
   all events of all passes it has paid for. For each event the captain
   picks who plays (an "entry"), within the event's size limits.
   Everything locks at app_settings.planner_lock_at; at the lock, events
   with no entry get a default entry (whole team, cut to the size limit).
   ================================================================== */
const db = require('../db');
const ids = require('../utils/ids');
const { HttpError } = require('../utils/errors');
const { teamTicketQr } = require('./qr.service');
const { priceNow } = require('./pricing');
const { cached } = require('./cache');

const TEAM_MAX = 4;
const LABELS = 'ABCDEFGH';
// A pass counts (its events open) while its payment is under review or once it is approved.
const LIVE = `('paid', 'review')`;

/* ---------------- individual passes (the workshop passes) ----------------
   Two workshops run at the same time, each with its own pass: a person holds at most ONE of them
   (a payment under review counts too); members of one team may hold different ones.
   'workshop' is the older single Workshop Pass: no longer on sale. Whoever still holds one plays in
   either workshop, the one their captain registers them for.
   An individual pass belongs to one person, never to the whole team:
   - a team and a person who joins it need not share it (no request or ACCEPT waits for it);
   - a player who chose PLAY ALONE and bought it has it on their own QR;
   - in a team, only the members who hold it can play its events, and the team QR names them.
   Who holds it: everyone an approved payment for it covered (in any team, so it moves with a
   solo player who joins a team), or a paid member of an older Google Form team that bought it. */
const INDIVIDUAL = ['workshop-docker', 'workshop-ai', 'workshop'];
const isIndividual = id => INDIVIDUAL.includes(id);
const NOT_INDIVIDUAL = `pass_id <> all('{${INDIVIDUAL.join(',')}}'::text[])`;

// The team's accepted members who hold each individual pass → Map(pass_id → Set(email))
async function individualHolders(teamId, c) {
  const run = c || db;
  const { rows } = await run.query(
    `with ppl as (select email from team_people where team_id = $1 and status = 'accepted')
     select x.pid as pass_id, e.email
       from payments p cross join lateral unnest(p.emails) as e(email) cross join lateral unnest(p.pass_ids) as x(pid)
      where p.status = 'approved' and x.pid = any($2) and e.email in (select email from ppl)
     union
     select o.pass_id, tp.email from team_people tp
       join orders o on o.team_id = tp.team_id and o.status = 'paid' and o.payment_id is null
      where tp.paid and o.pass_id = any($2) and tp.email in (select email from ppl)`, [teamId, INDIVIDUAL]);
  const out = new Map();
  rows.forEach(r => { (out.get(r.pass_id) || out.set(r.pass_id, new Set()).get(r.pass_id)).add(r.email); });
  return out;
}

// Of these people, those who already have a workshop: any individual pass, approved or under review → Set(email)
async function individualTaken(emails, c) {
  const { rows } = await (c || db).query(
    `select e.email from payments p cross join lateral unnest(p.emails) as e(email)
      where p.status in ('approved', 'review') and p.pass_ids && $2::text[] and e.email = any($1)
     union
     select tp.email from team_people tp
       join orders o on o.team_id = tp.team_id and o.status = 'paid' and o.payment_id is null
      where tp.paid and o.pass_id = any($2) and tp.email = any($1)`, [emails, INDIVIDUAL]);
  return new Set(rows.map(r => r.email));
}

// Accepted members the captain can still buy a workshop for (captain first): those without one.
async function individualCanBuy(teamId, c) {
  const run = c || db;
  const { rows } = await run.query(
    `select email from team_people where team_id = $1 and status = 'accepted'
      order by (role = 'captain') desc, invited_at`, [teamId]);
  const taken = await individualTaken(rows.map(r => r.email), run);
  return rows.map(r => r.email).filter(e => !taken.has(e));
}

// The individual passes that open an event (its players must hold one of them); [] for every other event.
async function individualPassesOf(eventId, c) {
  const { rows } = await (c || db).query(
    `select pass_id from pass_events where event_id = $1 and pass_id = any($2)`, [eventId, INDIVIDUAL]);
  return rows.map(r => r.pass_id);
}
const noWorkshop = (email, ev) => `${email} cannot join ${ev.title}: they do not hold its pass, or they are registered for the other workshop`;

// Who may play this event for the team (captain first): paid members, or for an individual
// pass's event the members who hold that pass and are not registered for the other workshop.
async function playersFor(c, teamId, eventId) {
  const run = c || db;
  const people = (await run.query(
    `select email, paid from team_people where team_id = $1 and status = 'accepted'
      order by (role = 'captain') desc, invited_at`, [teamId])).rows;
  const ind = await individualPassesOf(eventId, run);
  if (!ind.length) return people.filter(p => p.paid).map(p => p.email);
  const by = await individualHolders(teamId, run);
  const holders = new Set(ind.flatMap(id => [...(by.get(id) || [])]));
  const other = new Set((await run.query(
    `select email from entry_members where team_id = $1 and event_id <> $2
        and event_id in (select event_id from pass_events where pass_id = any($3))`, [teamId, eventId, INDIVIDUAL])).rows.map(r => r.email));
  return people.filter(p => holders.has(p.email) && !other.has(p.email)).map(p => p.email);
}

/* ---------------- batched inserts ---------------- */
// Writes entries and their members in two statements instead of one per row.
// groups: [{ id, label, emails: [] }]
async function insertEntryRows(c, teamId, eventId, groups) {
  if (!groups.length) return;
  await c.query(
    `insert into entries (id, team_id, event_id, label)
     select u.id, $1, $2, u.label from unnest($3::text[], $4::text[]) as u(id, label)`,
    [teamId, eventId, groups.map(g => g.id), groups.map(g => g.label)]);
  const ids = [], emails = [];
  groups.forEach(g => g.emails.forEach(e => { ids.push(g.id); emails.push(e); }));
  if (ids.length) {
    await c.query(
      `insert into entry_members (entry_id, team_id, event_id, email)
       select u.entry_id, $1, $2, u.email from unnest($3::text[], $4::text[]) as u(entry_id, email)`,
      [teamId, eventId, ids, emails]);
  }
}

/* ---------------- settings / lock ---------------- */
// read from Redis while app_settings is unchanged (Dates come back as Dates)
const lockAt = cached('lock_at', lockAtDb);
async function lockAtDb() {
  const { rows } = await db.query(`select value from app_settings where key = 'planner_lock_at'`);
  const d = rows[0] ? new Date(rows[0].value) : null;
  return d && !isNaN(d) ? d : null;
}
async function isLocked(at) {
  if (at === undefined) at = await lockAt();
  return !!at && Date.now() >= at.getTime();
}
async function assertOpen() {
  if (await isLocked()) throw new HttpError(409, 'registration is closed: teams and events are locked');
}

/* ---------------- membership ---------------- */
// The viewer's row in this team (accepted only), or null.
async function membership(teamId, user, c) {
  const run = c || db;
  const { rows } = await run.query(
    `select role, status from team_people
      where team_id = $1 and status = 'accepted' and (email = $2 or user_id = $3::uuid)
      limit 1`, [teamId, user.email, user.id]);
  return rows[0] || null;
}

async function requireMember(teamId, user) {
  const m = await cached('member', membership, (t, u) => [t, u.email, u.id])(teamId, user);
  if (!m) throw new HttpError(404, 'team not found');
  return m;
}

// Locks the team row; throws unless the user is its captain.
async function lockAsCaptain(c, teamId, user) {
  // lock first, then read: a separate query sees what the previous holder of the lock changed
  await c.query('select id from teams where id = $1 for update', [teamId]);
  const { rows } = await c.query(
    `select t.id, t.captain_user_id,
            (tp.status = 'accepted' and (tp.email = $2 or tp.user_id = $3::uuid)) as is_captain,
            tp.email as captain_email
       from teams t join team_people tp on tp.team_id = t.id and tp.role = 'captain'
      where t.id = $1`, [teamId, user.email, user.id]);
  const t = rows[0];
  if (!t) throw new HttpError(404, 'team not found');
  if (!t.is_captain) throw new HttpError(403, 'only the team captain can do this');
  return t;
}

async function myTeams(user) {
  const { rows } = await db.query(
    `select t.id, t.name, tp.role, tp.paid, t.solo,
            (select count(*)::int from team_people x where x.team_id = t.id and x.status = 'accepted') as members,
            coalesce((select string_agg(pt.title || case when o.status = 'review' then ' (UNDER REVIEW)' else '' end,
                                        ' + ' order by pt.sort_order)
                        from orders o join pass_types pt on pt.id = o.pass_id
                       where o.team_id = t.id and o.status in ${LIVE}), '') as passes,
            coalesce((select json_agg(distinct o.pass_id) from orders o
                       where o.team_id = t.id and o.status in ${LIVE}), '[]') as pass_ids,
            exists (select 1 from orders o where o.team_id = t.id and o.status = 'paid') as approved,
            (select count(*)::int from team_people x where x.team_id = t.id and x.status = 'invited') as waiting
       from team_people tp join teams t on t.id = tp.team_id
      where tp.status = 'accepted' and (tp.email = $1 or tp.user_id = $2::uuid)
      order by (tp.role = 'captain') desc, t.created_at`, [user.email, user.id]);
  // An individual pass (a workshop pass) counts for this person only if they hold it.
  await Promise.all(rows.map(async t => {
    const held = await individualHolders(t.id);
    const mine = [...held].filter(([, set]) => set.has(user.email)).map(([id]) => id);
    t.pass_ids = [...new Set(t.pass_ids.filter(id => !isIndividual(id)).concat(mine))];
  }));
  return rows;
}


async function listInvites(email) {
  const { rows } = await db.query(
    `select t.id as team_id, t.name as team_name,
            coalesce(ctp.full_name, p.full_name) as captain_name, coalesce(ctp.college, p.college) as captain_college,
            coalesce((select string_agg(pt.title, ' + ' order by pt.sort_order)
                        from orders o join pass_types pt on pt.id = o.pass_id
                       where o.team_id = t.id and o.status in ${LIVE}), '') as passes,
            -- joining this team means paying for all of its passes (price per person)
            -- (an individual pass such as a workshop pass is not shared: the person need not hold it)
            (select count(*)::int from pass_types pt
              where pt.id in (select pass_id from orders o where o.team_id = t.id and o.status in ${LIVE} and o.${NOT_INDIVIDUAL})) as passes_due,
            (select coalesce(json_agg(json_build_object('id', pt.id, 'amount', pt.amount)), '[]') from pass_types pt
              where pt.id in (select pass_id from orders o where o.team_id = t.id and o.status in ${LIVE} and o.${NOT_INDIVIDUAL})) as due_amount,
            tp.invited_at
       from team_people tp
       join teams t on t.id = tp.team_id
       join team_people ctp on ctp.team_id = t.id and ctp.role = 'captain'
       left join participants p on p.user_id = ctp.user_id
      where tp.email = $1 and tp.status = 'invited'
      order by tp.invited_at desc`, [email]);
  // ACCEPT stays locked until both sides hold the same passes (the person's approved).
  // One batch for all requests: the person's passes once, every team's passes in one query.
  if (!rows.length) return rows;
  const [dueBy, raw, review, titles] = await Promise.all([
    passesDueMany(rows.map(r => r.team_id)), personPassesRaw(email), personReviewPassesRaw(email), passTitles()]);
  for (const r of rows) {
    const { missing, extra, reviewing, payAfter, closedPass } = compareWith(dueBy.get(r.team_id) || emptyDue(), raw, review, titles);
    r.due_amount = r.due_amount.reduce((s, a) => s + priceNow(a.id, a.amount), 0).toFixed(2);
    r.missing_passes = listOf(missing);
    r.extra_passes = listOf(extra);
    // every missing pass is already bought by this person, its payment still under review
    r.missing_in_review = !!missing.length && reviewing.length === missing.length;
    r.can_accept = (!missing.length || payAfter) && !extra.length;
    r.pay_after = payAfter && !extra.length; // joins first; the captain then pays for the missing passes
    r.closed_pass = closedPass || null;
  }
  return rows;
}

/* ---------------- team events / passes ---------------- */
async function teamPassIds(teamId, c) {
  const run = c || db;
  const { rows } = await run.query(
    `select distinct pass_id from orders where team_id = $1 and status in ${LIVE}`, [teamId]);
  return rows.map(r => r.pass_id);
}

// Events the team may register for: only those of APPROVED passes (a payment under review opens nothing yet).
async function teamEventIds(teamId, c) {
  const run = c || db;
  const { rows } = await run.query(
    `select distinct pe.event_id from orders o join pass_events pe on pe.pass_id = o.pass_id
      where o.team_id = $1 and o.status = 'paid'`, [teamId]);
  const out = new Set(rows.map(r => r.event_id));
  // an individual pass a member holds (e.g. bought while playing alone) opens its events for them
  const held = [...(await individualHolders(teamId, run)).keys()];
  if (held.length) {
    (await run.query('select event_id from pass_events where pass_id = any($1)', [held])).rows.forEach(r => out.add(r.event_id));
  }
  return out;
}

// What one person must pay to hold the same passes as the rest of the team:
// every pass the team has (approved or under review), except individual passes (a workshop pass). → { pass_ids, titles, count, per_person }
// team_only: of these, the passes nobody can buy alone (every event needs a team: Hackathon, Flagship) → on sale or not
const NEEDS_TEAM = `coalesce((select min(e.min_size) from pass_events pe join events e on e.id = pe.event_id
              where pe.pass_id = pt.id), 1) > 1 as team_only,
            (pt.sale_until is null or pt.sale_until > now()) as on_sale`;
function dueOf(rows) {
  return {
    pass_ids: rows.map(r => r.id),
    titles: rows.map(r => r.title),
    team_only: rows.filter(r => r.team_only).map(r => ({ id: r.id, title: r.title, on_sale: r.on_sale })),
    amounts: rows.map(r => priceNow(r.id, r.amount)), // the price today (a running offer included)
    count: rows.length,
    per_person: rows.reduce((s, r) => s + priceNow(r.id, r.amount), 0)
  };
}
const emptyDue = () => dueOf([]);

async function passesDue(teamId, c) {
  const run = c || db;
  const { rows } = await run.query(
    `select pt.id, pt.title, pt.amount, ${NEEDS_TEAM} from pass_types pt
      where pt.id in (select pass_id from orders where team_id = $1 and status in ${LIVE} and ${NOT_INDIVIDUAL})
      order by pt.sort_order, pt.id`, [teamId]);
  return dueOf(rows);
}

// passesDue for many teams in one query → Map(team_id → due)
async function passesDueMany(teamIds, c) {
  const run = c || db;
  const { rows } = await run.query(
    `select o.team_id, pt.id, pt.title, pt.amount, ${NEEDS_TEAM}
       from pass_types pt
       join (select distinct team_id, pass_id from orders where team_id = any($1) and status in ${LIVE} and ${NOT_INDIVIDUAL}) o
         on o.pass_id = pt.id
      order by pt.sort_order, pt.id`, [teamIds]);
  const by = new Map();
  rows.forEach(r => { (by.get(r.team_id) || by.set(r.team_id, []).get(r.team_id)).push(r); });
  return new Map([...by].map(([k, v]) => [k, dueOf(v)]));
}

// Passes a person already holds: those of a team where they are marked paid (approved), as bought.
async function personPassesRaw(email, c) {
  const run = c || db;
  const { rows } = await run.query(
    `select distinct o.pass_id from team_people tp
       join orders o on o.team_id = tp.team_id and o.status = 'paid'
      where tp.email = $1 and tp.paid`, [email]);
  return rows.map(r => r.pass_id);
}

// Passes a person has bought whose payment is still under review (not held yet: ACCEPT opens once approved).
async function personReviewPassesRaw(email, c) {
  const run = c || db;
  const { rows } = await run.query(
    `select distinct o.pass_id from payments p join orders o on o.payment_id = p.id and o.status = 'review'
      where p.status = 'review' and $1 = any(p.emails)`, [email]);
  return rows.map(r => r.pass_id);
}

// The same two lookups for many people at once → Map(email → [pass ids])
async function heldAndReviewMany(emails, c) {
  const run = c || db;
  const held = new Map(), review = new Map();
  if (!emails.length) return { held, review };
  const [a, b] = await Promise.all([
    run.query(
      `select tp.email, array_agg(distinct o.pass_id) as ids from team_people tp
         join orders o on o.team_id = tp.team_id and o.status = 'paid'
        where tp.email = any($1) and tp.paid group by tp.email`, [emails]),
    run.query(
      `select e.email, array_agg(distinct o.pass_id) as ids
         from payments p cross join lateral unnest(p.emails) as e(email)
         join orders o on o.payment_id = p.id and o.status = 'review'
        where p.status = 'review' and e.email = any($1) group by e.email`, [emails])
  ]);
  a.rows.forEach(r => held.set(r.email, r.ids));
  b.rows.forEach(r => review.set(r.email, r.ids));
  return { held, review };
}

let titleCache = null;
// pass id → title (a handful of rows; read once per process, then refreshed every minute)
async function passTitles(c) {
  if (titleCache && Date.now() - titleCache.at < 60e3) return titleCache.map;
  const { rows } = await (c || db).query('select id, title, sort_order from pass_types order by sort_order, id');
  titleCache = { at: Date.now(), map: new Map(rows.map(r => [r.id, r.title])), order: rows.map(r => r.id) };
  return titleCache.map;
}

// What a set of passes covers: the Tech + Non-Tech Pass also counts as the Tech Pass and the Non-Tech Pass.
function covers(ids) {
  const s = new Set(ids);
  if (s.has('tech-non-tech')) { s.add('tech'); s.add('non-tech'); }
  return s;
}

async function personPasses(email, c) {
  return covers(await personPassesRaw(email, c));
}

// A team and a person who joins it must hold the same passes.
// missing: the team's passes (approved or under review) the person does not hold (they pay for them first);
// extra: passes the person holds that the team does not have (the team buys them first).
// reviewing: the missing passes this person has already bought, payment still under review.
// payAfter: a missing pass cannot be bought alone (Hackathon, Flagship), so "pay first, then join" is impossible:
//   the person joins now, not paid yet, and the captain pays for what they miss ("members" payment).
// closedPass: that pass is no longer on sale, so nobody new can join.
function compareWith(due, raw, review, titles) {
  const held = covers(raw), team = covers(due.pass_ids), inReview = covers(review || []);
  const idx = due.pass_ids.map((id, i) => i).filter(i => !held.has(due.pass_ids[i]));
  const missing = idx.map(i => due.titles[i]);
  const reviewing = idx.filter(i => inReview.has(due.pass_ids[i])).map(i => due.titles[i]);
  const missingAmount = idx.reduce((s, i) => s + due.amounts[i], 0);
  const extraIds = [...new Set(raw.filter(id => !team.has(id) && !isIndividual(id)))];
  const order = titleCache ? titleCache.order : [];
  extraIds.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const extra = extraIds.map(id => titles.get(id) || id);
  const missingIds = idx.map(i => due.pass_ids[i]);
  const teamOnly = due.team_only.filter(p => missingIds.includes(p.id));
  const closed = teamOnly.find(p => !p.on_sale);
  return { missing, missingIds, extra, reviewing, missingAmount, due,
           payAfter: teamOnly.length > 0 && !closed, closedPass: closed ? closed.title : '' };
}

async function comparePasses(c, teamId, email) {
  const run = c || db;
  // inside a transaction the client runs them one by one; outside, each gets its own connection
  const [due, raw, review, titles] = await Promise.all([
    passesDue(teamId, run), personPassesRaw(email, run), personReviewPassesRaw(email, run), passTitles(run)]);
  return compareWith(due, raw, review, titles);
}

const listOf = a => a.join(' + ');
const oneOrMore = (a, one, more) => (a.length === 1 ? one : more);

// '' (may join) or the message. forCaptain: the captain sending the request (only extra passes stop it).
async function joinBlock(c, teamId, email, forCaptain) {
  const { missing, extra, reviewing, payAfter, closedPass } = await comparePasses(c, teamId, email);
  if (forCaptain) {
    return extra.length
      ? `${email} already holds ${listOf(extra)}, which your team does not have. Both sides must hold the same passes: buy ${listOf(extra)} for your team first, then send the request`
      : '';
  }
  if (extra.length) {
    return `YOU HOLD ${listOf(extra).toUpperCase()}, WHICH THIS TEAM DOES NOT HAVE. Both sides must hold the same passes: ask the captain to buy ${oneOrMore(extra, 'it', 'them')} for the team, then press ACCEPT`;
  }
  if (payAfter) return ''; // joins now; the captain then pays for the missing passes
  if (closedPass) return `${closedPass.toUpperCase()} REGISTRATION IS CLOSED: this team has it and you do not, so you cannot join now`;
  if (missing.length && reviewing.length === missing.length) {
    return `YOUR PAYMENT FOR ${listOf(missing).toUpperCase()} IS UNDER REVIEW: you already bought ${oneOrMore(missing, 'this pass', 'these passes')}, so press ACCEPT once the organisers approve your payment`;
  }
  if (missing.length) {
    return `PAY FOR ${listOf(missing).toUpperCase()} FIRST: this team has ${listOf(missing)}, so you can accept only once you hold the same ${oneOrMore(missing, 'pass', 'passes')}. Choose PLAY ALONE on the passes page, pay for ${oneOrMore(missing, 'it', 'them')}, and press ACCEPT once the organisers approve your payment`;
  }
  return '';
}

/* ---------------- requests ---------------- */
// A team with passes: the person must already hold the same passes, or the request is declined.
async function invite(teamId, user, email) {
  await assertOpen();
  return db.tx(async c => {
    const t = await lockAsCaptain(c, teamId, user);
    if (email === String(t.captain_email).toLowerCase()) throw new HttpError(400, 'you are already the captain of this team');
    await inviteChecked(c, teamId, email, false);
    return null;
  });
}

// The checks and the request row, shared by SEND REQUEST (captain) and an invite link (byLink: the
// person opening the link). The team row is already locked.
async function inviteChecked(c, teamId, email, byLink) {
  if ((await c.query('select solo from teams where id = $1', [teamId])).rows[0].solo) {
    throw new HttpError(409, byLink
      ? 'this player is playing alone now, so their invite link does not work. Ask them to choose PLAY WITH A TEAM'
      : 'you chose to play alone. Press PLAY WITH A TEAM INSTEAD on your team page to add members');
  }
  const cur = await c.query('select status from team_people where team_id = $1 and email = $2', [teamId, email]);
  const st = cur.rows[0] && cur.rows[0].status;
  if (st === 'invited') {
    if (byLink) return; // already asked: the link goes on to ACCEPT
    throw new HttpError(409, 'a request is already waiting for this email');
  }
  if (st === 'accepted') throw new HttpError(409, byLink ? 'you are already in this team' : 'this person is already in your team');
  const n = (await c.query(
    `select count(*)::int as n from team_people where team_id = $1 and role = 'member' and status in ('invited', 'accepted')`,
    [teamId])).rows[0].n;
  if (1 + n >= TEAM_MAX) throw new HttpError(409, `the team is full (${TEAM_MAX} including the captain)`);
  // Requests go only to people who have signed in on the website with this Google email.
  const known = await c.query(
    `select 1 from site_users where email = $1 union all select 1 from participants where lower(email) = $1 limit 1`, [email]);
  if (!known.rows.length) {
    throw new HttpError(409, 'this person has not signed in on the website yet. Ask them to sign in on astranova2k27.com with this Google email, then send the request again');
  }
  // a solo player (PLAY ALONE) is not in a team: the request reaches them
  const other = await c.query(
    `select t.name from team_people tp join teams t on t.id = tp.team_id
      where tp.email = $1 and tp.status = 'accepted' and tp.team_id <> $2 and not t.solo limit 1`, [email, teamId]);
  if (other.rows.length) {
    throw new HttpError(409, byLink ? 'you are already in another team. Leave it first, then open the link again' : 'this person is already in another team');
  }
  // Both sides must hold the same passes. A person holding a pass the team does not have: the team
  // buys it first. A team pass the person does not hold: the request is sent, and they can
  // ACCEPT only once they have paid for it (see accept / joinBlock).
  // From a link the request is still made: it waits in the person's INBOX, which says what is missing.
  if (!byLink) {
    const block = await joinBlock(c, teamId, email, true);
    if (block) throw new HttpError(409, block);
  }
  await c.query(
    `insert into team_people (team_id, email, role, status) values ($1, $2, 'member', 'invited')
     on conflict (team_id, email) do update set status = 'invited', role = 'member', user_id = null,
       invited_at = now(), responded_at = null, paid = false`,
    [teamId, email]);
}

/* ---------------- invite link (WhatsApp / QR) ----------------
   The captain shares /join?team=<id>&code=<secret>. Whoever opens it (signed in) gets the team's
   request and accepts it at once, with every rule of SEND REQUEST and ACCEPT. A new link stops the old one. */
async function inviteCode(teamId, user, reset) {
  await assertOpen();
  return db.tx(async c => {
    await lockAsCaptain(c, teamId, user);
    const t = (await c.query('select invite_code, solo from teams where id = $1', [teamId])).rows[0];
    if (t.solo) throw new HttpError(409, 'you chose to play alone. Press PLAY WITH A TEAM INSTEAD to invite friends');
    if (t.invite_code && !reset) return t.invite_code;
    const code = ids.newInviteCode();
    await c.query('update teams set invite_code = $2 where id = $1', [teamId, code]);
    return code;
  });
}

// { joined: true } or throws (a request that could be made stays in the INBOX: error.invited = true)
async function joinByLink(teamId, user, code) {
  await assertOpen();
  if (await membership(teamId, user)) return { joined: true, already: true };
  await db.tx(async c => {
    const t = (await c.query('select invite_code from teams where id = $1 for update', [teamId])).rows[0];
    if (!t || !t.invite_code || t.invite_code !== code) {
      throw new HttpError(404, 'this invite link no longer works. Ask your captain to send you the new link');
    }
    await inviteChecked(c, teamId, user.email, true);
  });
  try {
    await accept(teamId, user);
  } catch (err) {
    if (err instanceof HttpError) err.extra = { ...(err.extra || {}), invited: true }; // the request waits in their INBOX
    throw err;
  }
  return { joined: true };
}

/* ---------------- solo players (PLAY ALONE) ---------------- */
// A solo player is not a team: they can get requests and, by accepting one, join that team.
// Returns the id of their solo entry (or null), or throws while it cannot be closed yet.
async function soloBlockOrId(c, email, exceptTeamId) {
  // lock first, then read: a payment being sent at this moment is then seen as under review
  const own = (await c.query(
    `select t.id from team_people tp join teams t on t.id = tp.team_id
      where tp.email = $1 and tp.status = 'accepted' and t.solo and tp.team_id <> $2
      limit 1 for update of t`, [email, exceptTeamId])).rows[0];
  if (!own) return null;
  const s = (await c.query(
    `select tp.team_id,
            exists (select 1 from payments p where p.team_id = tp.team_id and p.status = 'review') as in_review,
            exists (select 1 from entry_members em join entry_rounds er on er.entry_id = em.entry_id
                     where em.team_id = tp.team_id and er.checked_in_at is not null) as played
       from team_people tp join teams t on t.id = tp.team_id
      where tp.email = $1 and tp.status = 'accepted' and t.solo and tp.team_id = $2`, [email, own.id])).rows[0];
  if (!s) return null;
  if (s.in_review) throw new HttpError(409, 'your payment is still under review. You can accept once the organisers approve it');
  if (s.played) throw new HttpError(409, 'you have already played an event alone, so you cannot join a team now');
  return s.team_id;
}

// Closes a solo entry when its player joins a team. Their approved passes stay theirs
// (personPasses still counts them), so they count as paid in the new team.
async function closeSolo(c, soloId, email, newTeamId) {
  await c.query(`update payments set status = 'cancelled' where team_id = $1 and status = 'awaiting'`, [soloId]);
  await c.query(`update team_people set status = 'removed', role = 'member', responded_at = now() where team_id = $1`, [soloId]);
  await c.query('delete from entry_members where team_id = $1', [soloId]);
  await c.query(
    `delete from entries e where e.team_id = $1
        and not exists (select 1 from entry_rounds er where er.entry_id = e.id and er.checked_in_at is not null)`, [soloId]);
  const records = await c.query(
    `select 1 from orders where team_id = $1 union all select 1 from registrations where team_id = $1 limit 1`, [soloId]);
  if (records.rows.length) await c.query('update teams set captain_user_id = null where id = $1', [soloId]);
  else await c.query('delete from teams where id = $1', [soloId]);
  await c.query(`insert into audit_log (actor, action, details) values ($1, 'team.solo_joined', $2)`,
    [email, JSON.stringify({ solo_id: soloId, team_id: newTeamId })]);
}

async function accept(teamId, user) {
  await assertOpen();
  return db.tx(async c => {
    await c.query('select id from teams where id = $1 for update', [teamId]);
    // one team per person: every team this person is in is locked first, so two accepts cannot both pass
    await c.query(`select team_id from team_people where email = $1 for update`, [user.email]);
    const other = await c.query(
      `select 1 from team_people tp join teams t on t.id = tp.team_id
        where tp.email = $1 and tp.status = 'accepted' and tp.team_id <> $2 and not t.solo limit 1`, [user.email, teamId]);
    if (other.rows.length) throw new HttpError(409, 'you are already in a team. Leave it first (ask its captain to remove you)');
    const soloId = await soloBlockOrId(c, user.email, teamId);
    const n = (await c.query(
      `select count(*)::int as n from team_people where team_id = $1 and status = 'accepted'`, [teamId])).rows[0].n;
    if (n >= TEAM_MAX) throw new HttpError(409, `this team is already full (${TEAM_MAX} people)`);
    const block = await joinBlock(c, teamId, user.email, false);
    if (block) throw new HttpError(409, block);
    // holding every pass of the team: this person counts as paid. Missing one that cannot be bought alone
    // (Hackathon, Flagship): they join unpaid and the captain pays for them on the team page.
    const cmp = await comparePasses(c, teamId, user.email);
    const holds = cmp.due.count > 0 && !cmp.missing.length;
    // the play-alone entry closes first (one accepted place per person); a missing request rolls it back
    if (soloId) await closeSolo(c, soloId, user.email, teamId);
    const r = await c.query(
      `update team_people set status = 'accepted', user_id = $3::uuid, responded_at = now(), paid = $4
        where team_id = $1 and email = $2 and status = 'invited'`, [teamId, user.email, user.id, holds]);
    if (!r.rowCount) throw new HttpError(404, 'no waiting request for your account');
    // the person's other waiting requests are cancelled
    await c.query(
      `update team_people set status = 'declined', responded_at = now()
        where email = $1 and status = 'invited' and team_id <> $2`, [user.email, teamId]);
  });
}

async function decline(teamId, user) {
  const r = await db.query(
    `update team_people set status = 'declined', responded_at = now()
      where team_id = $1 and email = $2 and status = 'invited'`, [teamId, user.email]);
  if (!r.rowCount) throw new HttpError(404, 'no waiting request for your account');
}

async function removePerson(teamId, user, email) {
  await assertOpen();
  return db.tx(async c => {
    await lockAsCaptain(c, teamId, user);
    const played = await c.query(
      `select 1 from entry_members em join entry_rounds er on er.entry_id = em.entry_id
        where em.team_id = $1 and em.email = $2 and er.checked_in_at is not null limit 1`, [teamId, email]);
    if (played.rows.length) throw new HttpError(409, 'this person has already played an event and cannot be removed');
    // The Hackathon and the Flagship are for 3 or 4 players: a registered line-up cannot be cut below that.
    const short = (await c.query(
      `select ev.title, ev.min_size from entry_members em join events ev on ev.id = em.event_id
        where em.team_id = $1 and em.email = $2 and ev.category in ('hackathon', 'flagship')
          and (select count(*) from entry_members x where x.entry_id = em.entry_id) = ev.min_size limit 1`, [teamId, email])).rows[0];
    if (short) throw new HttpError(409, `${email} is in your ${short.title} line-up, which needs at least ${short.min_size} players. Take the team out of ${short.title} first (step 5), then remove them`);
    const r = await c.query(
      `update team_people set status = 'removed', responded_at = now()
        where team_id = $1 and email = $2 and role = 'member' and status in ('invited', 'accepted')`, [teamId, email]);
    if (!r.rowCount) throw new HttpError(404, 'this email is not in your team');
    await c.query('delete from entry_members where team_id = $1 and email = $2', [teamId, email]);
    await c.query(
      `delete from entries e where e.team_id = $1
          and not exists (select 1 from entry_members m where m.entry_id = e.id)`, [teamId]);
  });
}

/* ---------------- leaving a team ---------------- */
// Anyone in the team (the captain too) may leave while nothing has been paid for them:
// no approved payment and no payment under review covers them.
// The captain leaving: the next member (in the order they were added, as the team page lists them) becomes captain.
// The last person leaving: waiting requests and unsent payments are cancelled and the team is
// closed (deleted if it never had a pass order, otherwise kept empty for the records).
async function leave(teamId, user) {
  await assertOpen();
  return db.tx(async c => {
    const t = (await c.query('select id from teams where id = $1 for update', [teamId])).rows[0];
    if (!t) throw new HttpError(404, 'team not found');
    const me = (await c.query(
      `select tp.email, tp.role, tp.paid,
              exists (select 1 from payments p where p.team_id = tp.team_id and p.status = 'review'
                       and tp.email = any(p.emails)) as in_review
         from team_people tp
        where tp.team_id = $1 and tp.status = 'accepted' and (tp.email = $2 or tp.user_id = $3::uuid)
        limit 1`, [teamId, user.email, user.id])).rows[0];
    if (!me) throw new HttpError(404, 'you are not in this team');
    if (me.paid) throw new HttpError(409, 'your passes are paid, so you cannot leave this team. Contact the organisers if you must change teams');
    if (me.in_review) throw new HttpError(409, 'a payment that covers you is under review, so you cannot leave now. If the organisers reject it, you can leave');
    const played = await c.query(
      `select 1 from entry_members em join entry_rounds er on er.entry_id = em.entry_id
        where em.team_id = $1 and em.email = $2 and er.checked_in_at is not null limit 1`, [teamId, me.email]);
    if (played.rows.length) throw new HttpError(409, 'you have already played an event with this team and cannot leave');

    // an unsent payment that counted this person no longer fits the team
    await c.query(
      `update payments set status = 'cancelled' where team_id = $1 and status = 'awaiting' and $2 = any(emails)`,
      [teamId, me.email]);
    await c.query(
      `update team_people set status = 'removed', role = 'member', responded_at = now()
        where team_id = $1 and email = $2`, [teamId, me.email]);
    const shrunk = (await c.query('delete from entry_members where team_id = $1 and email = $2 returning entry_id', [teamId, me.email]))
      .rows.map(r => r.entry_id);
    await c.query( // only line-ups this person was in: one registered before a team size was raised stays
      `delete from entries e using events ev
        where e.team_id = $1 and ev.id = e.event_id and e.id = any($2)
          and (select count(*) from entry_members m where m.entry_id = e.id) < greatest(ev.min_size, 1)
          and not exists (select 1 from entry_rounds er where er.entry_id = e.id and er.checked_in_at is not null)`, [teamId, shrunk]);

    let newCaptain = null;
    let closed = false;
    if (me.role === 'captain') {
      const next = (await c.query(
        `select email, user_id from team_people where team_id = $1 and status = 'accepted'
          order by invited_at, responded_at nulls last limit 1`, [teamId])).rows[0];
      if (next) {
        // the new captain's account may still be marked as captain of a team they left before
        if (next.user_id) await c.query('update teams set captain_user_id = null where captain_user_id = $1 and id <> $2', [next.user_id, teamId]);
        await c.query('update teams set captain_user_id = $2 where id = $1', [teamId, next.user_id]);
        await c.query(`update team_people set role = 'captain' where team_id = $1 and email = $2`, [teamId, next.email]);
        newCaptain = next.email;
      } else {
        closed = true;
        await c.query(`update team_people set status = 'removed', responded_at = now() where team_id = $1 and status = 'invited'`, [teamId]);
        await c.query(`update payments set status = 'cancelled' where team_id = $1 and status = 'awaiting'`, [teamId]);
        const records = await c.query(
          `select 1 from orders where team_id = $1 union all select 1 from registrations where team_id = $1 limit 1`, [teamId]);
        if (records.rows.length) await c.query('update teams set captain_user_id = null where id = $1', [teamId]);
        else await c.query('delete from teams where id = $1', [teamId]);
      }
    }
    await c.query(`insert into audit_log (actor, action, details) values ($1, 'team.leave', $2)`,
      [me.email, JSON.stringify({ team_id: teamId, was_captain: me.role === 'captain', new_captain: newCaptain, team_closed: closed })]);
    return { team_id: teamId, new_captain: newCaptain, team_closed: closed };
  });
}

async function rename(teamId, user, name) {
  await assertOpen();
  return db.tx(async c => {
    await lockAsCaptain(c, teamId, user);
    await c.query('update teams set name = $2 where id = $1', [teamId, name]);
  });
}


// Checks the size rules and writes a team's entries for one event (replacing old ones).
// Used by the captain's planner and by the event desk. Returns the new entry ids.
async function writeEntries(c, teamId, ev, entries) {
  const eventId = ev.id;
  const ind = (await individualPassesOf(eventId, c)).length > 0;
  const allowed = new Set(await playersFor(c, teamId, eventId));
  const list = entries.map(e => [...new Set(e.map(x => String(x).trim().toLowerCase()))]).filter(e => e.length);
  if (list.length > ev.max_entries) {
    throw new HttpError(400, `${ev.title}: a team may send at most ${ev.max_entries} entr${ev.max_entries === 1 ? 'y' : 'ies'}`);
  }
  const seen = new Set();
  for (const e of list) {
    if (e.length < ev.min_size || e.length > ev.max_size) {
      throw new HttpError(400, `${ev.title}: each entry needs ${ev.min_size === ev.max_size ? ev.min_size : ev.min_size + ' to ' + ev.max_size} player${ev.max_size === 1 ? '' : 's'}`);
    }
    for (const email of e) {
      if (!allowed.has(email)) throw new HttpError(400, ind ? noWorkshop(email, ev) : `${email} is not a paid member of this team`);
      if (seen.has(email)) throw new HttpError(400, `${email} can play ${ev.title} only once`);
      seen.add(email);
    }
  }
  if (list.length && ev.capacity) {
    await c.query('select id from events where id = $1 for update', [eventId]);
    const n = (await c.query(
      `select count(*)::int as n from entries where event_id = $1 and team_id <> $2`, [eventId, teamId])).rows[0].n;
    if (n + list.length > ev.capacity) throw new HttpError(409, `${ev.title} is full (${ev.capacity} entries)`);
  }
  await c.query('delete from entries where team_id = $1 and event_id = $2', [teamId, eventId]);
  const groups = list.map((emails, i) => ({ id: ids.newEntryId(), label: LABELS[i], emails }));
  await insertEntryRows(c, teamId, eventId, groups);
  return groups.map(g => g.id);
}



/* ---------------- making a team on the site ---------------- */
// solo: PLAY ALONE (a team of one that sends no requests); otherwise PLAY WITH A TEAM.
async function createTeam(user, name, solo) {
  await assertOpen();
  return db.tx(async c => {
    await db.lockName(c, 'new-team:' + user.id); // a double click: the second one waits, then is told
    await c.query(`select team_id from team_people where email = $1 for update`, [user.email]);
    const mine = await c.query(
      `select team_id from team_people where email = $1 and status = 'accepted' limit 1`, [user.email]);
    if (mine.rows.length) throw new HttpError(409, 'you are already in a team');
    const taken = await c.query('select id from teams where captain_user_id = $1::uuid', [user.id]);
    if (taken.rows.length) throw new HttpError(409, 'you already captain a team');
    const id = ids.newTeamId();
    await c.query(
      `insert into teams (id, captain_user_id, name, qr_code, site_made, solo) values ($1, $2::uuid, $3, $4, true, $5)`,
      [id, user.id, name, ids.newQrCode(), !!solo]);
    await c.query(
      `insert into team_people (team_id, email, user_id, role, status, responded_at)
       values ($1, $2, $3::uuid, 'captain', 'accepted', now())`, [id, user.email, user.id]);
    // the captain's own waiting requests are cancelled (a solo player keeps them: they may still join a team)
    if (!solo) {
      await c.query(
        `update team_people set status = 'declined', responded_at = now()
          where email = $1 and status = 'invited' and team_id <> $2`, [user.email, id]);
    }
    return id;
  });
}

// Switch between playing alone and with a team (captain). To play alone the captain must be the only
// member; waiting requests are then cancelled. A team that has bought passes can switch to a team,
// but only people who already hold the same passes can then join (see joinBlock).
async function setSolo(teamId, user, solo) {
  await assertOpen();
  return db.tx(async c => {
    await lockAsCaptain(c, teamId, user);
    if (solo) {
      const n = (await c.query(
        `select count(*)::int as n from team_people where team_id = $1 and status = 'accepted'`, [teamId])).rows[0].n;
      if (n > 1) throw new HttpError(409, 'your team has members: remove them first to play alone');
      await c.query(`update team_people set status = 'removed', responded_at = now() where team_id = $1 and status = 'invited'`, [teamId]);
    }
    await c.query('update teams set solo = $2 where id = $1', [teamId, !!solo]);
  });
}

// Cancel a request the captain sent that is still waiting.
async function cancelInvite(teamId, user, email) {
  await assertOpen();
  return db.tx(async c => {
    await lockAsCaptain(c, teamId, user);
    const r = await c.query(
      `update team_people set status = 'removed', responded_at = now()
        where team_id = $1 and email = $2 and status = 'invited'`, [teamId, email]);
    if (!r.rowCount) throw new HttpError(404, 'no waiting request for this email');
  });
}

/* ---------------- registering for an event (one entry at a time) ---------------- */
function assertEventOpen(ev) {
  if (ev.register_until && Date.now() >= new Date(ev.register_until).getTime()) {
    throw new HttpError(409, `${ev.title} registration is closed`);
  }
}

// members: the emails who play this entry. A team may register again with the members left.
async function addEntry(teamId, user, eventId, members) {
  await assertOpen();
  return db.tx(async c => {
    await lockAsCaptain(c, teamId, user);
    const ev = await eventConfig(eventId, c);
    if (!ev) throw new HttpError(400, 'event_id: unknown event');
    const named = (await c.query(`select coalesce(trim(name), '') as name from teams where id = $1`, [teamId])).rows[0];
    if (!named || named.name.length < 2) throw new HttpError(409, 'give your team a name first (at the top of the team page), then register for events');
    if (!(await teamEventIds(teamId, c)).has(eventId)) throw new HttpError(403, 'this event is not in an approved pass of your team (events open once the organisers approve your payment)');
    assertEventOpen(ev);
    const list = [...new Set((members || []).map(x => String(x).trim().toLowerCase()).filter(Boolean))];
    const ind = (await individualPassesOf(eventId, c)).length > 0;
    const paid = new Set(await playersFor(c, teamId, eventId)); // individual pass: only its holders
    const already = new Set((await c.query(
      `select email from entry_members where team_id = $1 and event_id = $2`, [teamId, eventId])).rows.map(r => r.email));
    for (const e of list) {
      if (!paid.has(e)) throw new HttpError(400, ind ? noWorkshop(e, ev) : `${e} is not a paid member of your team`);
      if (already.has(e)) throw new HttpError(400, `${e} is already registered for ${ev.title}`);
    }
    const left = [...paid].filter(e => !already.has(e)).length;
    const sizeText = ev.min_size === ev.max_size ? `${ev.min_size}` : `${ev.min_size} to ${ev.max_size}`;
    if (list.length < ev.min_size || list.length > ev.max_size) {
      if (left < ev.min_size) {
        throw new HttpError(409, `${ev.title} needs ${ev.min_size} player${ev.min_size === 1 ? '' : 's'}. ${left === 0 ? 'No members are' : left + ' member' + (left === 1 ? ' is' : 's are')} left: more members required`);
      }
      throw new HttpError(400, `${ev.title}: pick ${sizeText} player${ev.max_size === 1 ? '' : 's'}`);
    }
    const labels = (await c.query('select label from entries where team_id = $1 and event_id = $2', [teamId, eventId])).rows.map(r => r.label);
    if (labels.length >= ev.max_entries) throw new HttpError(409, `${ev.title}: a team may register at most ${ev.max_entries} time${ev.max_entries === 1 ? '' : 's'}`);
    if (ev.capacity) {
      await c.query('select id from events where id = $1 for update', [eventId]);
      const n = (await c.query('select count(*)::int as n from entries where event_id = $1', [eventId])).rows[0].n;
      if (n >= ev.capacity) throw new HttpError(409, `${ev.title} is full (${ev.capacity} entries)`);
    }
    const label = LABELS.split('').find(l => !labels.includes(l));
    const id = ids.newEntryId();
    await insertEntryRows(c, teamId, eventId, [{ id, label, emails: list }]);
    return id;
  });
}

async function removeEntry(teamId, user, entryId) {
  await assertOpen();
  return db.tx(async c => {
    await lockAsCaptain(c, teamId, user);
    const e = (await c.query(
      `select e.id, ev.title, ev.register_until from entries e join events ev on ev.id = e.event_id
        where e.id = $1 and e.team_id = $2`, [entryId, teamId])).rows[0];
    if (!e) throw new HttpError(404, 'entry not found');
    assertEventOpen(e);
    const played = await c.query(
      `select 1 from entry_rounds where entry_id = $1 and (checked_in_at is not null or result is not null) limit 1`, [entryId]);
    if (played.rows.length) throw new HttpError(409, 'this entry has already played; it cannot be removed');
    await c.query('delete from entries where id = $1', [entryId]);
  });
}

/* ---------------- planner ---------------- */
async function eventConfig(eventId, c) {
  const run = c || db;
  const { rows } = await run.query(
    `select id, title, category, min_size, max_size, max_entries, capacity, register_until from events where id = $1`, [eventId]);
  return rows[0] || null;
}

// entries: array of arrays of emails. [] removes the team from the event.
async function savePlan(teamId, user, eventId, entries) {
  await assertOpen();
  return db.tx(async c => {
    await lockAsCaptain(c, teamId, user);
    const ev = await eventConfig(eventId, c);
    if (!ev) throw new HttpError(400, 'event_id: unknown event');
    if (!(await teamEventIds(teamId, c)).has(eventId)) throw new HttpError(403, 'this event is not in your team’s passes');
    assertEventOpen(ev);
    const played = await c.query(
      `select 1 from entries e join entry_rounds er on er.entry_id = e.id
        where e.team_id = $1 and e.event_id = $2 and (er.checked_in_at is not null or er.result is not null) limit 1`, [teamId, eventId]);
    if (played.rows.length) throw new HttpError(409, 'this event has already started for your team; the line-up is locked');

    await writeEntries(c, teamId, ev, entries);
  });
}

// The default line-up: the whole team cut to the size limit (solo events: one entry each).
function defaultGroups(ev, people) {
  if (ev.max_size === 1) return people.slice(0, ev.max_entries).map(p => [p]);
  if (people.length >= ev.min_size) return [people.slice(0, ev.max_size)];
  return [];
}

async function insertGroups(c, teamId, eventId, groups) {
  await insertEntryRows(c, teamId, eventId, groups.map((emails, i) => ({ id: ids.newEntryId(), label: LABELS[i], emails })));
}

// Online rounds (e.g. Hackathon Round 1, before the planner lock): every team that has
// this event in a paid pass but no line-up yet gets the default line-up, so it can be judged.
async function ensureDefaultEntries(eventId) {
  const { rows } = await db.query(
    `select distinct o.team_id from orders o join pass_events pe on pe.pass_id = o.pass_id
      where pe.event_id = $1 and o.status = 'paid' and o.team_id is not null
        and not exists (select 1 from entries e where e.team_id = o.team_id and e.event_id = $1)`, [eventId]);
  for (const r of rows) {
    await db.tx(async c => {
      await c.query('select id from teams where id = $1 for update', [r.team_id]);
      const has = await c.query('select 1 from entries where team_id = $1 and event_id = $2 limit 1', [r.team_id, eventId]);
      if (has.rows.length) return;
      const ev = await eventConfig(eventId, c);
      const people = (await c.query(
        `select email from team_people where team_id = $1 and status = 'accepted' and paid
          order by (role = 'captain') desc, invited_at`, [r.team_id])).rows.map(x => x.email);
      await insertGroups(c, r.team_id, eventId, defaultGroups(ev, people));
    });
  }
}

// Fills events the team left empty with a default entry, once, after the lock.
async function applyDefaultsIfLocked(teamId, at) {
  if (!(await isLocked(at))) return;
  const t = await db.query('select defaults_applied, site_made from teams where id = $1', [teamId]);
  if (!t.rows[0] || t.rows[0].defaults_applied) return;
  if (t.rows[0].site_made) return; // site teams register each event themselves; nothing is filled in for them
  await db.tx(async c => {
    const row = await c.query('select defaults_applied from teams where id = $1 for update', [teamId]);
    if (row.rows[0].defaults_applied) return;
    const people = (await c.query(
      `select email from team_people where team_id = $1 and status = 'accepted' and paid
        order by (role = 'captain') desc, invited_at`, [teamId])).rows.map(r => r.email);
    const evIds = [...(await teamEventIds(teamId, c))];
    const hasEntry = new Set((await c.query(
      'select distinct event_id from entries where team_id = $1', [teamId])).rows.map(r => r.event_id));
    const configs = new Map((await c.query(
      `select id, title, category, min_size, max_size, max_entries, capacity, register_until from events where id = any($1)`,
      [evIds])).rows.map(r => [r.id, r]));
    for (const eventId of evIds) {
      if (hasEntry.has(eventId)) continue;
      const ev = configs.get(eventId);
      if (!ev) continue;
      // a workshop: only the members who hold its pass
      const ind = (await individualPassesOf(eventId, c)).length > 0;
      const groups = defaultGroups(ev, ind ? await playersFor(c, teamId, eventId) : people);
      if (!groups.length) continue;
      if (ev.capacity) {
        await c.query('select id from events where id = $1 for update', [eventId]);
        const n = (await c.query('select count(distinct team_id)::int as n from entries where event_id = $1', [eventId])).rows[0].n;
        if (n >= ev.capacity) continue;
      }
      await insertGroups(c, teamId, eventId, groups);
    }
    await c.query('update teams set defaults_applied = true where id = $1', [teamId]);
  });
}

/* ---------------- full team view ---------------- */
async function teamView(teamId, viewer) {
  const at = await lockAt();
  await applyDefaultsIfLocked(teamId, at);
  // independent reads run side by side, each on its own pooled connection
  const [teamRes, peopleRes, passesRes, eventsRes, entriesRes, erRes, due, holders] = await Promise.all([
    db.query(
    `select t.id, t.name, t.qr_code, t.captain_user_id, t.form_team_id, t.solo from teams t where t.id = $1`, [teamId]),
    db.query(
    `select tp.email, tp.role, tp.status, tp.paid,
            -- a waiting request has no user id yet: their profile is found by email (for "Ragu hasn't accepted…")
            coalesce(tp.full_name, p.full_name,
                     case when tp.user_id is null then (select x.full_name from participants x where lower(x.email) = tp.email
                                                         order by x.updated_at desc limit 1) end) as full_name,
            coalesce(tp.college, p.college,
                     case when tp.user_id is null then (select x.college from participants x where lower(x.email) = tp.email
                                                         order by x.updated_at desc limit 1) end) as college,
            exists (select 1 from payments py where py.team_id = tp.team_id and py.status = 'review'
                     and tp.email = any(py.emails)) as in_review
       from team_people tp left join participants p on p.user_id = tp.user_id
      where tp.team_id = $1 and tp.status in ('invited', 'accepted')
      order by (tp.role = 'captain') desc, tp.invited_at`, [teamId]),
    db.query(
    `select pt.id, pt.title, bool_or(o.status = 'paid') as approved
       from orders o join pass_types pt on pt.id = o.pass_id
      where o.team_id = $1 and o.status in ${LIVE}
      group by pt.id, pt.title, pt.sort_order order by pt.sort_order`, [teamId]),
    db.query(
    `select e.id, e.title, e.category, e.min_size, e.max_size, e.max_entries, e.capacity, e.sort_order, e.register_until,
            bool_or(o.status = 'paid') as approved
       from orders o join pass_events pe on pe.pass_id = o.pass_id join events e on e.id = pe.event_id
      where o.team_id = $1 and o.status in ${LIVE}
      group by e.id order by e.sort_order`, [teamId]),
    db.query(
    `select e.id, e.event_id, e.label,
            coalesce((select json_agg(m.email order by m.email) from entry_members m where m.entry_id = e.id), '[]') as members
       from entries e where e.team_id = $1 order by e.event_id, e.label`, [teamId]),
    db.query(
    `select er.entry_id, er.round_no, er.checked_in_at, er.result
       from entry_rounds er join entries e on e.id = er.entry_id where e.team_id = $1`, [teamId]),
    passesDue(teamId),
    individualHolders(teamId)
  ]);
  const team = teamRes.rows[0];
  if (!team) throw new HttpError(404, 'team not found');
  const people = peopleRes.rows;
  const passes = passesRes.rows.map(p => ({ id: p.id, title: p.title, status: p.approved ? 'paid' : 'review' }));
  const events = eventsRes.rows;
  // Individual passes (the workshops): each belongs to the members who hold it. One a member
  // holds that the team never bought (e.g. bought while playing alone) still shows, with its events.
  const extraInd = [...holders.keys()].filter(id => !passes.some(p => p.id === id));
  if (extraInd.length) {
    const [pt, ev] = await Promise.all([
      db.query('select id, title from pass_types where id = any($1) order by sort_order', [extraInd]),
      db.query(
        `select e.id, e.title, e.category, e.min_size, e.max_size, e.max_entries, e.capacity, e.sort_order, e.register_until,
                true as approved
           from pass_events pe join events e on e.id = pe.event_id
          where pe.pass_id = any($1) and not (e.id = any($2::text[]))`, [extraInd, events.map(e => e.id)])
    ]);
    pt.rows.forEach(p => passes.push({ id: p.id, title: p.title, status: 'paid' }));
    events.push(...ev.rows);
    events.sort((a, b) => a.sort_order - b.sort_order);
  }
  for (const p of passes) {
    p.individual = isIndividual(p.id);
    if (p.individual) {
      p.holders = [...(holders.get(p.id) || [])];
    }
  }
  // event id → the individual passes that open it
  const indEvent = new Map();
  if (holders.size || passes.some(p => p.individual)) {
    (await db.query('select event_id, pass_id from pass_events where pass_id = any($1)', [INDIVIDUAL])).rows
      .forEach(r => { (indEvent.get(r.event_id) || indEvent.set(r.event_id, []).get(r.event_id)).push(r.pass_id); });
  }
  const evIds = events.map(e => e.id);
  const entries = entriesRes.rows;
  const er = erRes.rows;

  // waiting requests: what each invited person really holds (paid elsewhere, or bought and under review)
  // (and members who joined without every pass: what is left to pay for each)
  const invitedEmails = passes.length ? people.filter(p => p.status === 'invited' || !p.paid).map(p => p.email) : [];
  const [roundsRes, invitedState, titles, takenRes, passOfRes] = await Promise.all([
    evIds.length ? db.query(
      `select event_id, round_no, name, starts_at, ends_at, max_qualifiers, online, published_at
         from event_rounds where event_id = any($1) order by event_id, round_no`, [evIds]) : { rows: [] },
    heldAndReviewMany(invitedEmails),
    invitedEmails.length ? passTitles() : null,
    // seats: entries every team has registered, per event (shown as "seats left" on the event cards)
    evIds.length ? db.query(
      `select event_id, count(*)::int as n from entries where event_id = any($1) group by event_id`, [evIds]) : { rows: [] },
    evIds.length ? db.query(
      `select pe.event_id, pe.pass_id from pass_events pe join pass_types pt on pt.id = pe.pass_id
        where pe.event_id = any($1) and (pt.active or pt.id = any($2)) order by pt.sort_order`, [evIds, INDIVIDUAL]) : { rows: [] }
  ]);
  const rounds = roundsRes.rows;
  const takenBy = new Map(takenRes.rows.map(r => [r.event_id, r.n]));
  const passesOf = new Map();
  passOfRes.rows.forEach(r => { (passesOf.get(r.event_id) || passesOf.set(r.event_id, []).get(r.event_id)).push(r.pass_id); });

  const paidEmails = people.filter(p => p.status === 'accepted' && p.paid).map(p => p.email);
  const roundsBy = {};
  rounds.forEach(r => { (roundsBy[r.event_id] = roundsBy[r.event_id] || []).push(r); });
  const published = new Set(rounds.filter(r => r.published_at).map(r => r.event_id + '#' + r.round_no));

  const evOut = events.map(ev => {
    const myEntries = entries.filter(e => e.event_id === ev.id).map(e => ({
      id: e.id,
      label: e.label,
      members: e.members,
      rounds: er.filter(x => x.entry_id === e.id).map(x => ({
        round_no: x.round_no,
        played_at: x.checked_in_at,
        result: published.has(ev.id + '#' + x.round_no) ? x.result : null
      }))
    }));
    const playing = new Set(myEntries.flatMap(e => e.members));
    const ind = indEvent.get(ev.id);
    // an individual pass's event: only the members who hold that pass, and not those in the other workshop
    const elsewhere = ind && new Set(entries.filter(e => e.event_id !== ev.id && indEvent.has(e.event_id)).flatMap(e => e.members));
    const players = ind
      ? people.filter(p => p.status === 'accepted' && !elsewhere.has(p.email)
          && ind.some(id => (holders.get(id) || new Set()).has(p.email))).map(p => p.email)
      : paidEmails;
    const free = players.filter(e => !playing.has(e));
    const closed = !!ev.register_until && Date.now() >= new Date(ev.register_until).getTime();
    let can_register = !!ev.approved && !closed && myEntries.length < ev.max_entries && free.length >= ev.min_size;
    let note = null;
    if (!ev.approved) note = 'Opens once the organisers approve your payment';
    else if (closed) note = 'Registration for this event is closed';
    else if (myEntries.length >= ev.max_entries) note = 'Your team has registered the most entries allowed';
    else if (free.length < ev.min_size) {
      note = myEntries.length
        ? `${free.length === 0 ? 'No members are' : free.length + ' member' + (free.length === 1 ? ' is' : 's are')} left. ${ev.title} needs ${ev.min_size}: more members required`
        : ind
          ? `Only members who hold its pass can join ${ev.title}, and each person joins one workshop`
          : `${ev.title} needs at least ${ev.min_size} paid member${ev.min_size === 1 ? '' : 's'}: more members required`;
    }
    return {
      id: ev.id, title: ev.title, category: ev.category,
      min_size: ev.min_size, max_size: ev.max_size, max_entries: ev.max_entries, capacity: ev.capacity,
      taken: takenBy.get(ev.id) || 0, pass_ids: passesOf.get(ev.id) || [],
      register_until: ev.register_until, closed, status: ev.approved ? 'paid' : 'review',
      free_members: free, can_register, note,
      rounds: (roundsBy[ev.id] || []).map(r => ({
        round_no: r.round_no, name: r.name, starts_at: r.starts_at, ends_at: r.ends_at,
        max_qualifiers: r.max_qualifiers, online: r.online
      })),
      started: myEntries.some(e => e.rounds.some(r => r.played_at)),
      entries: myEntries
    };
  });

  // Time-overlap warnings (first rounds only), shown to the captain, never blocking.
  const firstRound = {};
  rounds.filter(r => r.round_no === 1 && r.starts_at && r.ends_at).forEach(r => { firstRound[r.event_id] = r; });
  const warnings = [];
  const byPerson = {};
  evOut.forEach(ev => ev.entries.forEach(e => e.members.forEach(m => { (byPerson[m] = byPerson[m] || []).push(ev); })));
  const nameOf = email => (people.find(p => p.email === email) || {}).full_name || email;
  Object.entries(byPerson).forEach(([email, evs]) => {
    for (let i = 0; i < evs.length; i++) for (let j = i + 1; j < evs.length; j++) {
      const a = firstRound[evs[i].id], b = firstRound[evs[j].id];
      if (a && b && new Date(a.starts_at) < new Date(b.ends_at) && new Date(b.starts_at) < new Date(a.ends_at)) {
        warnings.push(`${nameOf(email)}: ${evs[i].title} and ${evs[j].title} run at the same time`);
      }
    }
  });

  const accepted = people.filter(p => p.status === 'accepted');
  // ONE team QR, made once a payment is approved. Inside: the code the scanner looks up, plus the
  // team's details as plain text, so any phone camera also shows who the team is.
  const approvedPasses = passes.filter(p => p.status === 'paid');
  const nameOfP = p => p.full_name || p.email;
  // an individual pass names who holds it (in a team, only those members have it)
  const passLine = p => (p.individual
    ? p.title + ' (' + accepted.filter(x => p.holders.includes(x.email)).map(nameOfP).join(', ') + ')'
    : p.title);
  const shownPasses = approvedPasses.filter(p => !p.individual || p.holders.length);
  const qr = shownPasses.length ? await teamTicketQr(team.qr_code, team.solo ? [
    'PLAYER ' + accepted.map(nameOfP).join(', ') + ' · PLAYING ALONE · ' + team.id,
    'PASSES ' + shownPasses.map(p => p.title).join(' + ')
  ] : [
    'TEAM ' + (team.name || '(no name yet)') + ' · ' + team.id,
    'PASSES ' + shownPasses.map(passLine).join(' + '),
    'PEOPLE ' + accepted.map(p => nameOfP(p) + (p.role === 'captain' ? ' (captain)' : '')).join(', ')
  ]) : null;
  return {
    team: {
      id: team.id,
      form_team_id: team.form_team_id || null, // the Team ID from the Google Sheet (TP-001 …)
      name: team.name,
      solo: !!team.solo, // PLAY ALONE: no requests; only passes with a one-person event
      my_role: viewer.role,
      locked: !!at && Date.now() >= at.getTime(),
      lock_at: at,
      approved: shownPasses.length > 0,
      qr
    },
    // what a member who is not paid (or a waiting request) must pay to hold the team's passes
    // A waiting request counts only the passes that person does not hold yet (they may already hold them all).
    people: people.map(p => {
      let passesDueOut = null, holds = false;
      if (due.count && p.status === 'invited') {
        const cmp = compareWith(due, invitedState.held.get(p.email) || [], invitedState.review.get(p.email) || [], titles);
        holds = !cmp.missing.length;
        if (!holds) {
          passesDueOut = { count: cmp.missing.length, titles: cmp.missing, amount: cmp.missingAmount,
                           in_review: cmp.reviewing.length === cmp.missing.length,
                           pay_after: cmp.payAfter && !cmp.extra.length }; // may join now, paid for afterwards
        }
      } else if (due.count && !p.paid && !(p.in_review && p.status === 'accepted')) {
        const cmp = compareWith(due, invitedState.held.get(p.email) || [], [], titles);
        passesDueOut = cmp.missing.length
          ? { count: cmp.missing.length, titles: cmp.missing, amount: cmp.missingAmount }
          : { count: due.count, titles: due.titles, amount: due.per_person };
      }
      return {
        email: p.email, role: p.role, status: p.status, paid: !!p.paid, in_review: !!p.in_review && !p.paid,
        name: p.full_name || null, college: p.college || null,
        holds_passes: holds, // a waiting request from someone who already holds every pass of the team
        passes_due: passesDueOut,
        // individual passes (a workshop pass) this member holds
        individual_passes: p.status === 'accepted'
          ? passes.filter(x => x.individual && x.holders.includes(p.email)).map(x => x.title) : []
      };
    }),
    due_per_person: due,
    max_people: TEAM_MAX,
    passes,
    events: evOut,
    warnings,
    progress: {
      people: accepted.length,
      events_total: evOut.length,
      events_planned: evOut.filter(e => e.entries.length).length
    }
  };
}

module.exports = {
  TEAM_MAX, INDIVIDUAL, isIndividual, individualHolders, individualCanBuy, individualTaken, playersFor, lockAt, isLocked, assertOpen, lockAsCaptain, membership, requireMember,
  myTeams: cached('my_teams', myTeams, u => [u.email, u.id]),
  listInvites: cached('invites', listInvites),
  teamPassIds, teamEventIds, passesDue, personPasses, comparePasses, invite, accept, decline, leave, removePerson, rename, savePlan,
  createTeam, setSolo, cancelInvite, addEntry, removeEntry, inviteCode, joinByLink,
  applyDefaultsIfLocked, teamView, eventConfig, writeEntries, ensureDefaultEntries
};
