/* ==================================================================
   Admin: passes bought on the website (UPI, checked by hand on 7 January).
   Admins only (ADMIN_EMAILS or staff role 'admin').
   GET  /api/admin/payments?status=review|approved|rejected|awaiting|all
   GET  /api/admin/payments/:id/screenshot      the picture the captain sent
   POST /api/admin/payments/:id/approve
   POST /api/admin/payments/:id/reject          { reason }  (the team sees it)
   POST /api/admin/payments/:id/reopen          a rejection made by mistake → under review
   POST /api/admin/payments/statement           { text }  bank statement (CSV/text) → payments it proves
   POST /api/admin/settings/upi                 { upi_id, upi_name, pay_form_url }  where teams pay, and the payment form
   ================================================================== */
const staffSvc = require('../services/staff.service');
const payments = require('../services/payments.service');
const { HttpError } = require('../utils/errors');
const { PAYMENT_ID_RE } = require('../utils/ids');

const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);
const idOf = req => {
  const id = String(req.params.id || '');
  if (!PAYMENT_ID_RE.test(id)) throw new HttpError(400, 'payment id: invalid');
  return id;
};

const list = wrap(async (req, res) => {
  await staffSvc.requireAdmin(req);
  res.set('Cache-Control', 'no-store');
  res.json(await payments.adminList(String(req.query.status || 'review')));
});

const shot = wrap(async (req, res) => {
  await staffSvc.requireAdmin(req);
  const s = await payments.screenshot(idOf(req));
  res.set('Cache-Control', 'no-store');
  res.set('Content-Type', s.type);
  res.send(s.buf);
});

const approve = wrap(async (req, res) => {
  const { user } = await staffSvc.requireAdmin(req);
  res.json({ ok: true, ...(await payments.approve(user.email, idOf(req))) });
});

const reject = wrap(async (req, res) => {
  const { user } = await staffSvc.requireAdmin(req);
  res.json({ ok: true, ...(await payments.reject(user.email, idOf(req), req.body && req.body.reason, req.body && req.body.seen)) });
});

const reopen = wrap(async (req, res) => {
  const { user } = await staffSvc.requireAdmin(req);
  res.json({ ok: true, ...(await payments.reopen(user.email, idOf(req))) });
});

const statement = wrap(async (req, res) => {
  await staffSvc.requireAdmin(req);
  const text = String((req.body && req.body.text) || '');
  if (!text.trim()) throw new HttpError(400, 'text: paste or upload the bank statement');
  res.json({ ok: true, ...(await payments.matchStatement(text)) });
});

const saveUpi = wrap(async (req, res) => {
  const { user } = await staffSvc.requireAdmin(req);
  const b = req.body || {};
  res.json({ ok: true, ...(await payments.saveUpiSettings(user.email, b.upi_id, b.upi_name)) });
});

module.exports = { list, shot, approve, reject, reopen, statement, saveUpi };
