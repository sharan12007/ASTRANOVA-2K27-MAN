/* ==================================================================
   Google Form registrations.
   From the sheet's Apps Script (header X-Form-Secret: FORM_SECRET):
     POST /api/forms/submission        one form response → pending registration
     GET  /api/forms/decisions         approved / rejected ones, for the sheet's status column
     GET  /api/forms/event-teams       registered teams per event, for the sheet's per-event tabs
     POST /api/forms/payment           one response of the payment form → that payment goes under review
   Signed-in player:
     GET  /api/me/registrations        my forms and their status
   Admins (ADMIN_EMAILS or staff role 'admin'):
     GET  /api/admin/registrations?status=pending|approved|rejected|all
     POST /api/admin/registrations/:id/approve
     POST /api/admin/registrations/:id/reject     { reason }
     POST /api/admin/registrations/:id/reopen     a rejection made by mistake → pending
   ================================================================== */
const env = require('../config/env');
const auth = require('../services/auth.service');
const staffSvc = require('../services/staff.service');
const regs = require('../services/registrations.service');
const payments = require('../services/payments.service');
const eventTeams = require('../services/eventteams.service');
const { HttpError } = require('../utils/errors');
const { REG_ID_RE } = require('../utils/ids');

const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);
const idOf = req => {
  const id = String(req.params.id || '');
  if (!REG_ID_RE.test(id)) throw new HttpError(400, 'registration id: invalid');
  return id;
};

const submission = wrap(async (req, res) => {
  regs.checkSecret(req, env.formSecret());
  const out = await regs.saveSubmission(req.body);
  console.log('[forms] response saved', { id: out.id, status: out.status });
  res.json({ ok: true, ...out });
});

const decisions = wrap(async (req, res) => {
  regs.checkSecret(req, env.formSecret());
  res.set('Cache-Control', 'no-store');
  res.json({ ok: true, decisions: await regs.decisions() });
});

// The sheet's SITE PAYMENTS tab: every payment sent on the team pages, and its screenshot for Drive.
const sitePayments = wrap(async (req, res) => {
  regs.checkSecret(req, env.formSecret());
  res.set('Cache-Control', 'no-store');
  res.json({ ok: true, payments: await payments.sheetPayments() });
});

const sitePaymentShot = wrap(async (req, res) => {
  regs.checkSecret(req, env.formSecret());
  res.set('Cache-Control', 'no-store');
  res.json({ ok: true, ...(await payments.sheetScreenshot(String(req.params.id || ''))) });
});

const sitePaymentSaved = wrap(async (req, res) => {
  regs.checkSecret(req, env.formSecret());
  await payments.sheetSaved(String(req.params.id || ''), req.body && req.body.drive_url);
  res.json({ ok: true });
});

const eventTeamLists = wrap(async (req, res) => {
  regs.checkSecret(req, env.formSecret());
  res.set('Cache-Control', 'no-store');
  res.json({ ok: true, ...(await eventTeams.lists()) });
});

const mine = wrap(async (req, res) => {
  const user = await auth.requireUser(req);
  res.set('Cache-Control', 'no-store');
  res.json({ registrations: await regs.mine(user) });
});

const adminList = wrap(async (req, res) => {
  await staffSvc.requireAdmin(req);
  res.set('Cache-Control', 'no-store');
  res.json(await regs.adminList(String(req.query.status || 'pending')));
});

const approve = wrap(async (req, res) => {
  const { user } = await staffSvc.requireAdmin(req);
  const id = idOf(req);
  const out = await regs.approve(user.email, id);
  await staffSvc.audit(user.email, 'registration.approve', { id, team_id: out.team_id, order_id: out.order_id });
  console.log('[forms] approved', { id, team_id: out.team_id, new_team: out.new_team });
  res.json({ ok: true, ...out });
});

const reject = wrap(async (req, res) => {
  const { user } = await staffSvc.requireAdmin(req);
  const id = idOf(req);
  const out = await regs.reject(user.email, id, req.body && req.body.reason);
  await staffSvc.audit(user.email, 'registration.reject', { id, reason: req.body && req.body.reason });
  res.json({ ok: true, ...out });
});

const reopen = wrap(async (req, res) => {
  const { user } = await staffSvc.requireAdmin(req);
  const id = idOf(req);
  const out = await regs.reopen(user.email, id);
  await staffSvc.audit(user.email, 'registration.reopen', { id });
  res.json({ ok: true, ...out });
});

module.exports = { sitePayments, sitePaymentShot, sitePaymentSaved, submission, decisions, eventTeamLists, mine, adminList, approve, reject, reopen };
