/* ==================================================================
   EARLY BIRD OFFER: ₹30 less on every pass, per person, for 2 days.

   pass_types.amount always holds the ORIGINAL price and is never changed
   by the offer. Every price the site shows or charges goes through
   priceNow(), which looks at this server's clock: when the offer ends the
   original prices are back by themselves (no deploy, no edit, no job).

   A payment keeps the price it was opened with (payments.per_person).
   One opened during the offer can be paid until HOLD_MS after the end;
   its UTR is accepted later too, because the money may already be sent.
   ================================================================== */
const OFF = 30;                                        // rupees, per pass and person
const DEFAULT_END = '2026-12-25T00:00:00+05:30';       // the last minute is 24 December, 11:59 PM (India)
const HOLD_MS = 30 * 60 * 1000;

// EARLY_BIRD_UNTIL (optional) moves the end, e.g. 2026-12-25T00:00:00+05:30
const END = (() => {
  const v = Date.parse(process.env.EARLY_BIRD_UNTIL || '');
  return Number.isFinite(v) ? v : Date.parse(DEFAULT_END);
})();

const active = (now = Date.now()) => now < END;
const offerPrice = list => Math.max(1, Number(list) - OFF);
const priceNow = list => (active() ? offerPrice(list) : Number(list));

// For the pages: how long the offer still runs, by the server's clock. null once it is over.
function offerNow() {
  const now = Date.now();
  return active(now) ? { label: 'EARLY BIRD OFFER', off: OFF, ends_at: new Date(END).toISOString(), ends_in_ms: END - now } : null;
}

// Was this payment opened at the offer price? lists: the original prices of its passes.
function isOffer(perPerson, lists) {
  const sum = f => lists.reduce((s, x) => s + f(x), 0);
  return lists.length > 0 && Math.abs(Number(perPerson) - sum(offerPrice)) < 0.005 && sum(offerPrice) !== sum(Number);
}

// The next moments at which an answer that shows prices changes (services/cache.js).
const deadlines = () => [END, END + HOLD_MS];

module.exports = { OFF, END, HOLD_MS, active, offerPrice, priceNow, offerNow, isOffer, deadlines };
