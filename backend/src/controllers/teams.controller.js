/* ==================================================================
   Teams (for players). A person sees only the teams they belong to.
   GET   /api/me/teams                 my teams (captain or member)
   GET   /api/me/invites               requests waiting for me
   GET   /api/teams/:team_id           team page: QR, people, passes, events, entries
   PATCH /api/teams/:team_id           { name }               captain
   POST  /api/teams/:team_id/invite    { email }              captain
   POST  /api/teams/:team_id/remove    { email }              captain
   POST  /api/teams/:team_id/accept                           the invited person
   POST  /api/teams/:team_id/decline                          the invited person
   POST  /api/teams/:team_id/leave                            anyone in the team, while nothing is paid for them
   PUT   /api/teams/:team_id/plan      { event_id, entries:[[email,…],…] }  captain
   POST  /api/me/hello                 I signed in: captains can now send me requests (and my profile is saved)
   POST  /api/teams                    { name } | { solo: true }   make a team (or play alone); I am its captain
   POST  /api/teams/:team_id/mode      { solo }   captain: play alone / play with a team
   POST  /api/teams/:team_id/cancel-invite  { email }  captain
   POST  /api/teams/:team_id/entries   { event_id, members:[email,…] }  captain: register one entry
   DELETE /api/teams/:team_id/entries/:entry_id                         captain
   POST  /api/teams/:team_id/payments  { passes:[id,…] } | { members:true }  captain: amount + UPI QR
   DELETE /api/teams/:team_id/payments/:payment_id         captain: drop an unsent payment
   POST  /api/teams/:team_id/payments/:payment_id/submit  { utr, screenshot }  captain: payment sent
   GET   /api/teams/:team_id/invite-link   captain: { url, qr } to share on WhatsApp (POST { reset:true }: a new link)
   POST  /api/join                     { team_id, code }   opened an invite link: request made and accepted
   ================================================================== */
const auth = require('../services/auth.service');
const store = require('../services/store');
const teams = require('../services/teams.service');
const payments = require('../services/payments.service');
const { offerNow } = require('../services/pricing');
const { HttpError } = require('../utils/errors');
const { wrap: cachedRead } = require('../services/cache');
const { TEAM_ID_RE, ENTRY_ID_RE, PAYMENT_ID_RE } = require('../utils/ids');
const env = require('../config/env');
const { linkQr } = require('../services/qr.service');

const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);

function teamIdOf(req) {
  const id = String(req.params.team_id || '');
  if (!TEAM_ID_RE.test(id)) throw new HttpError(400, 'team_id: invalid');
  return id;
}

function emailOf(req) {
  const email = String((req.body && req.body.email) || '').trim().toLowerCase().slice(0, 120);
  if (!email) throw new HttpError(400, 'email: required');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'email: please enter a valid Google email');
  return email;
}

const myTeams = wrap(async (req, res) => {
  const user = await auth.requireUser(req);
  res.set('Cache-Control', 'no-store');
  const [list, at] = await Promise.all([teams.myTeams(user), teams.lockAt()]);
  res.json({ teams: list, locked: await teams.isLocked(at), lock_at: at });
});

const myInvites = wrap(async (req, res) => {
  const user = await auth.requireUser(req);
  res.set('Cache-Control', 'no-store');
  res.json({ invites: await teams.listInvites(user.email) });
});

// The team page: people, passes, events and entries, plus payments and the pass picker.
// Kept in Redis until anything it read changes (one answer per team and viewer role).
async function fullView(id, m) {
  const v = await cachedRead('team_view', [id, m.role], async () => {
    const [out, pay, options] = await Promise.all([teams.teamView(id, m), payments.teamPayments(id), payments.passOptions(id)]);
    out.payments = pay.payments;
    out.upi = { id: pay.upi_id, name: pay.upi_name };
    out.pass_options = options;
    return out;
  });
  // counted at every request, never kept: how long the early bird price still runs
  v.offer = offerNow();
  v.payments.forEach(p => { if (p.hold_until && !p.expired) p.hold_in_ms = new Date(p.hold_until).getTime() - Date.now(); });
  return v;
}

const view = wrap(async (req, res) => {
  const user = await auth.requireUser(req);
  const id = teamIdOf(req);
  const m = await teams.requireMember(id, user);
  res.set('Cache-Control', 'no-store');
  res.json(await fullView(id, m));
});

const hello = wrap(async (req, res) => {
  const user = await auth.requireUser(req);
  await store.markSeen(user);
  const profile = await auth.getProfile(user);
  if (profile) await store.upsertParticipant(user, profile);
  res.json({ ok: true, profile_complete: !!profile });
});

// { name } PLAY WITH A TEAM, or { solo: true } PLAY ALONE (named after the player).
const create = wrap(async (req, res) => {
  const user = await auth.requireUser(req);
  const solo = !!(req.body && req.body.solo);
  // The team name is optional here; it is needed before the team registers for an event.
  let name = String((req.body && req.body.name) || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (name.length === 1) throw new HttpError(400, 'name: at least 2 characters, or leave it empty for now');
  const profile = await auth.getProfile(user);
  if (!profile) throw new HttpError(400, 'please complete your profile (name, college, phone) first');
  await store.upsertParticipant(user, profile);
  if (solo && !name) name = profile.full_name.replace(/\s+/g, ' ').trim().slice(0, 40);
  const id = await teams.createTeam(user, name, solo);
  console.log('[teams] team made on the site', { team_id: id, solo });
  res.json({ ok: true, team_id: id });
});

// { solo: true|false }  captain: play alone / play with a team
const mode = wrap(async (req, res) => {
  const user = await auth.requireUser(req);
  const id = teamIdOf(req);
  await teams.setSolo(id, user, !!(req.body && req.body.solo));
  const m = await teams.requireMember(id, user);
  res.json({ ok: true, ...(await fullView(id, m)) });
});

const cancelInvite = wrap(async (req, res) => {
  const user = await auth.requireUser(req);
  await teams.cancelInvite(teamIdOf(req), user, emailOf(req));
  res.json({ ok: true });
});

const addEntry = wrap(async (req, res) => {
  const user = await auth.requireUser(req);
  const id = teamIdOf(req);
  const b = req.body || {};
  const eventId = String(b.event_id || '').trim().slice(0, 60);
  if (!eventId) throw new HttpError(400, 'event_id: required');
  if (!Array.isArray(b.members) || b.members.length > 8) throw new HttpError(400, 'members: a list of emails');
  await teams.addEntry(id, user, eventId, b.members);
  const m = await teams.requireMember(id, user);
  res.json(await fullView(id, m));
});

const removeEntry = wrap(async (req, res) => {
  const user = await auth.requireUser(req);
  const id = teamIdOf(req);
  const entryId = String(req.params.entry_id || '');
  if (!ENTRY_ID_RE.test(entryId)) throw new HttpError(400, 'entry id: invalid');
  await teams.removeEntry(id, user, entryId);
  const m = await teams.requireMember(id, user);
  res.json(await fullView(id, m));
});

const paymentIdOf = req => {
  const id = String(req.params.payment_id || '');
  if (!PAYMENT_ID_RE.test(id)) throw new HttpError(400, 'payment id: invalid');
  return id;
};

const createPayment = wrap(async (req, res) => {
  const user = await auth.requireUser(req);
  const id = teamIdOf(req);
  const pid = await payments.createPayment(id, user, req.body || {});
  const m = await teams.requireMember(id, user);
  res.json({ ok: true, payment_id: pid, ...(await fullView(id, m)) });
});

const cancelPayment = wrap(async (req, res) => {
  const user = await auth.requireUser(req);
  const id = teamIdOf(req);
  await payments.cancelPayment(id, user, paymentIdOf(req));
  const m = await teams.requireMember(id, user);
  res.json({ ok: true, ...(await fullView(id, m)) });
});

const submitPayment = wrap(async (req, res) => {
  const user = await auth.requireUser(req);
  const id = teamIdOf(req);
  const pid = paymentIdOf(req);
  await payments.submitPayment(id, user, pid, req.body || {});
  console.log('[payments] sent from the team page', { team_id: id, payment_id: pid });
  const m = await teams.requireMember(id, user);
  res.json({ ok: true, ...(await fullView(id, m)) });
});

const rename = wrap(async (req, res) => {
  const user = await auth.requireUser(req);
  const name = String((req.body && req.body.name) || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (name.length < 2) throw new HttpError(400, 'name: at least 2 characters');
  await teams.rename(teamIdOf(req), user, name);
  res.json({ ok: true });
});

const invite = wrap(async (req, res) => {
  const user = await auth.requireUser(req);
  const id = teamIdOf(req);
  await teams.invite(id, user, emailOf(req)); // declined (409) when the team has passes the person does not hold
  console.log('[teams] request sent', { team_id: id });
  res.json({ ok: true });
});

// Anyone in the team leaves (only while nothing is paid for them). The captain leaving hands over to the next member.
const leave = wrap(async (req, res) => {
  const user = await auth.requireUser(req);
  const id = teamIdOf(req);
  const out = await teams.leave(id, user);
  console.log('[teams] person left', { team_id: id, team_closed: out.team_closed, captain_changed: !!out.new_captain });
  res.json({ ok: true, ...out });
});

const remove = wrap(async (req, res) => {
  const user = await auth.requireUser(req);
  const id = teamIdOf(req);
  await teams.removePerson(id, user, emailOf(req));
  console.log('[teams] person removed', { team_id: id });
  res.json({ ok: true });
});

const accept = wrap(async (req, res) => {
  const user = await auth.requireUser(req);
  const id = teamIdOf(req);
  const profile = await auth.getProfile(user);
  if (!profile) throw new HttpError(400, 'please complete your profile (name, college, phone) first');
  await store.upsertParticipant(user, profile);
  await teams.accept(id, user);
  console.log('[teams] request accepted', { team_id: id });
  res.json({ ok: true, team_id: id });
});

const decline = wrap(async (req, res) => {
  const user = await auth.requireUser(req);
  const id = teamIdOf(req);
  await teams.decline(id, user);
  console.log('[teams] request declined', { team_id: id });
  res.json({ ok: true });
});

const plan = wrap(async (req, res) => {
  const user = await auth.requireUser(req);
  const id = teamIdOf(req);
  const b = req.body || {};
  const eventId = String(b.event_id || '').trim().slice(0, 60);
  if (!eventId) throw new HttpError(400, 'event_id: required');
  if (!Array.isArray(b.entries) || b.entries.length > 8 || !b.entries.every(e => Array.isArray(e) && e.length <= 8)) {
    throw new HttpError(400, 'entries: a list of lists of emails');
  }
  await teams.savePlan(id, user, eventId, b.entries);
  const m = await teams.requireMember(id, user);
  res.json(await fullView(id, m));
});

// Captain: the team's invite link and its QR, to share on WhatsApp. { reset: true } makes a new one (the old stops working).
const inviteLink = wrap(async (req, res) => {
  const user = await auth.requireUser(req);
  const id = teamIdOf(req);
  const code = await teams.inviteCode(id, user, req.method === 'POST' && !!(req.body && req.body.reset));
  // the link points at the site the captain is on (an allowed origin), else the real site
  const origin = String(req.get('origin') || '').replace(/\/+$/, '');
  const site = env.allowedOrigins().includes(origin) ? origin : 'https://astranova2k27.com';
  const url = site + '/join?team=' + encodeURIComponent(id) + '&code=' + encodeURIComponent(code);
  res.set('Cache-Control', 'no-store');
  res.json({ ok: true, url, qr: await linkQr(url) });
});

// Someone opened an invite link: the request is made and accepted at once (or waits in their INBOX).
const join = wrap(async (req, res) => {
  const user = await auth.requireUser(req);
  const b = req.body || {};
  const id = String(b.team_id || '');
  if (!TEAM_ID_RE.test(id)) throw new HttpError(400, 'this invite link is not complete. Ask your captain to send it again');
  const code = String(b.code || '').slice(0, 40);
  if (!/^[A-Za-z0-9_-]{16}$/.test(code)) throw new HttpError(400, 'this invite link is not complete. Ask your captain to send it again');
  const profile = await auth.getProfile(user);
  if (!profile) throw new HttpError(400, 'please complete your profile (name, college, phone) first');
  await Promise.all([store.upsertParticipant(user, profile), store.markSeen(user)]);
  const out = await teams.joinByLink(id, user, code);
  console.log('[teams] joined by link', { team_id: id, already: !!out.already });
  res.json({ ok: true, team_id: id, ...out });
});

module.exports = {
  inviteLink, join,
  myTeams, myInvites, view, rename, invite, remove, accept, decline, leave, plan,
  hello, create, mode, cancelInvite, addEntry, removeEntry, createPayment, cancelPayment, submitPayment
};
