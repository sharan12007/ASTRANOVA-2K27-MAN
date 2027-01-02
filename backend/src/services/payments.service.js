/* ==================================================================
   Passes bought on the website (no payment gateway, no Google Form).

   1. The captain ticks one or more passes. Every member holds the same
      passes, so the amount is (sum of the pass prices) x (members).
      The price is the one at that moment (offers: pricing.js).
      A few random paise make each open payment's amount unique, so the
      treasurer can tell payments apart in the bank app.
   2. The site shows a UPI QR with that exact amount and the payment id as
      the note. The captain pays, then types the 12-digit UTR and uploads
      the payment screenshot on the team page.
   3. The payment is UNDER REVIEW. The sheet's script copies it to the
      SITE PAYMENTS tab (team, captain, members, UTR, amount) and saves
      the screenshot in Google Drive.
   4. The treasurers check every payment by hand (7 January) and approve
      or reject it on the admin page. Approved: the members can play, the
      passes' events open for registration and each pass gets its own
      team QR. Rejected: the team sees why and can pay again.
   A member who joins after the team bought passes pays for all of the
   team's passes ("members" payment) before they can be picked for events.
   ================================================================== */
const crypto = require('crypto');
const db = require('../db');
const ids = require('../utils/ids');
const teams = require('./teams.service');
const { HttpError } = require('../utils/errors');
const { cached } = require('./cache');
const pricing = require('./pricing');

const OPEN = `('awaiting', 'review')`;          // payments that still hold their unique amount

/* ---------------- settings ---------------- */
async function setting(key, c) {
  const run = c || db;
  const { rows } = await run.query('select value from app_settings where key = $1', [key]);
  return rows[0] ? rows[0].value : '';
}

// The treasurer's UPI ID (Kavitha, 20 Dec). The admin page can change it; empty there means this one.
const DEFAULT_UPI = { upi_id: 'prasannaadithyaa28@okhdfcbank', upi_name: 'Prasanna Adithyaa R' };

async function upiSettings() {
  // both values in one query
  const { rows } = await db.query(`select key, value from app_settings where key in ('upi_id', 'upi_name')`);
  const val = k => String((rows.find(r => r.key === k) || {}).value || '').trim();
  const id = val('upi_id');
  if (!id) return { ...DEFAULT_UPI };
  return { upi_id: id, upi_name: val('upi_name') || DEFAULT_UPI.upi_name };
}

async function saveUpiSettings(actor, upiId, upiName) {
  const id = String(upiId || '').trim();
  const name = String(upiName || '').replace(/\s+/g, ' ').trim().slice(0, 40) || DEFAULT_UPI.upi_name;
  if (id && !/^[A-Za-z0-9._-]{2,64}@[A-Za-z0-9.-]{2,40}$/.test(id)) throw new HttpError(400, 'upi_id: looks like name@bank');
  for (const [k, v] of [['upi_id', id], ['upi_name', name]]) {
    await db.query(`insert into app_settings (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value`, [k, v]);
  }
  await db.query(`insert into audit_log (actor, action, details) values ($1, 'payment settings', $2)`,
    [actor, JSON.stringify({ upi_id: id, upi_name: name })]);
  return { upi_id: id, upi_name: name };
}

function upiLink(upi, p) {
  const q = new URLSearchParams({ pa: upi.upi_id, pn: upi.upi_name, am: Number(p.amount).toFixed(2), cu: 'INR', tn: p.id });
  return 'upi://pay?' + q.toString().replace(/\+/g, '%20');
}

/* ---------------- which passes a team may add ---------------- */
// held: pass ids the team already has (paid or under review); members: people in the team (accepted).
// Returns why a pass cannot be added, or ''.
// A pass opens once the team is big enough for at least one of its events (min_team): Tech, Non-Tech and the
// Workshop for one person, the Hackathon and the Flagship for a team of 3 or 4. Checked BEFORE anything is paid.
function teamTooSmall(pass, members) {
  const min = Number(pass.min_team) || 1;
  if (members == null || members >= min) return '';
  const max = Math.min(Number(pass.max_team) || teams.TEAM_MAX, teams.TEAM_MAX);
  const more = min - members;
  return `needs a team of ${min === max ? min : min + ' to ' + max}. You are ${members} now: ${more} more member${more === 1 ? '' : 's'} must join before you can pay`;
}
function blockReason(passId, held, picked, pass, members) {
  const has = id => held.includes(id);
  if (pass && pass.sale_until && Date.now() >= new Date(pass.sale_until).getTime()) return `${pass.title} registration is closed`;
  if (has(passId)) return 'your team already has this pass';
  const small = pass ? teamTooSmall(pass, members) : '';
  if (small) return small;
  if (passId === 'tech' && has('tech-non-tech')) return 'already included in your Tech + Non-Tech Pass';
  if (passId === 'non-tech' && has('tech-non-tech')) return 'already included in your Tech + Non-Tech Pass';
  if (passId === 'tech' && (has('non-tech') || picked.includes('non-tech'))) return 'Tech and Non-Tech cannot be combined: choose the Tech + Non-Tech Pass';
  if (passId === 'non-tech' && (has('tech') || picked.includes('tech'))) return 'Tech and Non-Tech cannot be combined: choose the Tech + Non-Tech Pass';
  if (passId === 'tech-non-tech' && (picked.includes('tech') || picked.includes('non-tech'))) return 'already covers Tech and Non-Tech';
  return '';
}

async function passCatalog(c) {
  const run = c || db;
  return (await run.query(
    `select p.id, p.title, p.amount, p.sale_until, p.sort_order,
            s.min_team, s.max_team, s.min_team <= 1 as solo_ok
       from pass_types p
       cross join lateral (select coalesce(min(e.min_size), 1)::int as min_team, coalesce(max(e.max_size), 4)::int as max_team
                             from pass_events pe join events e on e.id = pe.event_id where pe.pass_id = p.id) s
      where p.active order by p.sort_order, p.id`)).rows;
}

const SOME_TAKEN = 'some members already have a workshop, and each person can join only one: choose it for the others under WORKSHOP PER MEMBER';
const ALL_TAKEN = 'both workshops run at the same time, so each person can join only one';

// For the team page: every pass with its price and whether it can be added now.
async function passOptions(teamId) {
  const [held, all, membersRes, canBuy] = await Promise.all([
    teams.teamPassIds(teamId),
    passCatalog(),
    db.query(`select count(*)::int as n from team_people where team_id = $1 and status = 'accepted'`, [teamId]),
    teams.individualCanBuy(teamId)
  ]);
  const members = membersRes.rows[0].n;
  return all.map(p => {
    // a workshop: one per person. For the whole team only while nobody has one yet; else for the members left
    const ind = teams.isIndividual(p.id);
    const taken = ind && canBuy.length < members;
    return {
      id: p.id, title: p.title, price: pricing.priceNow(p.id, p.amount), list_price: Number(p.amount), sale_until: p.sale_until, solo_ok: p.solo_ok,
      min_team: p.min_team, max_team: p.max_team,
      individual: ind,
      can_buy_for: ind ? canBuy : null, // the members without a workshop (a payment under review counts)
      held: held.includes(p.id),
      blocked: blockReason(p.id, held, [], p, members) || (taken ? (canBuy.length ? SOME_TAKEN : ALL_TAKEN) : null)
    };
  });
}

/* ---------------- creating a payment ---------------- */
async function uniqueAmount(c, base) {
  // one at a time: two teams paying at the same moment must not both see the same amount as free
  await db.lockName(c, 'payment-amount');
  const cents = Math.round(base * 100);
  const used = new Map((await c.query(
    `select round(amount * 100)::int as cents, count(*)::int as n from payments
      where status in ${OPEN} and amount > $1::numeric and amount < $1::numeric + 1 group by 1`, [cents / 100])).rows.map(r => [r.cents, r.n]));
  // 1 to 99 paise: a free one, picked at random. When all 99 are taken by open payments, the least used
  // one is shared (the payment id in the UPI note and the UTR still tell them apart): paying never stops.
  const all = Array.from({ length: 99 }, (_, i) => cents + i + 1);
  const least = Math.min(...all.map(x => used.get(x) || 0));
  const free = all.filter(x => (used.get(x) || 0) === least);
  return free[crypto.randomInt(free.length)] / 100;
}

// The caller checks teams.assertOpen() before its transaction: inside, it would need a second
// connection, and many captains paying at once would then wait for each other.
async function lockTeamForPay(c, teamId, user) {
  const t = await teams.lockAsCaptain(c, teamId, user);
  const people = (await c.query(
    `select tp.email, (tp.paid or exists (select 1 from payments p where p.team_id = tp.team_id and p.status = 'review'
                                            and tp.email = any(p.emails))) as covered
       from team_people tp where tp.team_id = $1 and tp.status = 'accepted'
      order by (tp.role = 'captain') desc, tp.invited_at`, [teamId])).rows;
  return { t, people };
}

// body: { passes: [ids] }  → a new payment for every member (the team buys these passes)
//       { members: true }  → the team's passes for the members who have not paid yet
//       { individual: 'workshop-ai', emails: [..] } → one workshop, for the members ticked
//         (each person holds at most one workshop; members of one team may take different ones)
async function createPayment(teamId, user, body) {
  const upi = await upiSettings();
  if (!upi.upi_id) throw new HttpError(503, 'payments open soon: the organisers are still setting up UPI');
  await teams.assertOpen();
  return db.tx(async c => {
    const { people } = await lockTeamForPay(c, teamId, user);
    const held = await teams.teamPassIds(teamId, c);
    const catalog = await passCatalog(c);
    const priceOf = id => pricing.priceNow(id, (catalog.find(p => p.id === id) || {}).amount || 0);

    let kind, passIds, emails;
    if (body && body.individual) {
      kind = 'individual';
      const passId = String(body.individual).trim();
      const pass = catalog.find(p => p.id === passId);
      if (!pass || !teams.isIndividual(passId)) throw new HttpError(400, 'individual: not a per-person pass');
      if (pass.sale_until && Date.now() >= new Date(pass.sale_until).getTime()) throw new HttpError(409, `${pass.title} registration is closed`);
      const can = new Set(await teams.individualCanBuy(teamId, c));
      emails = [...new Set((Array.isArray(body.emails) ? body.emails : []).map(x => String(x).trim().toLowerCase()))];
      if (!emails.length) throw new HttpError(400, 'emails: tick at least one member');
      const bad = emails.find(e => !can.has(e));
      if (bad) throw new HttpError(409, `${bad} already has a workshop (or a payment for one is under review), or is not in your team. Each person can join only one workshop`);
      emails = people.map(p => p.email).filter(e => emails.includes(e)); // in team order
      passIds = [passId];
    } else if (body && body.members) {
      kind = 'members';
      // an individual pass (a workshop) is per person: members who join later need not buy it
      passIds = held.filter(id => !teams.isIndividual(id));
      if (!passIds.length) throw new HttpError(409, held.length ? 'nothing to pay: a workshop is per person, so new members do not need it' : 'your team has no passes yet: choose passes first');
      const unpaid = people.filter(p => !p.covered).map(p => p.email);
      if (!unpaid.length) throw new HttpError(409, 'every member has already paid');
      // Each member pays only for the passes they do not hold yet (someone may have bought the Tech Pass alone
      // before joining). Members who miss the same passes go into one payment; the others get the next one.
      const lacks = [];
      for (const email of unpaid) {
        const { missingIds } = await teams.comparePasses(c, teamId, email);
        lacks.push({ email, ids: missingIds.length ? missingIds : passIds });
      }
      const sameAs = lacks[0].ids.join();
      passIds = lacks[0].ids;
      emails = lacks.filter(x => x.ids.join() === sameAs).map(x => x.email);
      for (const id of passIds) {
        const pass = catalog.find(p => p.id === id);
        const why = pass ? teamTooSmall(pass, people.length) : '';
        if (why) throw new HttpError(409, `${pass.title}: ${why}`);
      }
    } else {
      kind = 'passes';
      const want = [...new Set((Array.isArray(body && body.passes) ? body.passes : []).map(x => String(x).trim()))];
      if (!want.length) throw new HttpError(400, 'passes: choose at least one pass');
      for (const id of want) {
        const pass = catalog.find(p => p.id === id);
        if (!pass) throw new HttpError(400, `passes: unknown pass "${id}"`);
        const why = blockReason(id, held, want.filter(x => x !== id), pass, people.length);
        if (why) throw new HttpError(409, `${pass.title}: ${why}`);
      }
      const shops = want.filter(teams.isIndividual);
      if (shops.length > 1) throw new HttpError(409, `choose one workshop: ${ALL_TAKEN}`);
      if (shops.length) {
        const can = await teams.individualCanBuy(teamId, c);
        if (can.length < people.length) throw new HttpError(409, can.length ? SOME_TAKEN : ALL_TAKEN);
      }
      const unpaid = people.filter(p => !p.covered);
      if (held.some(id => !teams.isIndividual(id)) && unpaid.length) {
        throw new HttpError(409, `${unpaid.map(p => p.email).join(', ')} joined after your passes were bought. Pay for them first (MEMBERS WHO HAVE NOT PAID), then add new passes`);
      }
      passIds = catalog.filter(p => want.includes(p.id)).map(p => p.id); // in pass order
      emails = people.map(p => p.email);
    }

    const perPerson = passIds.reduce((s, id) => s + priceOf(id), 0);
    // The same open, unpaid payment again (captain pressed Pay twice): give it back, unless the price
    // has changed since (an offer began or ended).
    const same = await c.query(
      `select id from payments where team_id = $1 and status = 'awaiting' and kind = $2
          and pass_ids = $3::text[] and emails = $4::text[] and per_person = $5
        order by created_at desc limit 1`, [teamId, kind, passIds, emails, perPerson]);
    if (same.rows.length) return same.rows[0].id;
    // Any other unsent payment of this team is replaced by this one.
    await c.query(`update payments set status = 'cancelled' where team_id = $1 and status = 'awaiting'`, [teamId]);

    const base = perPerson * emails.length;
    const amount = await uniqueAmount(c, base);
    const id = ids.newPaymentId();
    await c.query(
      `insert into payments (id, team_id, kind, pass_ids, emails, per_person, base_amount, amount, created_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`, [id, teamId, kind, passIds, emails, perPerson, base, amount, user.email]);
    return id;
  });
}

async function cancelPayment(teamId, user, paymentId) {
  return db.tx(async c => {
    await teams.lockAsCaptain(c, teamId, user);
    const r = await c.query(
      `update payments set status = 'cancelled' where id = $1 and team_id = $2 and status = 'awaiting'`, [paymentId, teamId]);
    if (!r.rowCount) throw new HttpError(404, 'no unsent payment with this id');
  });
}

/* ---------------- the captain sends the UTR and the screenshot ---------------- */
const SHOT_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const SHOT_MAX = 2.5 * 1024 * 1024;

// body: { utr, screenshot: "data:image/jpeg;base64,…" }
async function submitPayment(teamId, user, paymentId, body) {
  const b = body || {};
  const utr = String(b.utr || '').replace(/\s/g, '');
  if (!/^\d{12}$/.test(utr)) throw new HttpError(400, 'utr: the 12-digit UPI reference number (UTR) from the payment screen');
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(b.screenshot || ''));
  if (!m) throw new HttpError(400, 'screenshot: upload the payment screenshot (JPG, PNG or WEBP)');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length < 2000) throw new HttpError(400, 'screenshot: this file is too small to be a payment screenshot');
  if (buf.length > SHOT_MAX) throw new HttpError(400, 'screenshot: at most 2.5 MB');
  const hash = crypto.createHash('sha256').update(buf).digest('hex');

  await teams.assertOpen();
  return db.tx(async c => {
    const { people } = await lockTeamForPay(c, teamId, user);
    const p = (await c.query('select * from payments where id = $1 and team_id = $2 for update', [paymentId, teamId])).rows[0];
    if (!p) throw new HttpError(404, 'payment not found');
    if (p.status !== 'awaiting') throw new HttpError(409, `this payment was already ${p.status === 'cancelled' ? 'cancelled' : 'sent'}`);
    await db.lockName(c, 'utr:' + utr); // two teams sending the same UTR at the same moment: one waits, then is refused
    const used = await c.query(
      `select id from payments where upper(utr) = $1 and id <> $2 and status in ('review', 'approved') limit 1`, [utr, paymentId]);
    if (used.rows.length) throw new HttpError(409, `this UTR was already sent for payment ${used.rows[0].id}`);
    const usedForm = await c.query(`select 1 from registrations where upper(utr) = $1 and status <> 'rejected' limit 1`, [utr]);
    if (usedForm.rows.length) throw new HttpError(409, 'this UTR was already used in a registration form');

    // The team must still be the one this payment was made for.
    const emails = people.map(x => x.email);
    if (p.emails.some(e => !emails.includes(e))) throw new HttpError(409, 'the team changed after this payment was made. Cancel it and make a new payment');
    if (p.kind === 'passes') {
      const held = await teams.teamPassIds(teamId, c);
      if (p.pass_ids.some(id => held.includes(id))) throw new HttpError(409, 'the team already has one of these passes. Cancel this payment and make a new one');
      if (emails.some(e => !p.emails.includes(e))) throw new HttpError(409, 'someone joined the team after this payment was made. Cancel it and make a new payment');
    }
    // one workshop per person, checked again: another payment may have been sent since this one was opened
    if (p.pass_ids.some(teams.isIndividual)) {
      const taken = await teams.individualTaken(p.emails, c);
      if (taken.size) throw new HttpError(409, `${[...taken].join(', ')} already has a workshop, and each person can join only one. If you have already paid this, contact the organisers with your UTR`);
    }
    await c.query(
      `update payments set status = 'review', utr = $2, screenshot = $3, screenshot_type = $4, screenshot_hash = $5,
              submitted_at = now()
        where id = $1`, [paymentId, utr, buf, m[1], hash]);
    if (p.kind === 'passes' || p.kind === 'individual') {
      // every pass, also one taken off sale after this payment was opened: its money may already be sent
      const amounts = new Map((await c.query('select id, amount from pass_types where id = any($1)', [p.pass_ids])).rows.map(x => [x.id, Number(x.amount)]));
      const listOf = id => amounts.get(id);
      // the orders carry the price this payment was opened with, not today's
      const offer = pricing.offerOf(p.per_person, p.pass_ids.map(id => ({ id, amount: listOf(id) })));
      for (const passId of p.pass_ids) {
        const price = pricing.offerPrice(offer, passId, listOf(passId));
        await c.query(
          `insert into orders (id, user_id, email, pass_id, amount, status, txnid, payment_mode, team_id, payment_id)
           values ($1, null, $2, $3, $4, 'review', $5, 'UPI · team page', $6, $7)`,
          [ids.newOrderId(), p.created_by, passId, price * p.emails.length, utr, teamId, paymentId]);
      }
    }
    return { id: paymentId, status: 'review' };
  });
}

/* ---------------- the Google Sheet's copy (SITE PAYMENTS tab + Drive) ---------------- */
// Every sent payment with what the sheet shows. The sheet's script asks every few minutes.
async function sheetPayments() {
  const { rows } = await db.query(
    `select p.id, p.team_id, t.name as team_name, p.kind, p.pass_ids, p.amount::text, p.per_person::text, p.utr, p.status,
            p.submitted_at, p.decided_by, p.decided_at, p.reason, p.screenshot_url,
            (p.screenshot is not null) as has_screenshot,
            (select string_agg(pt.title, ' + ' order by pt.sort_order) from pass_types pt where pt.id = any(p.pass_ids)) as passes,
            (select json_agg(json_build_object('email', tp.email, 'role', tp.role,
                     'name', coalesce(tp.full_name, pa.full_name), 'phone', coalesce(tp.phone, pa.phone),
                     'college', coalesce(tp.college, pa.college))
                     order by (tp.role = 'captain') desc, tp.invited_at)
               from team_people tp left join participants pa on pa.user_id = tp.user_id
              where tp.team_id = p.team_id and tp.email = any(p.emails)) as people,
            (select json_build_object('email', tp.email, 'name', coalesce(tp.full_name, pa.full_name),
                     'phone', coalesce(tp.phone, pa.phone), 'college', coalesce(tp.college, pa.college))
               from team_people tp left join participants pa on pa.user_id = tp.user_id
              where tp.team_id = p.team_id and tp.role = 'captain' limit 1) as captain
       from payments p join teams t on t.id = p.team_id
      where p.status in ('review', 'approved', 'rejected')
      order by p.submitted_at, p.id
      limit 5000`);
  return rows;
}

async function sheetScreenshot(id) {
  const { rows } = await db.query('select screenshot, screenshot_type from payments where id = $1', [id]);
  if (!rows[0] || !rows[0].screenshot) throw new HttpError(404, 'no screenshot');
  return { type: rows[0].screenshot_type || 'image/jpeg', base64: rows[0].screenshot.toString('base64') };
}

// The script saved the screenshot in Drive: keep the link (the admin page shows it too).
async function sheetSaved(id, driveUrl) {
  const url = String(driveUrl || '').trim();
  if (!/^https:\/\/(drive|docs)\.google\.com\//.test(url)) throw new HttpError(400, 'drive_url: a Google Drive link');
  const r = await db.query(`update payments set screenshot_url = $2, sheet_synced_at = now() where id = $1`, [id, url.slice(0, 500)]);
  if (!r.rowCount) throw new HttpError(404, 'payment not found');
}

/* ---------------- the team's view of its payments ---------------- */
async function teamPayments(teamId) {
  const [upi, catalog, { rows: [{ n: members }] }, { rows }] = await Promise.all([upiSettings(), passCatalog(),
    db.query(`select count(*)::int as n from team_people where team_id = $1 and status = 'accepted'`, [teamId]), db.query(
    `select p.id, p.kind, p.pass_ids, p.emails, p.per_person::text, p.base_amount::text, p.amount::text, p.status, p.utr,
            p.created_at, p.submitted_at, p.decided_at, p.reason,
            (select string_agg(pt.title, ' + ' order by pt.sort_order) from pass_types pt where pt.id = any(p.pass_ids)) as passes,
            (select json_agg(json_build_object('id', pt.id, 'amount', pt.amount)) from pass_types pt where pt.id = any(p.pass_ids)) as lists
       from payments p where p.team_id = $1 and p.status <> 'cancelled' order by p.created_at desc`, [teamId])]);
  const QRCode = require('qrcode');
  for (const p of rows) {
    const lists = p.lists || [];
    delete p.lists;
    const offer = pricing.offerOf(p.per_person, lists);
    p.offer_label = offer && offer.label;
    p.list_per_person = lists.reduce((s, a) => s + Number(a.amount), 0);
    if (p.status !== 'awaiting') continue;
    p.price_now = lists.reduce((s, a) => s + pricing.priceNow(a.id, a.amount), 0);
    // opened at the offer price: it can be paid until a little after the offer ends, then only its UTR is taken
    if (offer) {
      p.hold_until = new Date(offer.end + pricing.HOLD_MS);
      p.expired = Date.now() >= offer.end + pricing.HOLD_MS;
    }
    // opened while the team was smaller than its passes need now: no more QR to pay it, only its UTR is taken
    // (it may have been paid already)
    p.too_small = catalog.filter(x => p.pass_ids.includes(x.id)).map(x => { const w = teamTooSmall(x, members); return w && `${x.title} ${w}`; }).find(Boolean) || null;
    // opened for a pass that is no longer sold (the older single Workshop Pass): no more QR, only its UTR is taken
    p.replaced = p.pass_ids.some(id => !catalog.some(x => x.id === id));
    if (upi.upi_id && !p.expired && !p.too_small && !p.replaced) {
      p.upi_link = upiLink(upi, p);
      p.upi_qr = await QRCode.toDataURL(p.upi_link, { errorCorrectionLevel: 'M', margin: 2, width: 320 });
    }
  }
  return { upi_id: upi.upi_id || null, upi_name: upi.upi_name, payments: rows };
}

/* ---------------- admin: the 7 January check ---------------- */
async function adminList(status) {
  const where = ['review', 'approved', 'rejected', 'awaiting'].includes(status) ? 'and p.status = $1' : `and p.status <> 'cancelled'`;
  const { rows } = await db.query(
    `select p.id, p.team_id, t.name as team_name, p.kind, p.pass_ids, p.emails, p.per_person::text, p.amount::text,
            p.status, p.utr, p.created_by, p.created_at, p.submitted_at, p.decided_by, p.decided_at, p.reason,
            p.screenshot_url, p.source,
            (select json_agg(json_build_object('id', pt.id, 'amount', pt.amount)) from pass_types pt where pt.id = any(p.pass_ids)) as lists,
            (p.screenshot is not null) as has_screenshot,
            (select string_agg(pt.title, ' + ' order by pt.sort_order) from pass_types pt where pt.id = any(p.pass_ids)) as passes,
            exists (select 1 from payments x where x.id <> p.id and x.utr is not null and upper(x.utr) = upper(p.utr)
                     and x.status in ('review', 'approved')) as dup_utr,
            exists (select 1 from payments x where x.id <> p.id and x.status in ('review', 'approved', 'rejected')
                     and ((p.screenshot_hash is not null and x.screenshot_hash = p.screenshot_hash)
                       or (p.file_hash is not null and x.file_hash = p.file_hash))) as dup_shot,
            exists (select 1 from registrations r where p.utr is not null and upper(r.utr) = upper(p.utr)
                     and r.status <> 'rejected') as dup_form_utr,
            (select json_build_object('name', coalesce(tp.full_name, pa.full_name), 'phone', coalesce(tp.phone, pa.phone), 'email', tp.email)
               from team_people tp left join participants pa on pa.user_id = tp.user_id
              where tp.team_id = p.team_id and tp.role = 'captain' limit 1) as captain
       from payments p join teams t on t.id = p.team_id
      where true ${where}
      order by (p.status = 'review') desc, p.submitted_at nulls last, p.created_at
      limit 1000`, where.includes('$1') ? [status] : []);
  for (const p of rows) {
    const offer = pricing.offerOf(p.per_person, p.lists || []);
    p.offer_label = offer && offer.label;
    // sent well after the offer ended: the treasurer checks in the bank app that it was paid in time
    p.offer_late = !!offer && !!p.submitted_at && new Date(p.submitted_at).getTime() >= offer.end + pricing.HOLD_MS;
    delete p.lists;
  }
  const counts = (await db.query(`select status, count(*)::int as n from payments where status <> 'cancelled' group by status`)).rows
    .reduce((o, x) => ({ ...o, [x.status]: x.n }), { awaiting: 0, review: 0, approved: 0, rejected: 0 });
  return { counts, payments: rows, upi: await upiSettings() };
}

async function screenshot(id) {
  const { rows } = await db.query('select screenshot, screenshot_type from payments where id = $1', [id]);
  if (!rows[0] || !rows[0].screenshot) throw new HttpError(404, 'no screenshot');
  return { buf: rows[0].screenshot, type: rows[0].screenshot_type || 'image/jpeg' };
}

async function approve(actor, id) {
  return db.tx(async c => {
    const p = (await c.query('select * from payments where id = $1 for update', [id])).rows[0];
    if (!p) throw new HttpError(404, 'payment not found');
    if (p.status !== 'review') throw new HttpError(409, `this payment is ${p.status}, not under review`);
    await c.query('select id from teams where id = $1 for update', [p.team_id]);
    await c.query(`update payments set status = 'approved', decided_by = $2, decided_at = now(), reason = null where id = $1`, [id, actor]);
    await c.query(`update orders set status = 'paid', paid_at = now() where payment_id = $1 and status = 'review'`, [id]);
    // the members this payment covers can now play, and the team QR appears
    // (an individual pass, e.g. a workshop for some members: only they hold it; it pays for no team pass)
    if (p.kind !== 'individual') {
      await c.query(`update team_people set paid = true where team_id = $1 and email = any($2) and status = 'accepted'`, [p.team_id, p.emails]);
    }
    await c.query(`insert into audit_log (actor, action, details) values ($1, 'payment approved', $2)`, [actor, JSON.stringify({ id, team_id: p.team_id })]);
    return { id, status: 'approved' };
  });
}

// What a rejected (or reopened) payment takes away: its passes, the members it alone covered,
// and every event entry that no longer fits.
async function settleTeam(c, teamId) {
  // members still covered by an approved payment (or an approved Google Form)
  await c.query(
    `update team_people tp set paid = false
      where tp.team_id = $1 and tp.status = 'accepted' and tp.paid
        and not exists (select 1 from payments p where p.team_id = tp.team_id and tp.email = any(p.emails)
                         and p.status = 'approved')
        and not exists (select 1 from registrations r where r.team_id = tp.team_id and r.status = 'approved'
                         and r.people @> jsonb_build_array(jsonb_build_object('email', tp.email)))`, [teamId]);
  // someone who joined holding the team's passes (paid for elsewhere, e.g. playing alone) stays paid
  const unpaid = (await c.query(
    `select email from team_people where team_id = $1 and status = 'accepted' and not paid`, [teamId])).rows;
  for (const u of unpaid) {
    const { missing, due } = await teams.comparePasses(c, teamId, u.email);
    if (due.count && !missing.length) {
      await c.query(`update team_people set paid = true where team_id = $1 and email = $2`, [teamId, u.email]);
    }
  }
  const events = await teams.teamEventIds(teamId, c);
  const removed = [];
  const gone = await c.query(
    `delete from entries e where e.team_id = $1 and not (e.event_id = any($2::text[]))
        and not exists (select 1 from entry_rounds er where er.entry_id = e.id and er.checked_in_at is not null)
      returning e.event_id`, [teamId, [...events]]);
  removed.push(...gone.rows.map(r => r.event_id));
  const shrunk = (await c.query(
    `delete from entry_members em using team_people tp
      where em.team_id = $1 and tp.team_id = em.team_id and tp.email = em.email and not tp.paid
        and em.event_id not in (select event_id from pass_events where pass_id = any($2)) -- workshops: settled below, by who holds them
        and not exists (select 1 from entry_rounds er where er.entry_id = em.entry_id and er.checked_in_at is not null)
      returning em.entry_id`, [teamId, teams.INDIVIDUAL])).rows.map(r => r.entry_id);
  // an individual pass's events (the workshops): players who no longer hold a pass for it leave the line-up
  const holders = await teams.individualHolders(teamId, c);
  const indEvents = (await c.query(
    `select event_id, array_agg(pass_id) as passes from pass_events where pass_id = any($1) group by event_id`, [teams.INDIVIDUAL])).rows;
  for (const ev of indEvents) {
    const out = await c.query(
      `delete from entry_members em
        where em.team_id = $1 and em.event_id = $2
          and not (em.email = any($3::text[]))
          and not exists (select 1 from entry_rounds er where er.entry_id = em.entry_id and er.checked_in_at is not null)
        returning em.entry_id`,
      [teamId, ev.event_id, ev.passes.flatMap(id => [...(holders.get(id) || [])])]);
    shrunk.push(...out.rows.map(r => r.entry_id));
  }
  // entries that became smaller than their event allows (only those that lost a player just now: a line-up
  // registered before the event's team size was raised stays)
  const small = await c.query(
    `delete from entries e using events ev
      where e.team_id = $1 and ev.id = e.event_id and e.id = any($2)
        and (select count(*) from entry_members m where m.entry_id = e.id) < ev.min_size
        and not exists (select 1 from entry_rounds er where er.entry_id = e.id and er.checked_in_at is not null)
      returning e.event_id`, [teamId, shrunk]);
  removed.push(...small.rows.map(r => r.event_id));
  return [...new Set(removed)];
}

// seen: the status the admin's page showed (optional). If another admin decided meanwhile, nothing is overturned.
async function reject(actor, id, reason, seen) {
  const why = String(reason || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!why) throw new HttpError(400, 'reason: say why, the team sees it');
  return db.tx(async c => {
    const p = (await c.query('select * from payments where id = $1 for update', [id])).rows[0];
    if (!p) throw new HttpError(404, 'payment not found');
    if (!['review', 'approved'].includes(p.status)) throw new HttpError(409, `this payment is ${p.status}`);
    if (seen && seen !== p.status) {
      throw new HttpError(409, `${p.decided_by || 'another admin'} has just ${p.status} this payment. Check it again before rejecting it`);
    }
    await c.query('select id from teams where id = $1 for update', [p.team_id]);
    await c.query(`update payments set status = 'rejected', decided_by = $2, decided_at = now(), reason = $3 where id = $1`, [id, actor, why]);
    await c.query(`update orders set status = 'failed' where payment_id = $1`, [id]);
    const removed = await settleTeam(c, p.team_id);
    await c.query(`insert into audit_log (actor, action, details) values ($1, 'payment rejected', $2)`,
      [actor, JSON.stringify({ id, team_id: p.team_id, reason: why, entries_removed_from: removed })]);
    return { id, status: 'rejected', entries_removed_from: removed };
  });
}

// A rejection made by mistake goes back to under review (its passes count again; removed entries stay removed).
async function reopen(actor, id) {
  return db.tx(async c => {
    const p = (await c.query('select * from payments where id = $1 for update', [id])).rows[0];
    if (!p || p.status !== 'rejected') throw new HttpError(409, 'only a rejected payment can be reopened');
    await c.query('select id from teams where id = $1 for update', [p.team_id]);
    if (p.utr) {
      await db.lockName(c, 'utr:' + p.utr);
      const used = await c.query(
        `select id from payments where upper(utr) = upper($1) and id <> $2 and status in ('review', 'approved') limit 1`, [p.utr, id]);
      if (used.rows.length) throw new HttpError(409, `its UTR has been used for payment ${used.rows[0].id} since; leave this one rejected`);
    }
    if (p.pass_ids.some(teams.isIndividual) && (await teams.individualTaken(p.emails, c)).size) {
      throw new HttpError(409, 'one of these members has a workshop again since; leave this one rejected');
    }
    if (p.kind === 'passes') {
      const held = await teams.teamPassIds(p.team_id, c);
      if (p.pass_ids.some(x => held.includes(x))) throw new HttpError(409, 'the team has bought one of these passes again since; leave this one rejected');
    }
    await c.query(`update payments set status = 'review', decided_by = null, decided_at = null, reason = null where id = $1`, [id]);
    await c.query(`update orders set status = 'review' where payment_id = $1`, [id]);
    await c.query(`insert into audit_log (actor, action, details) values ($1, 'payment reopened', $2)`, [actor, JSON.stringify({ id })]);
    return { id, status: 'review' };
  });
}

/* ---------------- bank statement: tick the payments it proves ---------------- */
// Reads any CSV/text export: every line with a 12-digit number and an amount.
function parseStatement(text) {
  const lines = String(text || '').split(/\r?\n/).slice(0, 20000);
  const out = [];
  for (const line of lines) {
    const utrs = line.match(/(?<![\d])\d{12}(?![\d])/g);
    if (!utrs) continue;
    const amounts = (line.replace(/(?<![\d])\d{12}(?![\d])/g, ' ').match(/(?<![\d.])\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})|(?<![\d.])\d+\.\d{1,2}/g) || [])
      .map(a => Number(a.replace(/,/g, ''))).filter(n => n > 0 && n < 1e6);
    out.push({ utrs, amounts });
  }
  return out;
}

async function matchStatement(text) {
  const rows = parseStatement(text);
  const pending = (await db.query(
    `select id, utr, amount::text from payments where status = 'review'`)).rows;
  const matches = [], utrOnly = [];
  for (const p of pending) {
    const hit = rows.find(r => r.utrs.includes(p.utr));
    if (!hit) continue;
    if (hit.amounts.some(a => Math.abs(a - Number(p.amount)) < 0.005)) matches.push(p.id);
    else utrOnly.push({ id: p.id, amounts_seen: hit.amounts });
  }
  return { lines_read: rows.length, matched: matches, utr_found_amount_differs: utrOnly };
}

module.exports = {
  upiSettings, saveUpiSettings, passOptions, blockReason, createPayment, cancelPayment, submitPayment,
  sheetPayments: cached('sheet_payments', sheetPayments), sheetScreenshot, sheetSaved, teamPayments,
  adminList: cached('admin_payments', adminList), screenshot, approve, reject, reopen, matchStatement, parseStatement
};
