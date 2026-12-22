/* ==================================================================
   Event day: scanning the team QR at the gate and at event desks,
   rounds, results and undo.

   Gate      : one check-in per person per day (gate_checkins).
   Event desk: one check-in per entry per round (entry_rounds).
               Round 1: every entry of the event. Round n > 1: only
               entries the coordinator marked "qualified" in round n-1.
               A disqualified entry is blocked from later rounds.
   ================================================================== */
const db = require('../db');
const teams = require('./teams.service');
const { codeFromScan } = require('./qr.service');
const { HttpError } = require('../utils/errors');
const ids = require('../utils/ids');
const { QR_CODE_RE, TEAM_ID_RE } = require('../utils/ids');
const { cached } = require('./cache');

const DAYS = { day1: '2027-01-08', day2: '2027-01-09' };
const istDay = ts => (ts ? new Date(new Date(ts).getTime() + 5.5 * 3600e3).toISOString().slice(0, 10) : null);
const dayKeyOf = ts => Object.keys(DAYS).find(k => DAYS[k] === istDay(ts)) || null;

// The QR text ("ASTRANOVA27:<code>") or, for staff typing it in, the team id.
async function findTeam({ code, team_id }) {
  if (team_id) {
    if (!TEAM_ID_RE.test(team_id)) throw new HttpError(400, 'team_id: invalid');
    const { rows } = await db.query('select id, name from teams where id = $1', [team_id]);
    if (!rows[0]) throw new HttpError(404, 'team not found');
    return rows[0];
  }
  const c = codeFromScan(code);
  if (!QR_CODE_RE.test(c)) throw new HttpError(400, 'not an Astranova team QR');
  // one QR per pass (teams that paid on the site), or the older single team QR
  const byPass = await db.query(
    `select t.id, t.name, q.pass_id from team_pass_qr q join teams t on t.id = q.team_id where q.qr_code = $1`, [c]);
  if (byPass.rows[0]) return byPass.rows[0];
  const { rows } = await db.query('select id, name, null::text as pass_id from teams where qr_code = $1', [c]);
  if (!rows[0]) throw new HttpError(404, 'QR not recognised: this team does not exist');
  return rows[0];
}

// What the scanner shows for any team QR: the team, its people, and for the scanned pass
// (or every approved pass) each event with the line-ups the captain registered.
async function teamCard(team, people) {
  // the team's approved passes, plus individual passes (the Workshop Pass) its members hold
  const held = [...new Set(people.flatMap(p => p.holds || []))];
  const passes = (await db.query(
    `select pt.id, pt.title from pass_types pt
      where (pt.id in (select pass_id from orders where team_id = $1 and status = 'paid') or pt.id = any($3::text[]))
        and ($2::text is null or pt.id = $2)
      order by pt.sort_order`, [team.id, team.pass_id || null, held])).rows;
  const nameOf = email => (people.find(p => p.email === email) || {}).full_name || email;
  const out = [];
  // every pass's events and the team's line-ups: two queries in all, not two per pass
  const passIds = passes.map(p => p.id);
  const [allEvs, entries] = passIds.length ? await Promise.all([
    db.query(
      `select pe.pass_id, e.id, e.title, e.min_size, e.max_size from pass_events pe join events e on e.id = pe.event_id
        where pe.pass_id = any($1) order by e.sort_order`, [passIds]).then(r => r.rows),
    db.query(
      `select e.event_id, e.label,
              coalesce((select json_agg(m.email order by m.email) from entry_members m where m.entry_id = e.id), '[]') as members
         from entries e where e.team_id = $1
          and e.event_id in (select event_id from pass_events where pass_id = any($2))
        order by e.event_id, e.label`, [team.id, passIds]).then(r => r.rows)
  ]) : [[], []];
  for (const ps of passes) {
    const evs = allEvs.filter(e => e.pass_id === ps.id);
    const ind = teams.isIndividual(ps.id);
    out.push({
      id: ps.id, title: ps.title,
      // an individual pass: only these people hold it
      holders: ind ? people.filter(p => (p.holds || []).includes(ps.id)).map(p => p.full_name || p.email) : null,
      events: evs.map(ev => ({
        id: ev.id, title: ev.title, min_size: ev.min_size, max_size: ev.max_size,
        entries: entries.filter(x => x.event_id === ev.id).map(x => ({ label: x.label, players: x.members.map(nameOf) }))
      }))
    });
  }
  return {
    scanned_pass: team.pass_id ? (passes[0] ? passes[0].title : 'PASS NOT APPROVED') : null,
    people: people.map(p => ({ name: p.full_name || p.email, email: p.email, college: p.college, role: p.role, paid: !!p.entry,
                               individual_passes: p.hold_titles || [] })),
    passes: out
  };
}

async function getRound(eventId, roundNo) {
  const { rows } = await db.query(
    `select r.*, e.title as event_title from event_rounds r join events e on e.id = r.event_id
      where r.event_id = $1 and r.round_no = $2`, [eventId, roundNo]);
  if (!rows[0]) throw new HttpError(400, 'this event has no such round');
  return rows[0];
}

// The team's people. holds: the individual passes (the Workshop Pass) each one holds;
// entry: may enter at the gate (paid for the team's passes, or holds an individual pass).
async function accepted(teamId) {
  const [{ rows }, holders, titles] = await Promise.all([db.query(
    `select tp.email, tp.role, tp.paid, coalesce(tp.full_name, p.full_name) as full_name, coalesce(tp.college, p.college) as college
       from team_people tp left join participants p on p.user_id = tp.user_id
      where tp.team_id = $1 and tp.status = 'accepted'
      order by (tp.role = 'captain') desc, tp.invited_at`, [teamId]),
    teams.individualHolders(teamId),
    db.query('select id, title from pass_types where id = any($1)', [teams.INDIVIDUAL]).then(r => new Map(r.rows.map(x => [x.id, x.title])))
  ]);
  rows.forEach(p => {
    p.holds = [...holders].filter(([, set]) => set.has(p.email)).map(([id]) => id);
    p.hold_titles = p.holds.map(id => titles.get(id) || id);
    p.entry = !!p.paid || p.holds.length > 0;
  });
  return rows;
}

// Whether one entry may check in to this round, and why not.
function eligibility(entryRounds, round) {
  const mine = entryRounds.filter(x => x.round_no <= round.round_no);
  const here = mine.find(x => x.round_no === round.round_no);
  if (round.online) return { ok: false, code: 'online', reason: 'Online round: no check-in' };
  if (here && here.checked_in_at) return { ok: false, code: 'played', reason: `Already checked in for ${round.name}`, at: here.checked_in_at };
  if (mine.some(x => x.result === 'disqualified')) return { ok: false, code: 'disqualified', reason: 'Disqualified' };
  if (round.round_no > 1) {
    const prev = entryRounds.find(x => x.round_no === round.round_no - 1);
    if (!prev || prev.result !== 'qualified') return { ok: false, code: 'not_qualified', reason: `Not qualified for ${round.name}` };
  }
  return { ok: true };
}

async function entriesFor(teamId, eventId) {
  const { rows } = await db.query(
    `select e.id, e.label,
            coalesce((select json_agg(m.email order by m.email) from entry_members m where m.entry_id = e.id), '[]') as members,
            coalesce((select json_agg(json_build_object('round_no', r.round_no, 'checked_in_at', r.checked_in_at, 'result', r.result))
                        from entry_rounds r where r.entry_id = e.id), '[]') as rounds
       from entries e where e.team_id = $1 and e.event_id = $2 order by e.label`, [teamId, eventId]);
  return rows;
}

/* ---------------- lookup (what the scanner shows) ---------------- */
async function lookup(staffCtx, body) {
  const team = await findTeam(body);
  await teams.applyDefaultsIfLocked(team.id);
  const people = await accepted(team.id);
  const card = await teamCard(team, people);
  // pass titles; an individual pass (the Workshop Pass) names who holds it
  const passes = card.passes.map(p => (p.holders && p.holders.length ? p.title + ' (' + p.holders.join(', ') + ')' : p.title));
  if (team.pass_id) {
    // a per-pass QR: the scanned pass only; the other approved passes are still listed
    passes.length = 0;
    passes.push(...(await db.query(
      `select distinct pt.title, pt.sort_order from orders o join pass_types pt on pt.id = o.pass_id
        where o.team_id = $1 and o.status = 'paid' order by pt.sort_order`, [team.id])).rows.map(x => x.title));
  }
  const base = { team: { id: team.id, name: team.name, passes }, mode: body.mode, card };

  if (body.mode === 'gate') {
    const day = body.day;
    if (!DAYS[day]) throw new HttpError(400, 'day: use day1 or day2');
    const [g, teamScan] = await Promise.all([
      db.query(
        `select g.email, g.checked_in_at, g.team_id, t.name as team_name
           from gate_checkins g join teams t on t.id = g.team_id
          where g.day = $1 and g.email = any($2)`, [day, people.map(p => p.email)]).then(r => r.rows),
      db.query(
        `select min(checked_in_at) as at, (array_agg(checked_in_by order by checked_in_at))[1] as by
           from gate_checkins where team_id = $1 and day = $2`, [team.id, day]).then(r => r.rows[0])
    ]);
    return {
      ...base,
      day,
      team_scanned_at: teamScan.at, // set: this team already went through the gate today
      team_scanned_by: teamScan.by,
      people: people.map(p => {
        const hit = g.find(x => x.email === p.email);
        return {
          email: p.email, name: p.full_name, college: p.college, role: p.role, paid: !!p.entry,
          individual_passes: p.hold_titles,
          entered_at: hit ? hit.checked_in_at : null,
          entered_with: hit && hit.team_id !== team.id ? hit.team_name : null
        };
      })
    };
  }

  // event desk
  const round = await getRound(body.event_id, Number(body.round_no));
  const inPasses = (await teams.teamEventIds(team.id)).has(round.event_id);
  const nameOf = email => (people.find(p => p.email === email) || {}).full_name || email;
  const gateDay = dayKeyOf(round.starts_at);
  const entered = gateDay ? new Set((await db.query(
    `select email from gate_checkins where day = $1 and team_id is not null and email = any($2)`,
    [gateDay, people.map(p => p.email)])).rows.map(r => r.email)) : null;
  const list = inPasses ? await entriesFor(team.id, round.event_id) : [];
  // Round 1 at a desk: the coordinator picks who is playing now (any members of the team, within the
  // event's size). Planned players come pre-ticked. A team too small for the event is told so.
  let pick = null;
  if (inPasses && round.round_no === 1 && !round.online) {
    const ev = await teams.eventConfig(round.event_id);
    const solo = ev.max_size === 1;
    const planned = new Set(list.flatMap(e => e.members));
    const checked = new Set(list.filter(e => e.rounds.some(r => r.round_no === 1 && r.checked_in_at)).flatMap(e => e.members));
    // only paid members may play (an individual pass's event, e.g. the Workshop: only its holders)
    const players = new Set(await teams.playersFor(null, team.id, round.event_id));
    const paidCount = players.size;
    pick = {
      solo, min_size: ev.min_size, max_size: ev.max_size, max_entries: ev.max_entries,
      team_size: paidCount,
      unpaid: people.length - paidCount,
      enough: paidCount >= (solo ? 1 : ev.min_size),
      // one check-in per team per event round (solo events too); to change the players, undo it first
      locked: checked.size > 0,
      people: people.map(p => ({
        email: p.email, name: p.full_name || p.email, at_gate: entered ? entered.has(p.email) : null,
        planned: planned.has(p.email), checked_in: checked.has(p.email), paid: players.has(p.email)
      }))
    };
  }
  return {
    pick,
    create: pick && !list.length ? pick : null, // older scanner pages
    ...base,
    event: { id: round.event_id, title: round.event_title },
    round: { round_no: round.round_no, name: round.name, online: round.online },
    in_passes: inPasses,
    entries: list.map(e => {
      const el = eligibility(e.rounds, round);
      return {
        id: e.id, label: e.label,
        members: e.members.map(m => ({ email: m, name: nameOf(m), at_gate: entered ? entered.has(m) : null })),
        eligible: el.ok, code: el.code || 'ok', reason: el.reason || null, at: el.at || null,
        warning: entered && !e.members.some(m => entered.has(m)) ? 'Nobody from this entry checked in at the gate today' : null
      };
    })
  };
}

/* ---------------- gate check-in ---------------- */
async function gateCheckIn(staffCtx, body) {
  const team = await findTeam(body);
  const day = body.day;
  if (!DAYS[day]) throw new HttpError(400, 'day: use day1 or day2');
  const people = new Map((await accepted(team.id)).map(p => [p.email, p]));
  const emails = [...new Set((Array.isArray(body.emails) ? body.emails : []).map(e => String(e).toLowerCase()))];
  if (!emails.length) throw new HttpError(400, 'tick at least one person');
  for (const email of emails) {
    const p = people.get(email);
    if (!p) throw new HttpError(400, `${email} is not in this team`);
    // a member whose passes are not paid (approved) does not get in
    if (!p.entry) throw new HttpError(409, `NOT PAID: ${p.full_name || email} has passes left to pay and cannot enter`);
  }
  // ONE gate scan per team per day: whoever is ticked at that scan goes in; a second scan of the
  // same team QR (from any member's phone) is refused. A gate coordinator can undo to reopen it.
  return db.tx(async c => {
    await c.query('select id from teams where id = $1 for update', [team.id]);
    const prev = (await c.query(
      'select min(checked_in_at) as at from gate_checkins where team_id = $1 and day = $2', [team.id, day])).rows[0].at;
    if (prev) {
      const err = new HttpError(409, 'this team was already scanned at the gate today (one scan per team)');
      err.extra = { at: prev };
      throw err;
    }
    const out = [];
    for (const email of emails) {
      const r = await c.query(
        `insert into gate_checkins (email, day, team_id, checked_in_by) values ($1, $2, $3, $4)
         on conflict (email, day) do nothing returning checked_in_at`, [email, day, team.id, staffCtx.user.email]);
      out.push({ email, entered_now: !!r.rows[0] });
    }
    return { team_id: team.id, day, results: out };
  });
}

/* ---------------- event check-in ---------------- */
async function eventCheckIn(staffCtx, body) {
  const team = await findTeam(body);
  const round = await getRound(body.event_id, Number(body.round_no));
  if (!(await teams.teamEventIds(team.id)).has(round.event_id)) throw new HttpError(409, 'NOT IN THIS TEAM’S PASSES');
  return db.tx(async c => {
    // the team first, like createEntryAndCheckIn: two phones at one desk cannot both check the team in
    await c.query('select id from teams where id = $1 for update', [team.id]);
    const e = await c.query('select id from entries where id = $1 and team_id = $2 and event_id = $3 for update',
      [body.entry_id, team.id, round.event_id]);
    if (!e.rows[0]) throw new HttpError(404, 'this line-up was just changed or belongs to another team or event. Scan the QR again');
    const rr = (await c.query('select round_no, checked_in_at, result from entry_rounds where entry_id = $1', [body.entry_id])).rows;
    const el = eligibility(rr, round);
    if (!el.ok) {
      const err = new HttpError(409, el.reason);
      err.extra = { code: el.code, at: el.at || null };
      throw err;
    }
    await c.query(
      `insert into entry_rounds (entry_id, round_no, checked_in_at, checked_in_by) values ($1, $2, now(), $3)
       on conflict (entry_id, round_no) do update set checked_in_at = now(), checked_in_by = excluded.checked_in_by
        where entry_rounds.checked_in_at is null`, [body.entry_id, round.round_no, staffCtx.user.email]);
    return { ok: true, entry_id: body.entry_id, round_no: round.round_no };
  });
}

// Round 1 at a desk: the coordinator ticks who is playing NOW (any accepted members of the team).
// ONE check-in per team per event round: after it, the players are fixed (undo to change them).
// Team event: the ticked people become the team's entry (size rules apply) and are checked in.
// Solo event (e.g. Competitive Programming): each ticked person gets their own entry (up to the
//   event's limit per team) and all are checked in together.
const LABELS = 'ABCDEFGH';
async function createEntryAndCheckIn(staffCtx, body) {
  const team = await findTeam(body);
  const round = await getRound(body.event_id, Number(body.round_no));
  if (round.round_no !== 1 || round.online) throw new HttpError(409, 'players can be chosen only at Round 1 of a desk event');
  if (!(await teams.teamEventIds(team.id)).has(round.event_id)) throw new HttpError(409, 'NOT IN THIS TEAM’S PASSES');
  const emails = [...new Set((Array.isArray(body.emails) ? body.emails : []).map(e => String(e).trim().toLowerCase()))];
  if (!emails.length) throw new HttpError(400, 'tick who is playing');
  return db.tx(async c => {
    await c.query('select id from teams where id = $1 for update', [team.id]);
    const ev = await teams.eventConfig(round.event_id, c);
    const rows = (await c.query(
      `select email, paid from team_people where team_id = $1 and status = 'accepted'`, [team.id])).rows;
    // only paid members may play (an individual pass's event, e.g. the Workshop: only its holders)
    const people = await teams.playersFor(c, team.id, ev.id);
    const stranger = emails.find(e => !rows.some(r => r.email === e));
    if (stranger) throw new HttpError(400, `${stranger} is not in this team`);
    const unpaid = emails.find(e => !people.includes(e));
    if (unpaid) throw new HttpError(409, `NOT PAID: ${unpaid} has passes left to pay and cannot play`);
    if (ev.max_size > 1 && people.length < ev.min_size) {
      throw new HttpError(409, `NOT ENOUGH PAID MEMBERS: ${ev.title} needs at least ${ev.min_size}, this team has ${people.length}`);
    }
    const ent = (await c.query(
      `select e.id, e.label,
              coalesce((select json_agg(m.email) from entry_members m where m.entry_id = e.id), '[]') as members,
              exists (select 1 from entry_rounds r where r.entry_id = e.id and r.round_no = 1 and r.checked_in_at is not null) as checked
         from entries e where e.team_id = $1 and e.event_id = $2 order by e.label`, [team.id, ev.id])).rows;
    const checkIn = id => c.query(
      `insert into entry_rounds (entry_id, round_no, checked_in_at, checked_in_by) values ($1, 1, now(), $2)
       on conflict (entry_id, round_no) do update set checked_in_at = now(), checked_in_by = excluded.checked_in_by
        where entry_rounds.checked_in_at is null`, [id, staffCtx.user.email]);

    if (ent.some(e => e.checked)) {
      throw new HttpError(409, 'this team is already checked in for this round (one check-in per team). Undo it first to change players');
    }
    if (ev.max_size === 1) {
      if (emails.length > ev.max_entries) throw new HttpError(409, `${ev.title}: at most ${ev.max_entries} players from one team`);
      // the ticked players replace any planned ones; each plays alone
      await c.query('delete from entries where team_id = $1 and event_id = $2', [team.id, ev.id]);
      ent.length = 0;
      const done = [];
      for (const email of emails) {
        const has = ent.find(e => e.members.includes(email));
        if (has && has.checked) continue;
        let id = has && has.id;
        if (!id) {
          if (ent.length >= ev.max_entries) {
            throw new HttpError(409, `${ev.title}: at most ${ev.max_entries} players from one team`);
          }
          const used = new Set(ent.map(e => e.label));
          const label = [...LABELS].find(l => !used.has(l));
          id = ids.newEntryId();
          await c.query('insert into entries (id, team_id, event_id, label) values ($1, $2, $3, $4)', [id, team.id, ev.id, label]);
          await c.query('insert into entry_members (entry_id, team_id, event_id, email) values ($1, $2, $3, $4)', [id, team.id, ev.id, email]);
          ent.push({ id, label, members: [email], checked: true });
        }
        await checkIn(id);
        done.push(id);
      }
      if (!done.length) throw new HttpError(409, 'everyone ticked is already checked in');
      return { ok: true, entries: done, round_no: 1 };
    }

    const made = await teams.writeEntries(c, team.id, ev, [emails]); // size rules + event capacity
    for (const id of made) await checkIn(id);
    return { ok: true, entries: made, round_no: 1 };
  });
}

async function undoEventCheckIn(staffCtx, entryId, roundNo) {
  const r = await db.query(
    `delete from entry_rounds where entry_id = $1 and round_no = $2 and result is null returning entry_id`, [entryId, roundNo]);
  if (!r.rowCount) throw new HttpError(409, 'nothing to undo, or a result is already set (clear the result first)');
}

async function undoGate(staffCtx, email, day) {
  const r = await db.query('delete from gate_checkins where email = $1 and day = $2', [email, day]);
  if (!r.rowCount) throw new HttpError(404, 'no gate check-in to undo');
}

async function entryEvent(entryId) {
  const { rows } = await db.query('select event_id from entries where id = $1', [entryId]);
  if (!rows[0]) throw new HttpError(404, 'entry not found');
  return rows[0].event_id;
}

/* ---------------- results ---------------- */
async function resultsList(eventId, roundNo) {
  const round = await getRound(eventId, roundNo);
  if (round.online && Number(roundNo) === 1) await require('./teams.service').ensureDefaultEntries(eventId);
  const prev = roundNo > 1
    ? `and exists (select 1 from entry_rounds p where p.entry_id = e.id and p.round_no = ${Number(roundNo) - 1} and p.result = 'qualified')`
    : '';
  const playedOnly = round.online ? prev : 'and r.checked_in_at is not null';
  const { rows } = await db.query(
    `select e.id, e.label, t.id as team_id, t.name as team_name,
            coalesce((select json_agg(coalesce(tp.full_name, p.full_name, m.email) order by m.email)
                        from entry_members m
                        left join team_people tp on tp.team_id = m.team_id and tp.email = m.email
                        left join participants p on p.user_id = tp.user_id
                       where m.entry_id = e.id), '[]') as members,
            r.checked_in_at, r.result
       from entries e
       join teams t on t.id = e.team_id
       left join entry_rounds r on r.entry_id = e.id and r.round_no = $2
      where e.event_id = $1 ${playedOnly}
      order by t.name, e.label`, [eventId, roundNo]);
  const qualified = rows.filter(r => r.result === 'qualified').length;
  if (eventId === 'hackathon') {
    // what each team sent on the hackathon site (Round 1)
    const subs = await db.query(
      `select team_id, statement_id, statement_title, project_title, live_url, repo_url, ppt_url, updated_at
         from hackathon_submissions where team_id = any($1)`, [rows.map(r => r.team_id)]).catch(() => ({ rows: [] }));
    const by = {};
    subs.rows.forEach(s => { by[s.team_id] = s; });
    rows.forEach(r => { r.submission = by[r.team_id] || null; });
  }
  return {
    event: { id: eventId, title: round.event_title },
    round: { round_no: round.round_no, name: round.name, online: round.online, max_qualifiers: round.max_qualifiers, published_at: round.published_at },
    qualified,
    entries: rows
  };
}

async function setResult(staffCtx, eventId, roundNo, entryId, result) {
  const round = await getRound(eventId, roundNo);
  if (result !== null && !['qualified', 'not_qualified', 'disqualified'].includes(result)) throw new HttpError(400, 'result: invalid');
  return db.tx(async c => {
    await c.query('select 1 from event_rounds where event_id = $1 and round_no = $2 for update', [eventId, roundNo]);
    const e = await c.query('select id from entries where id = $1 and event_id = $2', [entryId, eventId]);
    if (!e.rows[0]) throw new HttpError(404, 'entry not found for this event');
    const row = (await c.query('select checked_in_at from entry_rounds where entry_id = $1 and round_no = $2', [entryId, roundNo])).rows[0];
    if (!round.online && !(row && row.checked_in_at)) throw new HttpError(409, 'this entry has not played this round');
    if (result === 'qualified' && round.max_qualifiers) {
      const n = (await c.query(
        `select count(*)::int as n from entry_rounds r join entries e on e.id = r.entry_id
          where e.event_id = $1 and r.round_no = $2 and r.result = 'qualified' and r.entry_id <> $3`,
        [eventId, roundNo, entryId])).rows[0].n;
      if (n >= round.max_qualifiers) throw new HttpError(409, `${round.name} allows only ${round.max_qualifiers} qualifiers`);
    }
    await c.query(
      `insert into entry_rounds (entry_id, round_no, result, result_by, result_at) values ($1, $2, $3, $4, now())
       on conflict (entry_id, round_no) do update set result = excluded.result, result_by = excluded.result_by, result_at = now()`,
      [entryId, roundNo, result, staffCtx.user.email]);
  });
}

async function publish(eventId, roundNo, on) {
  await getRound(eventId, roundNo);
  await db.query(`update event_rounds set published_at = ${on ? 'now()' : 'null'} where event_id = $1 and round_no = $2`, [eventId, roundNo]);
}

async function searchTeams(q) {
  const s = '%' + String(q || '').trim().toLowerCase().replace(/[%_]/g, '') + '%';
  if (s.length < 4) return [];
  const { rows } = await db.query(
    `select distinct t.id, t.name
       from teams t join team_people tp on tp.team_id = t.id and tp.status = 'accepted'
       left join participants p on p.user_id = tp.user_id
      where lower(t.name) like $1 or lower(t.id) like $1 or lower(coalesce(t.form_team_id, '')) like $1 or tp.email like $1
         or lower(coalesce(tp.full_name, p.full_name, '')) like $1 or coalesce(tp.phone, '') like $1
      order by t.name limit 20`, [s]);
  return rows;
}

module.exports = {
  DAYS, findTeam, lookup, gateCheckIn, eventCheckIn, createEntryAndCheckIn, undoEventCheckIn, undoGate, entryEvent,
  resultsList: cached('results', resultsList, (e, r) => [e, Number(r)]), setResult, publish,
  searchTeams: cached('team_search', searchTeams, q => [String(q || '').trim().toLowerCase()])
};
