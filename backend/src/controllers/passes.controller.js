/* ==================================================================
   Passes (public): names, prices and the events each one covers.
   GET  /api/passes
   Passes are bought through the Google Forms; an admin approves each
   payment (see registrations.controller.js).
   ================================================================== */
const store = require('../services/store');
const pricing = require('../services/pricing');

const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);

const list = wrap(async (req, res) => {
  const offer = pricing.offerNow();
  // amount: the price now; list_amount: the original price
  const passes = (await store.listPasses()).map(p => ({
    ...p, list_amount: p.amount, amount: (offer ? pricing.offerPrice(p.amount) : Number(p.amount)).toFixed(2) }));
  // while the offer runs nobody may keep an answer that outlives it
  res.set('Cache-Control', offer ? 'no-store' : 'public, max-age=60');
  res.json({ currency: 'INR', offer, passes });
});

module.exports = { list };
