/* ==================================================================
   Registrations from the Google Forms (no online payment).

   1. A team fills its pass's Google Form (members, events, UPI UTR,
      payment screenshot). The sheet's Apps Script sends the response
      here: it is saved as a PENDING registration. Nothing else happens.
   2. An admin checks the payment (UTR + screenshot) on admin.html and
      presses APPROVE or REJECT.
   3. APPROVE makes the pass real, in one transaction:
        - the team is found (Team ID typed in the form → the sheet's Team ID
          → same captain email) or made, with its ONE team QR;
        - every person from the form joins the team (accepted), with their
          name, phone, college and register number;
        - a 'paid' order adds the pass, so its events unlock;
        - the form's line-up becomes the team's entries (when it fits the
          event's size rules; otherwise the captain plans it on team.html).
      Until then the team has no QR and no events.
   A response edited after the decision is not applied: it is flagged.
   ================================================================== */
const crypto = require('crypto');
const db = require('../db');
const ids = require('../utils/ids');
const teams = require('./teams.service');
const { ticketQr } = require('./qr.service');
const { HttpError } = require('../utils/errors');

const SLOTS = ['Captain', 'Member 2', 'Member 3', 'Member 4'];
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const TEAM_MAX = teams.TEAM_MAX;

const clean = (v, max) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
const key = s => String(s || '').toUpperCase().replace(/\(.*?\)/g, '').replace(/[^A-Z0-9]+/g, '');

/* ---------------- 1. a response from the sheet ---------------- */

// Checks and tidies one response. Problems that the admin should see (not the sheet) are kept as notes.
function readSubmission(b) {
  const bad = m => { throw new HttpError(400, m); };
  const source = clean(b.source, 40);
  if (!/^[A-Za-z0-9_ -]{1,30}#\d{1,6}$/.test(source)) bad('source: expected like FR_TECH#12');
  const pass = clean(b.pass, 40).toLowerCase();
  if (!pass) bad('pass: required');
  const teamName = clean(b.team_name, 50);
  if (!teamName) bad('team_name: required');

  if (!Array.isArray(b.people) || !b.people.length) bad('people: required');
  const people = b.people.slice(0, 4).map(p => ({
    slot: SLOTS.includes(clean(p.slot, 20)) ? clean(p.slot, 20) : '',
    name: clean(p.name, 60),
    email: clean(p.email, 254).toLowerCase(),
    phone: clean(p.phone, 20).replace(/[^\d+]/g, ''),
    college: clean(p.college, 100),
    reg_no: clean(p.reg_no, 30)
  })).filter(p => p.slot && (p.name || p.email));
  const captain = people.find(p => p.slot === 'Captain');
  if (!captain || !EMAIL_RE.test(captain.email)) bad('captain email: missing or invalid');
  people.forEach(p => { p.role = p.slot === 'Captain' ? 'captain' : 'member'; });

  const lineup = {};
  if (b.lineup && typeof b.lineup === 'object') {
    for (const [ev, slots] of Object.entries(b.lineup).slice(0, 30)) {
      const list = (Array.isArray(slots) ? slots : String(slots || '').split(','))
        .map(s => clean(s, 20)).filter(s => SLOTS.includes(s));
      if (list.length) lineup[clean(ev, 80)] = [...new Set(list)];
    }
  }
  const utr = clean(b.utr, 40).replace(/\s/g, '');
  if (!/^[A-Za-z0-9]{4,40}$/.test(utr)) bad('utr: letters and numbers only');
  const shot = clean(b.screenshot_url, 500);
  const tid = v => clean(v, 20).toUpperCase() || null;
  return {
    source, pass, teamName, people, captainEmail: captain.email, lineup, utr,
    screenshot: /^https:\/\//.test(shot) ? shot : null,
    formEmail: clean(b.form_email, 254).toLowerCase() || null,
    formTeamId: tid(b.form_team_id),
    existingTeamId: tid(b.existing_team_id),
    submittedAt: b.submitted_at && !isNaN(new Date(b.submitted_at)) ? new Date(b.submitted_at) : new Date()
  };
}

// Saves (or, while still pending, updates) one response. Returns { id, status }.
async function saveSubmission(body) {
  const s = readSubmission(body || {});
  const pass = await db.query('select id from pass_types where id = $1', [s.pass]);
  if (!pass.rows[0]) throw new HttpError(400, `pass: unknown pass "${s.pass}"`);
  const vals = [ids.newRegistrationId(), s.source, s.pass, s.formTeamId, s.existingTeamId, s.teamName, s.captainEmail,
    JSON.stringify(s.people), JSON.stringify(s.lineup), s.utr, s.screenshot, s.formEmail, s.submittedAt];
  const { rows } = await db.query(
    `insert into registrations as r (id, source, pass_id, form_team_id, existing_team_id, team_name, captain_email,
                                     people, lineup, utr, screenshot_url, form_email, submitted_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10, $11, $12, $13)
     on conflict (source) do update set
       pass_id = excluded.pass_id, form_team_id = excluded.form_team_id, existing_team_id = excluded.existing_team_id,
       team_name = excluded.team_name, captain_email = excluded.captain_email, people = excluded.people,
       lineup = excluded.lineup, utr = excluded.utr, screenshot_url = excluded.screenshot_url,
       form_email = excluded.form_email, updated_at = now()
      where r.status = 'pending'
     returning id, status`, vals);
  if (rows[0]) return rows[0];
  // Already approved or rejected: keep the decision, flag the edit for the admin.
  const r = await db.query(
    `update registrations set edited_after = now() where source = $1 returning id, status`, [s.source]);
  return r.rows[0];
}

/* ---------------- 2. lists ---------------- */

const LIST_COLS = `
  r.id, r.source, r.pass_id, pt.title as pass_title, pt.amount::text as amount, r.form_team_id, r.existing_team_id,
  r.team_name, r.captain_email, r.people, r.lineup, r.utr, r.screenshot_url, r.form_email,
  r.submitted_at, r.updated_at, r.status, r.decided_by, r.decided_at, r.reason, r.notes, r.edited_after,
  r.team_id, r.order_id,
  exists (select 1 from registrations x where upper(x.utr) = upper(r.utr) and x.id <> r.id and x.status <> 'rejected') as duplicate_utr`;

// The team an approval would join (or null: a new team).
const JOINS = `
  coalesce(
    (select t.id from teams t where t.form_team_id = r.existing_team_id),
    (select t.id from teams t where t.form_team_id = r.form_team_id),
    (select tp.team_id from team_people tp where tp.role = 'captain' and tp.email = r.captain_email limit 1))`;

async function adminList(status) {
  const where = ['pending', 'approved', 'rejected'].includes(status) ? 'where r.status = $1' : '';
  const { rows } = await db.query(
    `select ${LIST_COLS},
            case when r.status = 'pending' then ${JOINS} end as joins_team,
            (select t.name from teams t where t.id = case when r.status = 'pending' then ${JOINS} else r.team_id end) as joins_team_name
       from registrations r join pass_types pt on pt.id = r.pass_id
       ${where}
      order by (r.status = 'pending') desc, r.submitted_at ${where ? 'asc' : 'desc'}
      limit 500`, where ? [status] : []);
  const counts = (await db.query(
    `select status, count(*)::int as n from registrations group by status`)).rows
    .reduce((o, x) => ({ ...o, [x.status]: x.n }), { pending: 0, approved: 0, rejected: 0 });
  return { counts, registrations: rows };
}

// What a signed-in player sees: responses where they are captain, a member, or filled the form.
async function mine(user) {
  const { rows } = await db.query(
    `select r.id, r.pass_id, pt.title as pass_title, pt.amount::text as amount, r.team_name, r.status,
            r.reason, r.submitted_at, r.decided_at, r.team_id, r.form_team_id, r.utr
       from registrations r join pass_types pt on pt.id = r.pass_id
      where r.captain_email = $1 or r.form_email = $1 or r.people @> jsonb_build_array(jsonb_build_object('email', $1::text))
      order by r.submitted_at desc limit 20`, [user.email]);
  return rows;
}

// For the sheet: every decision, so the Apps Script can fill its Payment status column.
async function decisions() {
  const { rows } = await db.query(
    `select source, status, team_id, decided_by, decided_at, reason from registrations
      where status <> 'pending' order by decided_at`);
  return rows;
}

// For the sheet's QR email: the team, its people, its passes and the team QR picture.
async function teamCard(teamId) {
  const team = (await db.query('select id, name, form_team_id, qr_code from teams where id = $1', [teamId])).rows[0];
  if (!team) throw new HttpError(404, 'team not found');
  const people = (await db.query(
    `select tp.email, tp.role, coalesce(tp.full_name, p.full_name) as name
       from team_people tp left join participants p on p.user_id = tp.user_id
      where tp.team_id = $1 and tp.status = 'accepted'
      order by (tp.role = 'captain') desc, tp.invited_at`, [teamId])).rows;
  const passes = (await db.query(
    `select pt.title from orders o join pass_types pt on pt.id = o.pass_id
      where o.team_id = $1 and o.status = 'paid' order by pt.sort_order`, [teamId])).rows.map(r => r.title);
  const qr = await ticketQr(team.qr_code); // data:image/png;base64,…
  return {
    team: { id: team.id, name: team.name, form_team_id: team.form_team_id },
    people, passes,
    qr_png_base64: qr.replace(/^data:image\/png;base64,/, '')
  };
}

/* ---------------- 3. decisions ---------------- */

async function lockPending(c, id) {
  const r = (await c.query('select * from registrations where id = $1 for update', [id])).rows[0];
  if (!r) throw new HttpError(404, 'registration not found');
  if (r.status !== 'pending') throw new HttpError(409, `this registration is already ${r.status}`);
  return r;
}

async function findTeam(c, r) {
  const one = async (sql, p) => ((await c.query(sql, p)).rows[0] || {}).id || null;
  return (r.existing_team_id && await one('select id from teams where form_team_id = $1', [r.existing_team_id]))
    || (r.form_team_id && await one('select id from teams where form_team_id = $1', [r.form_team_id]))
    || await one(`select tp.team_id as id from team_people tp where tp.role = 'captain' and tp.email = $1 limit 1`, [r.captain_email]);
}

async function approve(actor, id) {
  return db.tx(async c => {
    const r = await lockPending(c, id);
    const people = (r.people || []).filter(p => p.email);
    const emails = people.map(p => p.email);
    const dupe = emails.find((e, i) => emails.indexOf(e) !== i);
    if (dupe) throw new HttpError(409, `${dupe} appears twice in this form. Reject it and ask the team to fill it again.`);
    const bad = people.find(p => !EMAIL_RE.test(p.email));
    if (bad) throw new HttpError(409, `${bad.slot}: "${bad.email}" is not a valid email`);
    const pass = (await c.query('select id, title, amount from pass_types where id = $1', [r.pass_id])).rows[0];

    // The team: an existing one (second pass) or a new one with its QR.
    let teamId = await findTeam(c, r);
    let created = false;
    if (teamId) {
      await c.query('select id from teams where id = $1 for update', [teamId]);
      const has = await c.query(
        `select 1 from orders where team_id = $1 and pass_id = $2 and status = 'paid' limit 1`, [teamId, r.pass_id]);
      if (has.rows.length) throw new HttpError(409, `team ${teamId} already has the ${pass.title}`);
      if (r.form_team_id) {
        await c.query(
          `update teams set form_team_id = $2 where id = $1 and form_team_id is null
              and not exists (select 1 from teams x where x.form_team_id = $2)`, [teamId, r.form_team_id]);
      }
    } else {
      teamId = ids.newTeamId();
      const used = r.form_team_id && (await c.query('select 1 from teams where form_team_id = $1', [r.form_team_id])).rows.length;
      await c.query(
        `insert into teams (id, captain_user_id, name, qr_code, form_team_id) values ($1, null, $2, $3, $4)`,
        [teamId, r.team_name.slice(0, 50), ids.newQrCode(), used ? null : r.form_team_id]);
      created = true;
    }

    // People: everyone on the form joins (accepted). Details are refreshed from the form.
    const have = new Map((await c.query(
      'select email, role, status from team_people where team_id = $1', [teamId])).rows.map(x => [x.email, x]));
    for (const p of people) {
      const cur = have.get(p.email);
      const role = cur ? cur.role : (created && p.role === 'captain' ? 'captain' : 'member');
      await c.query(
        `insert into team_people (team_id, email, role, status, responded_at, full_name, phone, college, reg_no)
         values ($1, $2, $3, 'accepted', now(), $4, $5, $6, $7)
         on conflict (team_id, email) do update set
           status = 'accepted', responded_at = coalesce(team_people.responded_at, now()),
           full_name = excluded.full_name, phone = excluded.phone, college = excluded.college, reg_no = excluded.reg_no`,
        [teamId, p.email, role, p.name || null, p.phone || null, p.college || null, p.reg_no || null]);
    }
    const n = (await c.query(
      `select count(*)::int as n from team_people where team_id = $1 and status in ('invited', 'accepted')`, [teamId])).rows[0].n;
    if (n > TEAM_MAX) throw new HttpError(409, `team ${teamId} would have ${n} people (at most ${TEAM_MAX}). Remove someone first, or reject.`);

    // The pass: a 'paid' order unlocks its events.
    const orderId = ids.newOrderId();
    await c.query(
      `insert into orders (id, user_id, email, pass_id, amount, status, txnid, payment_mode, paid_at, team_id, registration_id)
       values ($1, null, $2, $3, $4, 'paid', $5, 'UPI · form', now(), $6, $7)`,
      [orderId, r.captain_email, r.pass_id, pass.amount, r.utr, teamId, r.id]);

    // The form's line-up → entries (only where it fits; the rest stays for the planner).
    const notes = [];
    const evs = (await c.query(
      `select e.id, e.title, e.category, e.min_size, e.max_size, e.max_entries, e.capacity
         from pass_events pe join events e on e.id = pe.event_id where pe.pass_id = $1`, [r.pass_id])).rows;
    const bySlot = new Map(people.map(p => [p.slot, p.email]));
    for (const [title, slots] of Object.entries(r.lineup || {})) {
      const ev = evs.find(e => key(e.title) === key(title));
      if (!ev) { notes.push(`${title}: not an event of this pass`); continue; }
      const chosen = [...new Set(slots.map(s => bySlot.get(s)).filter(Boolean))];
      if (!chosen.length) { notes.push(`${ev.title}: ticked members were not on the form`); continue; }
      const exists = await c.query('select 1 from entries where team_id = $1 and event_id = $2 limit 1', [teamId, ev.id]);
      if (exists.rows.length) { notes.push(`${ev.title}: already planned, kept`); continue; }
      try {
        await teams.writeEntries(c, teamId, ev, ev.max_size === 1 ? chosen.map(e => [e]) : [chosen]);
      } catch (err) {
        if (!(err instanceof HttpError)) throw err;
        notes.push(err.message + ' (left for the captain to plan)');
      }
    }

    await c.query(
      `update registrations set status = 'approved', decided_by = $2, decided_at = now(), team_id = $3, order_id = $4,
              notes = $5, reason = null
        where id = $1`, [r.id, actor, teamId, orderId, notes.join(' · ') || null]);
    return { id: r.id, team_id: teamId, new_team: created, order_id: orderId, notes };
  });
}

async function reject(actor, id, reason) {
  const why = clean(reason, 200);
  if (!why) throw new HttpError(400, 'reason: say why, the team sees it');
  return db.tx(async c => {
    await lockPending(c, id);
    await c.query(
      `update registrations set status = 'rejected', decided_by = $2, decided_at = now(), reason = $3 where id = $1`,
      [id, actor, why]);
    return { id, status: 'rejected' };
  });
}

// A rejection made by mistake goes back to pending.
async function reopen(actor, id) {
  const r = await db.query(
    `update registrations set status = 'pending', decided_by = null, decided_at = null, reason = null
      where id = $1 and status = 'rejected' returning id`, [id]);
  if (!r.rowCount) throw new HttpError(409, 'only a rejected registration can be reopened');
  return { id, status: 'pending' };
}

/* ---------------- the sheet's secret ---------------- */

function checkSecret(req, secret) {
  const got = String(req.get('x-form-secret') || '');
  const h = s => crypto.createHash('sha256').update(s).digest();
  if (!secret) throw new HttpError(503, 'FORM_SECRET is not set on the server');
  if (!got || !crypto.timingSafeEqual(h(got), h(secret))) throw new HttpError(401, 'wrong form secret');
}

module.exports = { saveSubmission, adminList, mine, decisions, teamCard, approve, reject, reopen, checkSecret, readSubmission };
