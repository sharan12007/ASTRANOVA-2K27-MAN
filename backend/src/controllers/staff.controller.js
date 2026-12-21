/* ==================================================================
   Event-day staff: scanner, results, and admin.
   Staff sign in with Google; their role decides what they may do.

   GET  /api/staff/me                                   my role and the events/rounds I can scan
   GET  /api/staff/search?q=                            find a team by name, id, person or email
   POST /api/scan/lookup     { code|team_id, mode:'gate', day }  or  { code|team_id, mode:'event', event_id, round_no }
   POST /api/scan/gate       { code|team_id, day, emails:[…] }
   POST /api/scan/event      { code|team_id, event_id, round_no, entry_id }
   POST /api/scan/create-entry { code|team_id, event_id, round_no:1, emails:[…] }  team has the pass but no entry yet
   POST /api/scan/undo-event { entry_id, round_no }     coordinator
   POST /api/scan/undo-gate  { email, day }             coordinator or admin
   GET  /api/results/:event_id/:round_no                coordinator
   POST /api/results/:event_id/:round_no                { entry_id, result }   coordinator
   POST /api/results/:event_id/:round_no/publish        { published }          coordinator
   ================================================================== */
const db = require('../db');
const staffSvc = require('../services/staff.service');
const checkin = require('../services/checkin.service');
const { HttpError } = require('../utils/errors');
const { ENTRY_ID_RE } = require('../utils/ids');
const { wrap: cachedRead } = require('../services/cache');

const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);
const roundNoOf = v => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 9) throw new HttpError(400, 'round_no: invalid');
  return n;
};
const eventIdOf = v => {
  const id = String(v || '').trim();
  if (!/^[a-z0-9-]{2,60}$/.test(id)) throw new HttpError(400, 'event_id: invalid');
  return id;
};

const me = wrap(async (req, res) => {
  const { user, staff } = await staffSvc.requireStaff(req);
  const rows = await cachedRead('staff_events', [], async () => (await db.query(
    `select e.id, e.title, e.sort_order,
            json_agg(json_build_object('round_no', r.round_no, 'name', r.name, 'online', r.online,
                     'starts_at', r.starts_at, 'max_qualifiers', r.max_qualifiers, 'published_at', r.published_at)
                     order by r.round_no) as rounds
       from events e join event_rounds r on r.event_id = e.id
      group by e.id order by e.sort_order`)).rows);
  const events = rows.filter(e => staffSvc.canEvent(staff, e.id))
    .map(e => ({ id: e.id, title: e.title, rounds: e.rounds, can_judge: staffSvc.canJudge(staff, e.id) }));
  res.set('Cache-Control', 'no-store');
  res.json({ email: user.email, role: staff.role, gate: staffSvc.canGate(staff), assigned: staff.events || [], events });
});

const search = wrap(async (req, res) => {
  await staffSvc.requireStaff(req);
  res.json({ teams: await checkin.searchTeams(req.query.q) });
});

function scanBody(req) {
  const b = req.body || {};
  return {
    code: b.code ? String(b.code).slice(0, 80) : undefined,
    team_id: b.team_id ? String(b.team_id).slice(0, 20) : undefined,
    mode: b.mode === 'gate' ? 'gate' : 'event',
    day: b.day,
    event_id: b.event_id,
    round_no: b.round_no,
    entry_id: b.entry_id,
    emails: b.emails
  };
}

async function guard(req, body) {
  const ctx = await staffSvc.requireStaff(req);
  if (body.mode === 'gate') {
    if (!staffSvc.canGate(ctx.staff)) throw new HttpError(403, 'you are not assigned to the gate');
  } else {
    body.event_id = eventIdOf(body.event_id);
    body.round_no = roundNoOf(body.round_no);
    if (!staffSvc.canEvent(ctx.staff, body.event_id)) throw new HttpError(403, 'you are not assigned to this event');
  }
  if (!body.code && !body.team_id) throw new HttpError(400, 'scan a team QR or pick a team');
  return ctx;
}

const lookup = wrap(async (req, res) => {
  const body = scanBody(req);
  const ctx = await guard(req, body);
  res.set('Cache-Control', 'no-store');
  res.json(await checkin.lookup(ctx, body));
});

const gate = wrap(async (req, res) => {
  const body = { ...scanBody(req), mode: 'gate' };
  const ctx = await guard(req, body);
  const out = await checkin.gateCheckIn(ctx, body);
  await staffSvc.audit(ctx.user.email, 'gate.checkin', out);
  res.json(out);
});

const event = wrap(async (req, res) => {
  const body = { ...scanBody(req), mode: 'event' };
  const ctx = await guard(req, body);
  if (!ENTRY_ID_RE.test(String(body.entry_id || ''))) throw new HttpError(400, 'entry_id: invalid');
  const out = await checkin.eventCheckIn(ctx, body);
  await staffSvc.audit(ctx.user.email, 'event.checkin', { ...out, event_id: body.event_id });
  res.json(out);
});

const createEntry = wrap(async (req, res) => {
  const body = { ...scanBody(req), mode: 'event' };
  const ctx = await guard(req, body);
  const out = await checkin.createEntryAndCheckIn(ctx, body);
  await staffSvc.audit(ctx.user.email, 'event.create_entry', { ...out, event_id: body.event_id, team: body.team_id || 'qr' });
  res.json(out);
});

const undoEvent = wrap(async (req, res) => {
  const ctx = await staffSvc.requireStaff(req);
  const b = req.body || {};
  if (!ENTRY_ID_RE.test(String(b.entry_id || ''))) throw new HttpError(400, 'entry_id: invalid');
  const roundNo = roundNoOf(b.round_no);
  const eventId = await checkin.entryEvent(b.entry_id);
  if (!staffSvc.canJudge(ctx.staff, eventId)) throw new HttpError(403, 'only this event’s coordinator can undo');
  await checkin.undoEventCheckIn(ctx, b.entry_id, roundNo);
  await staffSvc.audit(ctx.user.email, 'event.undo', { entry_id: b.entry_id, round_no: roundNo, event_id: eventId });
  res.json({ ok: true });
});

const undoGate = wrap(async (req, res) => {
  const ctx = await staffSvc.requireStaff(req);
  if (!(ctx.staff.role === 'admin' || (ctx.staff.role === 'coordinator' && staffSvc.canGate(ctx.staff)))) {
    throw new HttpError(403, 'only a gate coordinator or admin can undo');
  }
  const b = req.body || {};
  const email = String(b.email || '').toLowerCase();
  if (!checkin.DAYS[b.day]) throw new HttpError(400, 'day: use day1 or day2');
  await checkin.undoGate(ctx, email, b.day);
  await staffSvc.audit(ctx.user.email, 'gate.undo', { email, day: b.day });
  res.json({ ok: true });
});

async function judge(req) {
  const ctx = await staffSvc.requireStaff(req);
  const eventId = eventIdOf(req.params.event_id);
  const roundNo = roundNoOf(req.params.round_no);
  if (!staffSvc.canJudge(ctx.staff, eventId)) throw new HttpError(403, 'only this event’s coordinator can see or set results');
  return { ctx, eventId, roundNo };
}

const results = wrap(async (req, res) => {
  const { eventId, roundNo } = await judge(req);
  res.set('Cache-Control', 'no-store');
  res.json(await checkin.resultsList(eventId, roundNo));
});

const setResult = wrap(async (req, res) => {
  const { ctx, eventId, roundNo } = await judge(req);
  const b = req.body || {};
  if (!ENTRY_ID_RE.test(String(b.entry_id || ''))) throw new HttpError(400, 'entry_id: invalid');
  const result = b.result == null || b.result === '' ? null : String(b.result);
  await checkin.setResult(ctx, eventId, roundNo, b.entry_id, result);
  await staffSvc.audit(ctx.user.email, 'result.set', { event_id: eventId, round_no: roundNo, entry_id: b.entry_id, result });
  res.json(await checkin.resultsList(eventId, roundNo));
});

const publish = wrap(async (req, res) => {
  const { ctx, eventId, roundNo } = await judge(req);
  const on = !!(req.body && req.body.published);
  await checkin.publish(eventId, roundNo, on);
  await staffSvc.audit(ctx.user.email, on ? 'result.publish' : 'result.unpublish', { event_id: eventId, round_no: roundNo });
  res.json(await checkin.resultsList(eventId, roundNo));
});

module.exports = { me, search, lookup, gate, event, createEntry, undoEvent, undoGate, results, setResult, publish };
