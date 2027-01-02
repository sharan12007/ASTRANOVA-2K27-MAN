/* ==================================================================
   OFFERS: a lower price for some days, per person.

   pass_types.amount always holds the ORIGINAL price and is never changed
   by an offer. Every price the site shows or charges goes through
   priceNow(), which looks at this server's clock: when the offer ends the
   original prices are back by themselves (no deploy, no edit, no job).

   A payment keeps the price it was opened with (payments.per_person).
   One opened during an offer can be paid until HOLD_MS after its end;
   its UTR is accepted later too, because the money may already be sent.

   Keep an offer that is over in the list: payments opened with it are
   recognised by its prices. Offers must not run at the same time.
   ================================================================== */
const HOLD_MS = 30 * 60 * 1000;

// An offer's end can be moved by its environment variable, e.g. 2027-01-04T00:00:00+05:30
const endOf = (env, fallback) => {
  const v = Date.parse(process.env[env] || '');
  return Number.isFinite(v) ? v : Date.parse(fallback);
};

// off: rupees less, per pass and person. passes: the passes it covers, null = every pass.
const OFFERS = [
  // the last minute is 24 December, 11:59 PM (India)
  { label: 'EARLY BIRD OFFER', off: 30, passes: null, end: endOf('EARLY_BIRD_UNTIL', '2026-12-25T00:00:00+05:30') },
  // Tech + Non-Tech at 299 instead of 349; the last minute is 3 January, 11:59 PM (India)
  { label: '2-DAY OFFER', off: 50, passes: ['tech-non-tech'], end: endOf('TECH_NON_TECH_OFFER_UNTIL', '2027-01-04T00:00:00+05:30') }
];

const current = (now = Date.now()) => OFFERS.find(o => now < o.end) || null;
const offerPrice = (offer, id, list) =>
  (!offer || (offer.passes && !offer.passes.includes(id)) ? Number(list) : Math.max(1, Number(list) - offer.off));
const priceNow = (id, list) => offerPrice(current(), id, list);

// For the pages: how long the offer still runs, by the server's clock. null when none runs.
function offerNow() {
  const now = Date.now(), o = current(now);
  return o ? { label: o.label, off: o.off, passes: o.passes, ends_at: new Date(o.end).toISOString(), ends_in_ms: o.end - now } : null;
}

// The offer this payment was opened with, or null (original prices). passes: [{ id, amount }], amount = the original price.
function offerOf(perPerson, passes) {
  const sum = o => passes.reduce((s, p) => s + offerPrice(o, p.id, p.amount), 0);
  const list = sum(null);
  return OFFERS.find(o => sum(o) !== list && Math.abs(Number(perPerson) - sum(o)) < 0.005) || null;
}

// The next moments at which an answer that shows prices changes (services/cache.js).
const deadlines = () => OFFERS.flatMap(o => [o.end, o.end + HOLD_MS]);

module.exports = { HOLD_MS, offerPrice, priceNow, offerNow, offerOf, deadlines };
