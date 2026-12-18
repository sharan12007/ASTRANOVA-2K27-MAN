/* ==================================================================
   Passes (public): names, prices and the events each one covers.
   GET  /api/passes
   Passes are bought through the Google Forms; an admin approves each
   payment (see registrations.controller.js).
   ================================================================== */
const store = require('../services/store');

const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);

const list = wrap(async (req, res) => {
  const passes = await store.listPasses();
  res.set('Cache-Control', 'public, max-age=60');
  res.json({ currency: 'INR', passes });
});

module.exports = { list };
