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
   PUT   /api/teams/:team_id/plan      { event_id, entries:[[email,…],…] }  captain
   ================================================================== */
const auth = require('../services/auth.service');
const store = require('../services/store');
const teams = require('../services/teams.service');
const { HttpError } = require('../utils/errors');
const { TEAM_ID_RE } = require('../utils/ids');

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
  res.json({ teams: await teams.myTeams(user), locked: await teams.isLocked(), lock_at: await teams.lockAt() });
});

const myInvites = wrap(async (req, res) => {
  const user = await auth.requireUser(req);
  res.set('Cache-Control', 'no-store');
  res.json({ invites: await teams.listInvites(user.email) });
});

const view = wrap(async (req, res) => {
  const user = await auth.requireUser(req);
  const id = teamIdOf(req);
  const m = await teams.requireMember(id, user);
  res.set('Cache-Control', 'no-store');
  res.json(await teams.teamView(id, m));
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
  await teams.invite(id, user, emailOf(req));
  console.log('[teams] request sent', { team_id: id });
  res.json({ ok: true });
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
  res.json(await teams.teamView(id, m));
});

module.exports = { myTeams, myInvites, view, rename, invite, remove, accept, decline, plan };
