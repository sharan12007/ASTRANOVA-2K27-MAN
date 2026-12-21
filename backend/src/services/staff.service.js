/* ==================================================================
   Staff roles. Staff sign in with Google like everyone else.
   - admin       : ADMIN_EMAILS (Railway variable) or role 'admin' in the staff table
   - coordinator : their events: scan, check in, results, undo
   - volunteer   : gate and/or their events: scan and check in
   `events` holds event ids and/or 'gate'.
   ================================================================== */
const db = require('../db');
const env = require('../config/env');
const auth = require('./auth.service');
const { HttpError } = require('../utils/errors');
const { cached } = require('./cache');

// read from Redis while the staff table is unchanged
const staffOf = cached('staff_of', staffOfDb);
async function staffOfDb(email) {
  if (env.adminEmails().includes(email)) return { email, role: 'admin', events: [] };
  const { rows } = await db.query('select email, role, events from staff where email = $1', [email]);
  return rows[0] || null;
}

async function requireStaff(req) {
  const user = await auth.requireUser(req);
  const staff = await staffOf(user.email);
  if (!staff) throw new HttpError(403, 'this Google account is not on the staff list');
  return { user, staff };
}

async function requireAdmin(req) {
  const r = await requireStaff(req);
  if (r.staff.role !== 'admin') throw new HttpError(403, 'admins only');
  return r;
}

const canGate = s => s.role === 'admin' || (s.events || []).includes('gate');
const canEvent = (s, eventId) => s.role === 'admin' || (s.events || []).includes(eventId);
const canJudge = (s, eventId) => s.role === 'admin' || (s.role === 'coordinator' && (s.events || []).includes(eventId));

async function audit(actor, action, details) {
  try {
    await db.query('insert into audit_log (actor, action, details) values ($1, $2, $3)', [actor, action, details || {}]);
  } catch (e) { /* logging must never break a check-in */ }
}

async function listStaff() {
  const { rows } = await db.query('select email, role, events, added_by, created_at from staff order by role, email');
  return { admins_from_env: env.adminEmails(), staff: rows };
}

async function saveStaff(actor, email, role, events) {
  await db.query(
    `insert into staff (email, role, events, added_by) values ($1, $2, $3, $4)
     on conflict (email) do update set role = excluded.role, events = excluded.events, added_by = excluded.added_by`,
    [email, role, events, actor]);
  await audit(actor, 'staff.save', { email, role, events });
}

async function deleteStaff(actor, email) {
  await db.query('delete from staff where email = $1', [email]);
  await audit(actor, 'staff.delete', { email });
}

module.exports = { staffOf, requireStaff, requireAdmin, canGate, canEvent, canJudge, audit, listStaff: cached('staff_list', listStaff), saveStaff, deleteStaff };
