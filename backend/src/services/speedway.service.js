/* ==================================================================
   SYNTAX SPEEDWAY — the race behind /speedway.

   Each entry of the event is a car. A lap has 30 checkpoints,
   easy and hard ones in waves; a right answer
   clears one and brings points and as many coins. Coins buy cards and
   clues, and are worth nothing at the end: only points decide places.
   Rules: the Syntax Speedway section of the events workflow. Card costs,
   bonuses, tie-break and the Grand Final cut are the ones written there.

   Who may race is decided here on every request (gate): signed in,
   a paid member of a team whose approved pass includes the event, and
   named in the team's line-up for it. While `speedway_race.test` is on
   (as it is at first) only the test teams written in Race control race,
   with cars of their own: no pass, payment or entry is read or changed
   for them, and registered teams wait at the door. A player only ever receives the
   question of their own current checkpoint, never its answers.

   Every change runs one at a time (a queue in this server, a lock in
   the database), on the server's clock, so two teammates answering at
   once or two cars finishing together always have one clear outcome.

   Live: after each change the race is read once and the difference is
   sent to every open page (Server-Sent Events, GET /api/speedway/live).
   ================================================================== */
const crypto = require('crypto');
const db = require('../db');
const auth = require('./auth.service');
const staffSvc = require('./staff.service');
const teamsSvc = require('./teams.service');
const { follow } = require('./speedway.road');
const { HttpError } = require('../utils/errors');

const EVENT = 'syntax-speedway';
const LAP = 30;
const HAND_MAX = 2;
const LIGHTS_MS = 10 * 1000;       // from the organiser's Start to GO: long enough to reach every screen before the 3, 2, 1
const PIT_MS = 30 * 1000;
const OIL_PIT_MS = 120 * 1000;
const FREEZE_MS = 120 * 1000;
const FREEZE_SELF_MS = 20 * 1000;
const REVERSE_MS = 2 * 60 * 1000;
// Attacks and defence pay in points too, or a lap would be won with Boost and Double alone.
const HIT_POINTS = 10;             // an attack that lands
const STOP_POINTS = { blocked: 10, bounced: 5 }; // an attack stopped by a Shield or by a Reverse: for the team that was attacked
const REVERSE_POINTS = 5;          // Reverse does more than Shield, so it costs more: these points, and the coins of the next right answer
const FREE_POINTS = 5;             // a Reverse that frees the car from a Freeze, oil or a pit stop
const SLIDE_MS = 45 * 1000;        // oil: off the road at once, and the next wrong answer costs OIL_PIT_MS
const OIL_COINS = 5;
const LOOT = 20;                   // Steal takes up to this many coins, and a card
const STEAL_POINTS = 5;
const POINTS = { 1: 10, 2: 20, 3: 30 };   // a right answer: easy, medium, hard
const BOOST_POINTS = 5;
const PRICES = { boost: 15, double: 15, shield: 15, reverse: 15, freeze: 15, oil: 15, steal: 15 }; // coins
// every time a team buys the same card again in a lap, that card costs it this much more: mixing beats repeating
const PRICE_STEP = 5;
const priceFor = (car, name) => PRICES[name] + PRICE_STEP * (car.bought[name] || 0);
const half = n => Math.ceil(n / 2);
const START_COINS = 20;
const FINISH_BONUS = [15, 10, 5];
// Flash sales: half price in the shop. One starts somewhere in each of these parts of the lap; nobody is told before.
const SALE_MS = 2 * 60 * 1000;
const SALE_PARTS = [[0.25, 0.45], [0.6, 0.85]];
// After a Freeze or a Steal a car is safe from that card for a while: 49 rivals could hold the leader for the whole
// lap. With few rivals the wait is short, or the card could be used only once.
const safeMs = n => (n <= 8 ? 90 : n <= 20 ? 180 : 360) * 1000;
// The same team twice in a row: not within this time. It ends by itself, so a race of two or three teams goes on.
const AGAIN_MS = 3 * 60 * 1000;
// The Crossroads: for a team that is stuck. It opens ROAD_MS after the question appeared, with three roads:
//   clue    the question keeps its full worth
//   detour  another, easy question for half the points; DETOURS a lap
//   gamble  four answers and one try for half the points; a wrong pick loses the question and costs a long stop
// Each costs coins. The gamble is always there, also after the other two, and a team with fewer coins than it
// costs pays what it has: no team can be stuck for good.
const ROAD_MS = 90 * 1000;
const ROAD_COINS = { clue: 10, detour: 10, gamble: 5 };
const DETOURS = 5;
const GAMBLE_PIT_MS = 90 * 1000;
const CARDS = Object.keys(PRICES);
const ATTACKS = new Set(['freeze', 'oil', 'steal']);

const ms = t => (t ? new Date(t).getTime() : 0);

/* ---------------- who may come in ---------------- */

const passes = new Map(); // email → { until, gate }: a gate that let someone in, for 15 seconds

// → { pass: 'approved' | 'review' | 'none', team, registered, entry }
async function gate(email) {
  const hit = passes.get(email);
  if (hit && hit.until > Date.now()) return hit.gate;
  const g = await gateDb(email);
  if (g.entry) {
    if (passes.size > 5000) passes.clear();
    passes.set(email, { until: Date.now() + 15000, gate: g });
  }
  return g;
}

// Gmail gives you the same mailbox with or without dots, and organisers type addresses either way
const mail = e => {
  const [name, host = ''] = String(e || '').trim().toLowerCase().split('@');
  return /^(gmail|googlemail)\.com$/.test(host) ? name.split('+')[0].replace(/\./g, '') + '@gmail.com' : name + '@' + host;
};

async function gateDb(email) {
  const { test, testers } = (await db.query('select test, testers from speedway_race where id = 1')).rows[0];
  if (!test) return entryGate(email);
  const mine = testers.find(t => t.emails.some(e => mail(e) === mail(email)));
  if (mine) return { pass: 'approved', team: mine.name, registered: true, entry: mine.id };
  return { ...(await entryGate(email)), entry: null, closed: true };
}

async function entryGate(email) {
  const { rows } = await db.query(
    `select t.id, t.name, tp.paid,
            (select em.entry_id from entry_members em join entries e on e.id = em.entry_id
              where em.team_id = t.id and em.email = tp.email and em.event_id = $2 order by e.label limit 1) as entry_id
       from team_people tp join teams t on t.id = tp.team_id
      where tp.email = $1 and tp.status = 'accepted'
      order by 4 nulls last, tp.paid desc`, [email, EVENT]);
  let team = null, held = false;
  for (const r of rows) {
    team = team || r.name;
    if (!r.paid || !(await teamsSvc.teamEventIds(r.id)).has(EVENT)) continue;
    held = true;
    if (r.entry_id) return { pass: 'approved', team: r.name, registered: true, entry: r.entry_id };
  }
  if (held) return { pass: 'approved', team, registered: false, entry: null };
  const review = (await db.query(
    `select 1 from payments p where p.status = 'review' and p.emails @> array[$1::text]
        and exists (select 1 from pass_events pe where pe.event_id = $2 and pe.pass_id = any(p.pass_ids)) limit 1`,
    [email, EVENT])).rows.length > 0;
  return { pass: review ? 'review' : 'none', team, registered: false, entry: null };
}

// → { user, staff: may see the board, admin: may run the race, gate }
async function whoIs(req) {
  const user = await auth.requireUser(req);
  const [st, g] = await Promise.all([staffSvc.staffOf(user.email), gate(user.email)]);
  return { user, staff: !!st && staffSvc.canEvent(st, EVENT), admin: !!st && st.role === 'admin', gate: g };
}

const gateView = w => ({ pass: w.gate.pass, team: w.gate.team, registered: w.gate.registered, closed: !!w.gate.closed, staff: w.staff, admin: w.admin });

async function requireRacer(req) {
  const user = await auth.requireUser(req);
  const g = await gate(user.email);
  if (g.closed) throw new HttpError(403, 'the race is not open yet');
  if (!g.entry) throw new HttpError(403, 'only players registered for Syntax Speedway can race');
  await ensureCar(g.entry);
  return { user, entry: g.entry };
}

// Race control, with the questions and answers, is for admin addresses alone: no coordinator, no player.
async function requireAdmin(req) {
  const user = await auth.requireUser(req);
  const staff = await staffSvc.staffOf(user.email);
  if (!staff || staff.role !== 'admin') throw new HttpError(403, 'admins only');
  return user;
}

/* ---------------- one change at a time ---------------- */

let tail = Promise.resolve();
let waiting = 0;

// fn(c, race): race is the locked, up-to-date race row
function change(fn) {
  if (waiting >= 1000) throw new HttpError(503, 'the track is very busy, please try again');
  waiting++;
  const run = tail.then(() => db.tx(async c => {
    await db.lockName(c, 'speedway');
    const race = (await c.query('select * from speedway_race where id = 1 for update')).rows[0];
    await finishIfOver(c, race);
    await openSale(c, race);
    const out = await fn(c, race);
    await c.query(`select pg_notify('astra_live', '{"t":"speedway"}')`); // every server hears it once this commits
    return out;
  }));
  tail = run.then(() => {}, () => {});
  const done = () => { waiting--; };
  run.then(done, done);
  return run.then(async out => { await refresh().catch(() => {}); return out; }); // saved: a failed read must not look like a failed change
}

const setRace = async (c, race, patch) => {
  Object.assign(race, patch);
  const keys = Object.keys(patch);
  await c.query(`update speedway_race set ${keys.map((k, i) => `${k} = $${i + 1}`).join(', ')} where id = 1`, keys.map(k => (k === 'sales' || k === 'testers' ? JSON.stringify(patch[k]) : patch[k])));
};

const setCar = async (c, car, patch) => {
  if ('score' in patch) patch.score = Math.max(0, patch.score); // a score never drops below 0
  Object.assign(car, patch);
  const keys = Object.keys(patch);
  await c.query(`update speedway_cars set ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')} where entry_id = $1`,
    [car.entry_id, ...keys.map(k => patch[k])]);
};

const log = (c, race, carNo, kind, data, isPublic = true) => c.query(
  'insert into speedway_log (heat, round_no, car_no, kind, public, data) values ($1, $2, $3, $4, $5, $6)',
  [race.heat, race.round_no, carNo, kind, isPublic, data || {}]);

// The lap is over when its clock runs out: cards left in hand are lost.
async function finishLap(c, race) {
  await setRace(c, race, { status: 'finished', paused_at: null });
  await c.query(`update speedway_cars set hand = '{}', pit_until = null, frozen_until = null,
                   reverse_until = null, oil = false, dbl = false, played = false, last_target = null, thaw_until = null,
                   last_target_at = null, slip_until = null, loot_until = null, half = false, frozen_by = null, oil_by = null, bought = '{}'`);
  await log(c, race, null, 'flag');
}
async function finishIfOver(c, race) {
  if (race.status === 'running' && Date.now() >= ms(race.ends_at)) await finishLap(c, race);
}
// race.sales: [{ at, end, on }], times in ms. `on` once every screen was told.
const saleNow = race => race.sales.find(x => x.on && x.at <= Date.now() && Date.now() < x.end);
async function openSale(c, race) {
  const now = Date.now();
  if (!isLive(race) || !race.sales.some(x => !x.on && x.at <= now && now < x.end)) return;
  await setRace(c, race, { sales: race.sales.map(x => (x.at <= now && now < x.end ? { ...x, on: true } : x)) });
  await log(c, race, null, 'sale');
}

const allCars = async c => (await c.query('select * from speedway_cars order by no')).rows;
const order = (a, b) => b.score - a.score || (ms(a.last_ok_at) || Infinity) - (ms(b.last_ok_at) || Infinity) || a.no - b.no;
// `called` cars belong in this round; those whose team opened the page since the round was opened are `here`, in their pit box
const called = (race, car) => !car.dq && (race.round_no < 2 || car.qualified === true);
const here = (race, car) => car.seen_heat === race.heat;
const inRound = (race, car) => called(race, car) && here(race, car);
const roadFrom = (race, car) => Math.max(ms(car.question_at), ms(race.starts_at)) + ROAD_MS;
const isLive = race => race.status === 'running' && Date.now() >= ms(race.starts_at) && Date.now() < ms(race.ends_at);

function mustRace(race, car) {
  if (race.status === 'paused') throw new HttpError(409, 'the race is paused');
  if (!isLive(race)) throw new HttpError(409, race.status === 'finished' ? 'the lap is over' : 'the race has not started yet');
  if (car.dq) throw new HttpError(403, 'your car is out of the race, please talk to the organisers');
  if (!called(race, car)) throw new HttpError(403, 'your car is not in the Grand Final');
}

/* ---------------- a car for every entry ---------------- */

// Every registered team that can race has a car and a numbered pit box, in the order they registered, also before it comes.
const fillPits = (c, race) => (race.test ? c.query(
  `insert into speedway_cars (entry_id, no)
   select x.id, (select coalesce(max(no), 0) from speedway_cars) + row_number() over (order by x.n)
     from unnest($1::text[]) with ordinality x (id, n)
    where not exists (select 1 from speedway_cars sc where sc.entry_id = x.id)`, [race.testers.map(t => t.id)]) : c.query(
  `insert into speedway_cars (entry_id, no)
   select e.id, (select coalesce(max(no), 0) from speedway_cars) + row_number() over (order by e.created_at, e.id)
     from entries e
    where e.event_id = $1 and not exists (select 1 from speedway_cars sc where sc.entry_id = e.id)
      and exists (select 1 from entry_members em join team_people tp on tp.team_id = em.team_id and tp.email = em.email
                   where em.entry_id = e.id and tp.status = 'accepted' and tp.paid)`, [EVENT]));

// A team opened the page: its car rolls into its box. Once for each round, so the pits show who is there now.
async function ensureCar(entryId) {
  const known = snap && snap.byEntry.get(entryId);
  if (known && here(snap.race, known)) return;
  await change(async (c, race) => {
    const mine = async () => (await c.query('select * from speedway_cars where entry_id = $1', [entryId])).rows[0];
    let car = await mine();
    if (!car) { await fillPits(c, race); car = await mine(); }
    if (!car || here(race, car)) return;
    // too late for GO: the lap clock already runs, but the team gets the whole time on its first question
    await setCar(c, car, { seen_heat: race.heat, ...(isLive(race) ? { question_at: new Date() } : race.status === 'paused' ? { question_at: race.paused_at } : {}) });
    if (called(race, car)) await log(c, race, car.no, 'join');
  });
}

/* ---------------- answers ---------------- */

// "  4,4 , 8 " → "4 4 8": spaces, commas between values and line breaks do not decide an answer
function plain(text, exact) {
  const s = String(text).normalize('NFKC').replace(/[\s,]+/g, ' ').trim().replace(/^(["'`])(.*)\1$/, '$2').trim();
  return exact ? s : s.toLowerCase();
}
// "1,000" also counts as 1000
const thousands = text => (/^\s*\d{1,3}(,\d{3})+\s*$/.test(text) ? String(text).replace(/,/g, '') : text);
const same = (a, text, exact) => plain(a, exact) === plain(text, exact) || plain(a, exact) === plain(thousands(text), exact);

// Leaves the current checkpoint. via: how, when it was not a right answer to its own question:
// 'boost', 'detour', 'gamble' (won) or 'lost' (a lost gamble).
async function clearCheckpoint(c, race, cars, car, { points, coins, via = null }) {
  const patch = {
    cleared: car.cleared + 1, played: false, question_at: new Date(), score: car.score + points, coins: car.coins + coins,
    road: null, clue: false, detour_id: null, choices: null, boosted: via === 'boost', lost: car.lost + (via === 'lost' ? 1 : 0)
  };
  if (via !== 'boost' && via !== 'lost') patch.last_ok_at = new Date();
  let pos = null, bonus = 0;
  if (patch.cleared >= LAP) {
    pos = 1 + cars.filter(x => x.finish_pos).length;
    // the bonuses go to the first three that answered the last question itself
    bonus = !via ? FINISH_BONUS[cars.filter(x => x.bonus > 0).length] || 0 : 0;
    patch.finish_pos = pos;
    patch.bonus = bonus;
    patch.score += bonus;
  }
  await setCar(c, car, patch);
  await log(c, race, car.no, pos ? 'finish' : via === 'lost' ? 'lost' : 'clear', { cp: patch.cleared, points, pos, bonus, ...(via ? { via } : {}) });
  return { points, coins, finish: pos, bonus };
}

// The car of this player, able to answer now, with its question (`main`) and the one on its screen (`q`: a detour, or the same)
async function atQuestion(c, race, entry, b) {
  const cars = await allCars(c);
  const car = cars.find(x => x.entry_id === entry);
  if (!car) throw new HttpError(409, 'reload the page to get your car');
  mustRace(race, car);
  if (car.cleared >= LAP) throw new HttpError(409, 'your car has finished this lap');
  const main = (await c.query('select * from speedway_questions where round_no = $1 and slot = $2 and not detour', [race.round_no, car.cleared + 1])).rows[0];
  const q = car.road === 'detour' ? (await c.query('select * from speedway_questions where id = $1', [car.detour_id])).rows[0] || main : main;
  if (!q || String(q.id) !== String(b.question) || Number(b.heat) !== race.heat) throw new HttpError(409, 'your team is already on another question');
  const now = Date.now();
  if (ms(car.frozen_until) > now) throw new HttpError(409, 'your car is frozen');
  if (ms(car.pit_until) > now) throw new HttpError(409, 'your car is in the pit');
  if (ms(car.slip_until) > now) throw new HttpError(409, 'your car slid off on oil');
  return { cars, car, main, q };
}

// A wrong answer: into the pit, longer on oil, and Double costs 10 points
async function toPit(c, race, car, time) {
  const pit = car.oil ? Math.max(OIL_PIT_MS, time) : time;
  const lost = car.dbl ? Math.min(10, car.score) : 0;
  await setCar(c, car, { pit_until: new Date(Date.now() + pit), oil: false, oil_by: null, score: car.score - lost });
  await log(c, race, car.no, 'pit', { seconds: pit / 1000 });
  return { ok: false, lost, pit: pit / 1000 };
}

// A right answer. Double doubles the points, not the coins.
async function rightAnswer(c, race, cars, car, level, via) {
  const worth = via ? POINTS[level] / 2 : POINTS[level];
  const points = worth * (car.dbl ? 2 : 1);
  const coins = car.half ? 0 : worth; // the price of a Reverse
  await setCar(c, car, { dbl: false, half: false });
  return { ok: true, ...(await clearCheckpoint(c, race, cars, car, { points, coins, via })) };
}

async function answer(req) {
  const { user, entry } = await requireRacer(req);
  const b = req.body || {};
  const text = String(b.answer == null ? '' : b.answer).slice(0, 200);
  if (!plain(text)) throw new HttpError(400, 'type your answer first');
  const out = await change(async (c, race) => {
    const { cars, car, main, q } = await atQuestion(c, race, entry, b);
    if (car.road === 'gamble') throw new HttpError(409, 'your team chose the Gamble: pick one of the four answers');
    const ok = q.answers.some(a => same(a, text, q.exact));
    await log(c, race, car.no, 'try', { cp: car.cleared + 1, ok, text, by: user.email, ...(car.road ? { road: car.road } : {}) }, false);
    return ok ? rightAnswer(c, race, cars, car, main.level, car.road) : toPit(c, race, car, PIT_MS);
  });
  return { ...out, ...view(entry) };
}

/* ---------------- the Crossroads ---------------- */

const shuffled = list => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
// The next detour this team has not driven, on another subject than the question it leaves
const nextDetour = (all, car, main) => {
  const left = all.filter(x => !car.detours.some(d => String(d) === String(x.id)));
  return left.find(x => x.kind !== main.kind) || left[0];
};

// { question, heat, go: 'clue' | 'detour' | 'gamble' } takes a road · { question, heat, pick: 'one of the four answers' } ends a gamble
async function road(req) {
  const { user, entry } = await requireRacer(req);
  const b = req.body || {};
  const out = await change(async (c, race) => {
    const { cars, car, main } = await atQuestion(c, race, entry, b);
    if (b.pick !== undefined) {
      if (car.road !== 'gamble' || !car.choices.includes(String(b.pick))) throw new HttpError(409, 'pick one of the four answers');
      const ok = b.pick === main.answers[0];
      await log(c, race, car.no, 'try', { cp: car.cleared + 1, ok, text: b.pick, by: user.email, road: 'gamble' }, false);
      if (ok) return rightAnswer(c, race, cars, car, main.level, 'gamble');
      const pit = await toPit(c, race, car, GAMBLE_PIT_MS);
      return { ...pit, moved: true, ...(await clearCheckpoint(c, race, cars, car, { points: 0, coins: 0, via: 'lost' })) };
    }
    if (roadFrom(race, car) > Date.now()) throw new HttpError(409, 'the Crossroads is not open yet');
    if (car.road === 'gamble') throw new HttpError(409, 'your team already chose the Gamble');
    let paid = 0;
    const pay = () => {
      paid = ROAD_COINS[b.go];
      if (car.coins < paid) throw new HttpError(409, `a ${b.go} costs ${paid} coins and you have ${car.coins}`);
    };
    if (b.go === 'clue') {
      if (!main.clue || car.road) throw new HttpError(409, 'there is no clue here');
      if (car.clue) throw new HttpError(409, 'your team already has the clue');
      pay();
      await setCar(c, car, { coins: car.coins - paid, clue: true });
    } else if (b.go === 'detour') {
      if (car.road) throw new HttpError(409, 'your team is already on a detour');
      if (car.detours.length >= DETOURS) throw new HttpError(409, `${DETOURS} detours a lap, and you have used them`);
      const all = (await c.query('select id, kind from speedway_questions where round_no = $1 and detour and slot is not null order by slot', [race.round_no])).rows;
      const next = nextDetour(all, car, main);
      if (!next) throw new HttpError(409, 'there is no detour here');
      pay();
      await setCar(c, car, { coins: car.coins - paid, road: 'detour', detour_id: next.id, detours: [...car.detours, next.id] });
    } else if (b.go === 'gamble') {
      paid = Math.min(ROAD_COINS.gamble, car.coins);
      await setCar(c, car, { coins: car.coins - paid, road: 'gamble', detour_id: null, choices: shuffled([main.answers[0], ...main.wrong]) });
    } else throw new HttpError(400, 'go: unknown');
    await log(c, race, car.no, 'road', { cp: car.cleared + 1, road: b.go }, b.go !== 'clue');
    return { road: b.go, paid };
  });
  return { ...out, ...view(entry) };
}

/* ---------------- cards ---------------- */

const without = (hand, card) => { const i = hand.indexOf(card); return hand.filter((_, j) => j !== i); };

// { do: 'buy', card, price, seen } | { do: 'play', card, target, question } | { do: 'drop', card, seen }. An attack always names its target.
// `seen` (the hand), `price` and `question` are what the player's screen showed: a double tap, a try again after a lost
// connection, a teammate who was quicker or a sale that has just ended must never cost a team something it did not see.
async function card(req) {
  const { entry } = await requireRacer(req);
  const b = req.body || {};
  const name = String(b.card || '');
  const out = await change(async (c, race) => {
    const cars = await allCars(c);
    const car = cars.find(x => x.entry_id === entry);
    if (!car) throw new HttpError(409, 'reload the page to get your car');
    if (Array.isArray(b.seen) && [...b.seen].sort().join() !== [...car.hand].sort().join()) throw new HttpError(409, 'your cards have just changed, nothing was done: look at your hand and choose again');
    if (b.do === 'buy') return buy(c, race, car, name, b.price);
    mustRace(race, car);
    if (!car.hand.includes(name)) throw new HttpError(409, 'that card has just left your hand: a rival stole it or your team used it');
    if (b.do === 'drop') {
      await setCar(c, car, { hand: without(car.hand, name) });
      return {};
    }
    if (b.do !== 'play') throw new HttpError(400, 'do: unknown');
    if (b.question && (name === 'boost' || name === 'double')) {
      const main = (await c.query('select id from speedway_questions where round_no = $1 and slot = $2 and not detour', [race.round_no, car.cleared + 1])).rows[0];
      const on = car.road === 'detour' ? car.detour_id : main && main.id;
      if (String(on) !== String(b.question)) throw new HttpError(409, 'your team has just moved to another question: the card is still in your hand');
    }
    return play(c, race, cars, car, name, Number(b.target) || 0);
  });
  return { ...out, ...view(entry) };
}

// Any time during a lap, and one card in the break before the Grand Final (the Pit Shop).
async function buy(c, race, car, name, shown) {
  if (!CARDS.includes(name)) throw new HttpError(400, 'card: unknown');
  const pitShop = race.shop_open && !isLive(race);
  if (pitShop) {
    if (car.dq || !car.qualified) throw new HttpError(403, 'the Pit Shop is for Grand Final cars');
    if (car.shop_used) throw new HttpError(409, 'you already bought your card for the final');
  } else {
    mustRace(race, car);
    if (car.finish_pos) throw new HttpError(409, 'your car has finished this lap');
  }
  if (car.hand.length >= HAND_MAX) throw new HttpError(409, `you can hold ${HAND_MAX} cards: play one or throw one away first`);
  const full = priceFor(car, name);
  const price = !pitShop && saleNow(race) ? half(full) : full;
  if (shown !== undefined && price > Number(shown)) throw new HttpError(409, `${Number(shown) === half(full) ? 'the flash sale has just ended' : 'the price has just changed'}: ${name} costs you ${price} coins now, and nothing was bought`);
  if (car.coins < price) throw new HttpError(409, `${name} costs ${price} coins and you have ${car.coins}`);
  await setCar(c, car, { coins: car.coins - price, hand: [...car.hand, name], bought: { ...car.bought, [name]: (car.bought[name] || 0) + 1 }, ...(pitShop ? { shop_used: true } : {}) });
  await log(c, race, car.no, 'buy');
  return { bought: name, price };
}

const wait = t => { const s = Math.ceil(t / 1000); return s < 60 ? `${s} seconds` : `${Math.floor(s / 60)} min ${s % 60} s`; };

async function play(c, race, cars, car, name, targetNo) {
  const now = Date.now();
  if (car.finish_pos) throw new HttpError(409, 'your car has finished this lap');
  if (car.played) throw new HttpError(409, 'one card between checkpoints: clear the next one first');
  if (name === 'shield') throw new HttpError(400, 'keep Shield in your hand: it works by itself');
  if (name === 'boost' && car.cleared >= LAP - 1) throw new HttpError(409, 'Boost cannot be used on the last checkpoint');
  // a boosted checkpoint brings no card (rule book), so no second Boost out of it: spare coins must not buy a run of checkpoints
  if (name === 'boost' && car.boosted) throw new HttpError(409, 'no Boost right after a Boost: answer this one first');
  let target = null;
  if (ATTACKS.has(name)) {
    if (car.hand.includes('shield')) throw new HttpError(409, 'you cannot attack while you hold a Shield');
    target = cars.find(x => x.no === targetNo);
    if (!targetNo) throw new HttpError(400, 'choose the team to hit');
    if (!target || target === car || !inRound(race, target) || (target.finish_pos)) throw new HttpError(409, 'pick a car that is still racing');
    if (car.last_target === target.no && ms(car.last_target_at) + AGAIN_MS > now) throw new HttpError(409, `you hit that team last time: again in ${wait(ms(car.last_target_at) + AGAIN_MS - now)}, or pick another team`);
    if (name === 'freeze' && ms(target.thaw_until) > now) throw new HttpError(409, `that car was frozen a short time ago: it is safe from Freeze for ${wait(ms(target.thaw_until) - now)}`);
    if (name === 'steal' && ms(target.loot_until) > now) throw new HttpError(409, `that team was robbed a short time ago: it is safe from Steal for ${wait(ms(target.loot_until) - now)}`);
    if (name === 'oil' && car.coins < OIL_COINS) throw new HttpError(409, `Oil Slick costs ${OIL_COINS} coins when you play it, and you have ${car.coins}`);
    // a card that would do nothing is not lost: somebody was quicker
    if (name === 'oil' && target.oil && ms(target.reverse_until) <= now) throw new HttpError(409, 'that car is already on oil: your card is still in your hand');
    if (name === 'steal' && !target.hand.length && !target.coins && ms(target.reverse_until) <= now) throw new HttpError(409, 'that team has no card and no coins now: your card is still in your hand');
  }
  await setCar(c, car, { hand: without(car.hand, name), played: true });

  // Costs apply even when the attack is blocked.
  if (name === 'boost') {
    if (car.cleared < LAP) {
      const r = await clearCheckpoint(c, race, cars, car, { points: BOOST_POINTS, coins: 0, via: 'boost' });
      await log(c, race, car.no, 'card', { card: name });
      return { played: name, ...r };
    }
  } else if (name === 'double') {
    await setCar(c, car, { dbl: true });
  } else if (name === 'reverse') {
    await setCar(c, car, { reverse_until: new Date(now + REVERSE_MS), half: true });
    const stuck = car.oil || [car.frozen_until, car.slip_until, car.pit_until].some(t => ms(t) > now);
    const back = await sendBack(c, race, cars, car, now);
    const points = stuck ? FREE_POINTS : 0;
    await setCar(c, car, { pit_until: null, score: Math.max(0, car.score - REVERSE_POINTS) + points });
    await log(c, race, car.no, 'card', { card: name, back, points });
    return { played: name, back, points };
  } else if (target) {
    await setCar(c, car, { last_target: target.no, last_target_at: new Date(now) });
    if (name === 'freeze') await setCar(c, car, { frozen_until: new Date(Math.max(ms(car.frozen_until), now + FREEZE_SELF_MS)) });
    else if (name === 'oil') await setCar(c, car, { coins: car.coins - OIL_COINS });
    const safe = safeMs(cars.filter(x => inRound(race, x)).length);
    let got;

    let effect = 'hit';
    if (ms(target.reverse_until) > now) {
      effect = 'bounced';
      got = await hit(c, now, name, target, car, safe);
    } else if (target.hand.includes('shield')) {
      effect = 'blocked';
      await setCar(c, target, { hand: without(target.hand, 'shield') });
    } else {
      got = await hit(c, now, name, car, target, safe);
    }
    const winner = effect === 'hit' ? car : target;
    const points = effect === 'hit' ? HIT_POINTS : STOP_POINTS[effect];
    if (name === 'steal') { // points, and coins for the points a team does not have yet
      const pays = Math.min(STEAL_POINTS, car.score);
      await setCar(c, car, { score: car.score - pays, coins: Math.max(0, car.coins - (STEAL_POINTS - pays)) });
    }
    if (points) await setCar(c, winner, { score: winner.score + points });
    await log(c, race, car.no, 'card', { card: name, target: target.no, effect, points, ...(got || {}) });
    return { played: name, effect, target: target.no, points, ...(got || {}) };
  }
  await log(c, race, car.no, 'card', { card: name });
  return { played: name };
}

// `by` hits `on` (the other way round when a Reverse bounced it)
async function hit(c, now, name, by, on, safe) {
  if (name === 'freeze') await setCar(c, on, { frozen_until: new Date(Math.max(ms(on.frozen_until), now + FREEZE_MS)), thaw_until: new Date(now + FREEZE_MS + safe), frozen_by: by.no });
  if (name === 'oil') await setCar(c, on, { oil: true, slip_until: new Date(now + SLIDE_MS), oil_by: by.no });
  if (name === 'steal') {
    const coins = Math.min(LOOT, on.coins);
    const card = on.hand.length ? on.hand[crypto.randomInt(on.hand.length)] : null;
    await setCar(c, on, { coins: on.coins - coins, loot_until: new Date(now + safe), ...(card ? { hand: without(on.hand, card) } : {}) });
    await setCar(c, by, { coins: by.coins + coins, ...(card && by.hand.length < HAND_MAX ? { hand: [...by.hand, card] } : {}) });
    return { loot: coins, cards: card ? 1 : 0 };
  }
}

// Reverse also undoes what holds the car now: a Freeze or oil goes back to the team that sent it, for the time that
// is left. A team that has finished, is safe or has a Reverse of its own gets nothing back; a Shield stops it.
async function sendBack(c, race, cars, car, now) {
  const back = [];
  const from = no => cars.find(x => x.no === no && x !== car && inRound(race, x) && !x.finish_pos);
  const takes = async x => {
    if (!x || ms(x.reverse_until) > now) return false;
    if (!x.hand.includes('shield')) return true;
    await setCar(c, x, { hand: without(x.hand, 'shield') });
    return false;
  };
  if (car.frozen_by && ms(car.frozen_until) > now) {
    const x = from(car.frozen_by), until = car.frozen_until;
    if (x && ms(x.thaw_until) <= now && await takes(x)) {
      const safe = safeMs(cars.filter(y => inRound(race, y)).length);
      await setCar(c, x, { frozen_until: new Date(Math.max(ms(x.frozen_until), ms(until))), thaw_until: new Date(ms(until) + safe), frozen_by: car.no });
      back.push({ card: 'freeze', no: x.no });
    }
    await setCar(c, car, { frozen_until: null, frozen_by: null });
  }
  if (car.oil) {
    const x = from(car.oil_by), until = car.slip_until;
    if (x && !x.oil && await takes(x)) {
      await setCar(c, x, { oil: true, oil_by: car.no, ...(ms(until) > now ? { slip_until: until } : {}) });
      back.push({ card: 'oil', no: x.no });
    }
    await setCar(c, car, { oil: false, oil_by: null, slip_until: null });
  }
  return back;
}

/* ---------------- the live picture ---------------- */

let snap = null;          // { at, race, cars, byEntry, questions, feed, views }
const STALE_MS = 10 * 1000;
let refreshing = null;
let again = false;
let timers = [];
const clients = new Set(); // { res, entry, sentMe }

function raceView(r) {
  return {
    heat: r.heat, round: r.round_no, status: r.status, minutes: r.minutes, starts: ms(r.starts_at), ends: ms(r.ends_at),
    paused: ms(r.paused_at), cut: r.cut_done, shop: r.shop_open, rehearsal: r.rehearsal, checkpoints: LAP, prices: PRICES,
    points: Object.values(POINTS), bonus: FINISH_BONUS, sale: Math.max(0, ...r.sales.filter(x => x.on).map(x => x.end)),
    road: { ...ROAD_COINS, detours: DETOURS, wait: ROAD_MS, pit: GAMBLE_PIT_MS }, start_coins: START_COINS
  };
}
function carView(x, race) {
  return {
    no: x.no, here: here(race, x), box: x.grid || x.no, name: x.name, cleared: x.cleared, score: x.score, ok: ms(x.last_ok_at), pit: ms(x.pit_until), frozen: ms(x.frozen_until),
    rev: ms(x.reverse_until), oil: x.oil, cards: x.hand.length, fin: x.finish_pos || 0, r1: x.r1_score, q: x.qualified, dq: x.dq, lost: x.lost, thaw: ms(x.thaw_until),
    slip: ms(x.slip_until), loot: ms(x.loot_until), bare: !x.coins && !x.hand.length
  };
}

// What only this team sees. The question leaves the server only while its lap runs.
function meView(entryId) {
  const x = snap && snap.byEntry.get(entryId);
  if (!x) return null;
  const { race } = snap;
  let question = null, cross = null;
  if (isLive(race) && inRound(race, x) && x.cleared < LAP) {
    const here = snap.questions.filter(k => k.round_no === race.round_no);
    const main = here.find(k => !k.detour && k.slot === x.cleared + 1);
    const q = (x.road === 'detour' && here.find(k => String(k.id) === String(x.detour_id))) || main;
    if (main) {
      question = { id: String(q.id), slot: main.slot, level: main.level, kind: q.kind, title: q.title, prompt: q.prompt, figure: q.figure, c: q.code_c, py: q.code_py };
      // The clue and the four answers are sent only to a team that took that road
      cross = {
        at: roadFrom(race, x), road: x.road, clue: x.clue ? main.clue : null, choices: x.road === 'gamble' ? x.choices : null,
        has_clue: !!main.clue, has_detour: !!nextDetour(here.filter(k => k.detour), x, main), detours: Math.max(0, DETOURS - x.detours.length)
      };
    }
  }
  return {
    no: x.no, coins: x.coins, hand: x.hand, dbl: x.dbl, played: x.played, boosted: x.boosted, half: x.half,
    prices: Object.fromEntries(CARDS.map(k => [k, priceFor(x, k)])),
    last_target: x.last_target, again: x.last_target ? ms(x.last_target_at) + AGAIN_MS : 0,
    in_round: called(race, x), shop: race.shop_open && x.qualified === true && !x.dq && !x.shop_used, question, cross
  };
}

async function load() {
  const [race, cars, questions, feed] = await Promise.all([
    db.query('select * from speedway_race where id = 1'),
    db.query(`select sc.*, t.name || case when (select count(*) from entries x where x.team_id = e.team_id and x.event_id = e.event_id) > 1
                                          then ' · ' || e.label else '' end as name
                from speedway_cars sc left join entries e on e.id = sc.entry_id left join teams t on t.id = e.team_id order by sc.no`),
    db.query('select id, round_no, slot, level, kind, title, prompt, figure, code_c, code_py, clue, detour from speedway_questions where slot is not null order by slot'),
    db.query(`select id, at, car_no, kind, data from speedway_log where public
                 and heat = (select heat from speedway_race where id = 1) order by id desc limit 40`)
  ]);
  for (const x of cars.rows) if (!x.name) x.name = (race.rows[0].testers.find(t => t.id === x.entry_id) || {}).name || 'Test car';
  const views = follow(raceView(race.rows[0]), cars.rows.map(x => carView(x, race.rows[0])));
  return {
    race: race.rows[0], cars: cars.rows, shown: new Map(views.map(v => [v.no, v])), questions: questions.rows,
    feed: feed.rows.reverse().map(f => ({ id: Number(f.id), at: ms(f.at), no: f.car_no, kind: f.kind, ...f.data })),
    byEntry: new Map(cars.rows.map(x => [x.entry_id, x])),
    at: Date.now(), views: new Map(views.map(v => [v.no, JSON.stringify(v)]))
  };
}

function put(cl, text) {
  try { cl.res.write('data: ' + text + '\n\n'); } catch (e) { /* closed */ }
}
const wire = obj => JSON.stringify({ now: Date.now(), ...obj });

function full() {
  return { race: raceView(snap.race), cars: [...snap.shown.values()], feed: snap.feed };
}

function sendMe(cl) {
  if (!cl.entry) return;
  const me = JSON.stringify(meView(cl.entry));
  if (me === cl.sentMe) return;
  cl.sentMe = me;
  put(cl, `{"now":${Date.now()},"me":${me}}`);
}

// Reads the race once and sends what changed. Calls that arrive meanwhile share one more read.
function refresh() {
  if (refreshing) { again = true; return refreshing; }
  refreshing = (async () => {
    do {
      again = false;
      const old = snap;
      snap = await load();
      publish(old);
    } while (again);
  })().finally(() => { refreshing = null; });
  return refreshing;
}
// The database said the race changed (this server or another one).
let soon = null;
function changed() {
  if (!clients.size && !snap) return;
  if (!soon) soon = setTimeout(() => { soon = null; refresh().catch(() => {}); }, 60);
}

const who = race => JSON.stringify([race.test, race.testers]);
function publish(old) {
  plan();
  // the test began, changed or ended: every page asks again who it is
  if (old && who(old.race) !== who(snap.race)) {
    passes.clear();
    for (const cl of clients) try { cl.res.end(); } catch (e) { /* closed */ }
    return;
  }
  if (!clients.size) return;
  const race = JSON.stringify(raceView(snap.race));
  const d = {};
  if (!old || JSON.stringify(raceView(old.race)) !== race) d.race = raceView(snap.race);
  if (!old || old.race.heat !== snap.race.heat || old.cars.length > snap.cars.length) Object.assign(d, full(), { all: true });
  else {
    const cars = snap.cars.filter(x => old.views.get(x.no) !== snap.views.get(x.no)).map(x => snap.shown.get(x.no));
    if (cars.length) d.cars = cars;
    const lastId = old.feed.length ? old.feed[old.feed.length - 1].id : 0;
    const feed = snap.feed.filter(f => f.id > lastId);
    if (feed.length) d.feed = feed;
  }
  const text = Object.keys(d).length ? wire(d) : null;
  for (const cl of clients) {
    if (text) put(cl, text);
    sendMe(cl);
  }
}

// Wake up when the lights go out (questions appear) and when the clock runs out.
function plan() {
  timers.forEach(clearTimeout);
  timers = [];
  const r = snap.race;
  if (r.status !== 'running') return;
  const now = Date.now();
  if (ms(r.starts_at) > now) timers.push(setTimeout(() => clients.forEach(sendMe), ms(r.starts_at) - now + 5));
  for (const x of r.sales) if (!x.on && x.end > now) timers.push(setTimeout(() => change(async () => {}).catch(() => {}), Math.max(x.at - now + 5, 5)));
  timers.push(setTimeout(() => change(async () => {}).catch(() => {}), Math.max(ms(r.ends_at) - now + 5, 5)));
}

const view = entryId => ({ now: Date.now(), ...full(), all: true, me: entryId ? meView(entryId) : null });

/* ---------------- reading ---------------- */

// For the team page: does its button to the race lead somewhere yet?
let openAt = { at: 0, open: false, racing: false };
async function isOpen() {
  if (Date.now() - openAt.at > 10000) {
    const r = (await db.query('select test, status from speedway_race where id = 1')).rows[0];
    openAt = { at: Date.now(), open: !r.test, racing: ['running', 'paused'].includes(r.status) };
  }
  return { open: openAt.open, racing: openAt.racing }; // racing: not the moment to restart this server
}

async function enter(req) {
  const w = await whoIs(req);
  const allowed = !!w.gate.entry || w.staff;
  if (!allowed) return { w, allowed };
  if (!snap || Date.now() - snap.at > STALE_MS) await refresh(); // normally kept fresh by every change
  if (w.gate.entry) await ensureCar(w.gate.entry);
  return { w, allowed };
}

// Everything the page needs at once. Not allowed in → only the gate: which step is missing.
async function state(req) {
  const { w, allowed } = await enter(req);
  return { gate: gateView(w), allowed, ...(allowed ? view(w.gate.entry) : { now: Date.now() }) };
}

const PING_MS = 20 * 1000; // keeps the line open, and every page's clock right
const MAX_AGE_MS = 25 * 60 * 1000; // the page comes back with a fresh sign-in token, and the gate is checked again

async function stream(req, res) {
  const { w, allowed } = await enter(req);
  if (w.gate.closed && !allowed) throw new HttpError(403, 'the race is not open yet');
  if (!allowed) throw new HttpError(403, 'only players registered for Syntax Speedway can enter');
  if (clients.size >= 3000) throw new HttpError(503, 'live updates are busy, the page checks by itself instead');
  if (req.destroyed) return;
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive', 'X-Accel-Buffering': 'no'
  });
  const cl = { res, entry: w.gate.entry, sentMe: JSON.stringify(meView(w.gate.entry)) };
  put(cl, JSON.stringify({ gate: gateView(w), ...view(cl.entry) }));
  clients.add(cl);
  const ping = setInterval(() => { try { res.write(`data: {"now":${Date.now()}}\n\n`); } catch (e) { /* closed */ } }, PING_MS);
  const age = setTimeout(() => { try { res.end(); } catch (e) { /* closed */ } }, MAX_AGE_MS);
  const done = () => { clearInterval(ping); clearTimeout(age); clients.delete(cl); };
  req.on('close', done);
  res.on('error', done);
}

/* ---------------- race control ---------------- */

// How many go to the Grand Final (event guide)
const cutSize = n => (n <= 8 ? n : n <= 15 ? 6 : n <= 30 ? 8 : 10);

async function control(req) {
  await requireAdmin(req);
  await refresh();
  const [questions, tries, entered] = await Promise.all([
    db.query('select * from speedway_questions order by round_no, detour, slot nulls last, id'),
    db.query(`select id, at, car_no as no, data from speedway_log where kind = 'try'
                 and heat = (select heat from speedway_race where id = 1) order by id desc limit 80`),
    db.query('select count(*)::int as n from entries where event_id = $1', [EVENT])
  ]);
  const racing = snap.cars.filter(x => inRound(snap.race, x));
  const screens = {}; // car number -> pages open now
  for (const cl of clients) { const x = cl.entry && snap.byEntry.get(cl.entry); if (x) screens[x.no] = (screens[x.no] || 0) + 1; }
  return {
    ...view(null), sales: snap.race.sales, coins: Object.fromEntries(snap.cars.map(x => [x.no, x.coins])), watching: clients.size, screens, test: snap.race.test, testers: snap.race.testers,
    entered: snap.race.test ? snap.race.testers.length : entered.rows[0].n, cut_size: cutSize(racing.length),
    questions: questions.rows.map(q => ({ ...q, id: String(q.id) })),
    tries: tries.rows.map(t => ({ id: Number(t.id), at: ms(t.at), no: t.no, ...t.data }))
  };
}

// Takes back the Grand Final list this page wrote on the results (a rehearsal, or a round run again)
async function undoCut(c) {
  await c.query(
    `delete from entry_rounds r using entries e where e.id = r.entry_id and e.event_id = $1 and r.round_no = 1 and r.checked_in_by = 'speedway'`, [EVENT]);
  await c.query(
    `update entry_rounds r set result = null, result_by = null, result_at = null from entries e
      where e.id = r.entry_id and e.event_id = $1 and r.round_no = 1 and r.result_by = 'speedway'`, [EVENT]);
}

// no cars, no scores
async function clear(c, race) {
  if (!race.test) await undoCut(c);
  await c.query('delete from speedway_cars');
  await setRace(c, race, {
    heat: race.heat + 1, round_no: 0, status: 'closed', minutes: 70, starts_at: null, ends_at: null, paused_at: null,
    cut_done: false, shop_open: false, rehearsal: false, sales: []
  });
}

const ACTIONS = {
  // a round opens: every car goes back to the start line
  async open(c, race, b) {
    const round = Number(b.round);
    if (![1, 2].includes(round)) throw new HttpError(400, 'round: 1 or 2');
    if (['running', 'paused'].includes(race.status)) throw new HttpError(409, 'end this lap first');
    const cars = await allCars(c);
    if (round === 2 && !(race.round_no >= 1 && race.cut_done)) throw new HttpError(409, 'choose the Grand Final teams first');
    const erases = round < 2 ? cars.some(x => x.score > 0) : race.round_no === 2 && race.status === 'finished';
    if (erases && !b.sure) throw new HttpError(409, 'this erases the scores of the lap that was already raced', { confirm: true });
    if (round < 2 && !race.test) await undoCut(c);
    await fillPits(c, race);
    // the front of the Grand Final grid goes to the best of the Qualifying Lap; before that a box has the car's number
    const front = round === 2 ? cars.filter(x => x.qualified && !x.dq).sort((x, y) => y.r1_score - x.r1_score || x.grid - y.grid || order({ ...x, score: 0 }, { ...y, score: 0 })).map(x => x.entry_id) : [];
    await c.query('update speedway_cars set grid = array_position($1::text[], entry_id)', [front]);
    // whoever has the page open is in the pits already
    await c.query('update speedway_cars set seen_heat = $1 where entry_id = any($2)', [race.heat + 1, [...new Set([...clients].map(x => x.entry).filter(Boolean))]]);
    await c.query(
      `update speedway_cars set cleared = 0, pit_until = null, frozen_until = null, reverse_until = null, oil = false,
              dbl = false, played = false, last_target = null, finish_pos = null, question_at = null, bonus = 0, lost = 0,
              road = null, clue = false, detour_id = null, detours = '{}', choices = null, boosted = false, thaw_until = null,
              last_target_at = null, slip_until = null, loot_until = null, half = false, frozen_by = null, oil_by = null, bought = '{}'
              ${round < 2 ? `, score = 0, r1_score = null, last_ok_at = null, hand = '{}', qualified = null, shop_used = false, coins = ${START_COINS}, r1_coins = null`
                : race.round_no === 2 ? ', score = coalesce(r1_score, 0), coins = coalesce(r1_coins, coins), last_ok_at = null' : ''}`);
    await setRace(c, race, {
      heat: race.heat + 1, round_no: round, status: 'lobby', starts_at: null, ends_at: null, paused_at: null, sales: [],
      minutes: 70, rehearsal: false, ...(round < 2 ? { cut_done: false, shop_open: false } : {})
    });
    await log(c, race, null, 'open');
  },
  async start(c, race, b) {
    if (race.status !== 'lobby') throw new HttpError(409, 'open the round first');
    const minutes = Math.round(Number(b.minutes) || race.minutes);
    if (minutes < 1 || minutes > 180) throw new HttpError(400, 'minutes: 1 to 180');
    const qs = (await c.query('select slot, sample from speedway_questions where round_no = $1 and slot is not null and not detour', [race.round_no])).rows;
    for (let s = 1; s <= LAP; s++) {
      if (!qs.some(q => q.slot === s)) throw new HttpError(409, `checkpoint ${s} has no question`);
    }
    const samples = qs.some(q => q.sample);
    // Meant to start when every team has come; one that does not come must not stop the event, so this only asks.
    const list = (await allCars(c)).filter(x => called(race, x));
    const away = list.filter(x => !here(race, x)).map(x => x.no);
    if (away.length === list.length) throw new HttpError(409, 'no team is in the pits yet');
    if ((samples && !b.rehearsal) || (away.length && !b.without)) {
      throw new HttpError(409, [
        away.length ? `${away.length} of ${list.length} teams ${away.length === 1 ? 'has' : 'have'} not come yet` : '',
        samples ? 'this round still has sample questions and their answers are public, so it can only be a rehearsal' : ''
      ].filter(Boolean).join('. Also, '), { confirm: true, away });
    }
    const starts = Date.now() + LIGHTS_MS;
    const lap = minutes * 60000;
    const sales = SALE_PARTS.map(([from, to]) => {
      const at = Math.round(starts + lap * from + crypto.randomInt(Math.max(1, Math.round(lap * (to - from)))));
      return { at, end: at + SALE_MS, on: false };
    });
    await setRace(c, race, {
      status: 'running', minutes, starts_at: new Date(starts), ends_at: new Date(starts + minutes * 60000), shop_open: false, rehearsal: samples, sales
    });
    await log(c, race, null, 'start');
  },
  // stops the countdown: back to the pits
  async hold(c, race) {
    if (race.status !== 'running' || Date.now() >= ms(race.starts_at)) throw new HttpError(409, 'the race has already started');
    await setRace(c, race, { status: 'lobby', starts_at: null, ends_at: null, sales: [], rehearsal: false });
    await log(c, race, null, 'hold');
  },
  async pause(c, race) {
    if (!isLive(race)) throw new HttpError(409, 'the race is not running');
    await setRace(c, race, { status: 'paused', paused_at: new Date() });
    await log(c, race, null, 'pause');
  },
  // every clock moves on by the length of the pause
  async resume(c, race) {
    if (race.status !== 'paused') throw new HttpError(409, 'the race is not paused');
    const at = race.paused_at;
    const gap = Date.now() - ms(at);
    for (const k of ['pit_until', 'frozen_until', 'reverse_until', 'thaw_until', 'slip_until', 'loot_until']) {
      await c.query(`update speedway_cars set ${k} = ${k} + $1 * interval '1 millisecond' where ${k} > $2`, [gap, at]);
    }
    await c.query(`update speedway_cars set last_target_at = last_target_at + $1 * interval '1 millisecond'`, [gap]);
    // the pause does not count as time on the question
    await c.query(`update speedway_cars set question_at = coalesce(question_at, $2) + $1 * interval '1 millisecond'`, [gap, race.starts_at]);
    await setRace(c, race, { status: 'running', ends_at: new Date(ms(race.ends_at) + gap), paused_at: null,
      sales: race.sales.map(x => (x.end > ms(at) ? { ...x, at: x.on ? x.at : x.at + gap, end: x.end + gap } : x))
    });
    await log(c, race, null, 'resume');
  },
  async extend(c, race, b) {
    const m = Math.round(Number(b.minutes));
    if (!['running', 'paused'].includes(race.status) || !m || Math.abs(m) > 60) throw new HttpError(409, 'the clock can change by up to 60 minutes while a lap runs');
    const ends = ms(race.ends_at) + m * 60000;
    if (ends < Date.now() + 5000) throw new HttpError(409, 'that would end the lap now: use END LAP');
    await setRace(c, race, { ends_at: new Date(ends) });
    await log(c, race, null, 'time', { minutes: m });
  },
  async end(c, race) {
    if (!['running', 'paused'].includes(race.status)) throw new HttpError(409, 'no lap is running');
    await finishLap(c, race);
  },
  // the best cars of Round 1 go to the Grand Final; also marked on the RESULTS page
  async cut(c, race, b) {
    if (race.round_no !== 1 || race.status !== 'finished') throw new HttpError(409, 'the Grand Final teams are chosen after the Qualifying Lap');
    const cars = (await allCars(c)).filter(x => inRound(race, x)).sort(order);
    const n = Math.round(Number(b.count) || cutSize(cars.length));
    if (n < 1 || n > 50) throw new HttpError(400, 'count: 1 to 50');
    if (race.cut_done && (await allCars(c)).some(x => x.shop_used)) throw new HttpError(409, 'a team already bought a card, so the list is final');
    if (!race.test) await undoCut(c);
    await c.query('update speedway_cars set qualified = false, r1_score = score, r1_coins = coins');
    const through = cars.slice(0, n).map(x => x.entry_id);
    await c.query('update speedway_cars set qualified = true where entry_id = any($1)', [through]);
    if (!race.rehearsal && !race.test) { // the results page is for the real race
      await c.query(
        `insert into entry_rounds (entry_id, round_no, checked_in_at, checked_in_by, result, result_by, result_at)
         select entry_id, 1, now(), 'speedway', case when dq then 'disqualified' when qualified then 'qualified' else 'not_qualified' end, 'speedway', now()
           from speedway_cars where seen_heat = $1
         on conflict (entry_id, round_no) do update set result = excluded.result, result_by = 'speedway', result_at = now(),
           checked_in_at = coalesce(entry_rounds.checked_in_at, excluded.checked_in_at),
           checked_in_by = coalesce(entry_rounds.checked_in_by, excluded.checked_in_by)`, [race.heat]);
    }
    await setRace(c, race, { cut_done: true, shop_open: true });
    await log(c, race, null, 'cut', { count: through.length });
  },
  async shop(c, race, b) {
    if (!race.cut_done || ['running', 'paused'].includes(race.status) || (race.round_no === 2 && race.status === 'finished')) {
      throw new HttpError(409, 'the Pit Shop opens between the two rounds');
    }
    await setRace(c, race, { shop_open: !!b.open });
  },
  // a flash sale now (the next planned one comes forward), or the end of the one that runs
  async sale(c, race, b) {
    if (!isLive(race)) throw new HttpError(409, 'a sale needs a running lap');
    const now = Date.now();
    const on = saleNow(race);
    if (!b.on) {
      if (!on) throw new HttpError(409, 'no sale is running');
      return setRace(c, race, { sales: race.sales.map(x => (x === on ? { ...x, end: now } : x)) });
    }
    if (on) throw new HttpError(409, 'a sale is already running');
    const next = race.sales.find(x => !x.on);
    await setRace(c, race, { sales: [...race.sales.filter(x => x !== next), { at: now, end: now + SALE_MS, on: true }].sort((x, y) => x.at - y.at) });
    await log(c, race, null, 'sale');
  },
  // one car: points or coins, a disputed checkpoint, out of the pit, disqualify
  async car(c, race, b, user) {
    const cars = await allCars(c);
    const car = cars.find(x => x.no === Number(b.no));
    if (!car) throw new HttpError(404, 'car not found');
    if (b.do === 'points') {
      const p = Math.round(Number(b.points));
      if (!p || Math.abs(p) > 100) throw new HttpError(400, 'points: up to 100');
      await setCar(c, car, { score: car.score + p });
      await log(c, race, car.no, 'judge', { points: p });
    } else if (b.do === 'coins') {
      const p = Math.round(Number(b.points));
      if (!p || Math.abs(p) > 100) throw new HttpError(400, 'coins: up to 100');
      await setCar(c, car, { coins: Math.max(0, car.coins + p) });
    } else if (b.do === 'clear') {
      if (!isLive(race) && race.status !== 'paused') throw new HttpError(409, 'no lap is running');
      if (car.cleared >= LAP) throw new HttpError(409, 'this car has finished');
      const q = (await c.query('select level from speedway_questions where round_no = $1 and slot = $2 and not detour', [race.round_no, car.cleared + 1])).rows[0];
      await setCar(c, car, { pit_until: null });
      await rightAnswer(c, race, cars, car, q ? q.level : 1, null);
    } else if (b.do === 'release') {
      await setCar(c, car, { pit_until: null, frozen_until: null, slip_until: null, oil: false, frozen_by: null, oil_by: null });
    } else if (b.do === 'dq') {
      await setCar(c, car, { dq: !car.dq });
      await log(c, race, car.no, car.dq ? 'dq' : 'back');
    } else throw new HttpError(400, 'do: unknown');
    await log(c, race, car.no, 'control', { do: b.do, points: b.points, by: user.email }, false);
  },
  // after a rehearsal: no cars, no scores. Questions stay.
  async reset(c, race, b) {
    if (b.sure !== 'RESET') throw new HttpError(400, 'type RESET to clear the race');
    await clear(c, race);
  },
  // the team test: who may race in it. A team keeps its car as long as its name stays.
  async testers(c, race, b) {
    if (!race.test) throw new HttpError(409, 'the race is open to the registered teams');
    if (['running', 'paused'].includes(race.status)) throw new HttpError(409, 'end the lap first');
    if (!Array.isArray(b.teams) || b.teams.length > 50) throw new HttpError(400, 'teams: up to 50');
    const seen = new Set(), names = new Set();
    let last = Math.max(0, ...race.testers.map(t => Number(t.id.slice(5))));
    const teams = b.teams.map(t => {
      const name = String((t && t.name) || '').trim().slice(0, 40);
      const emails = (Array.isArray(t && t.emails) ? t.emails : []).map(e => String(e).trim().toLowerCase()).filter(Boolean);
      if (!name) throw new HttpError(400, 'every test team needs a name');
      if (names.has(name.toLowerCase())) throw new HttpError(400, `two test teams are called ${name}`);
      names.add(name.toLowerCase());
      if (!emails.length || emails.length > 4) throw new HttpError(400, `${name}: 1 to 4 email addresses`);
      for (const e of emails) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 120) throw new HttpError(400, `${e} is not an email address`);
        if (seen.has(mail(e))) throw new HttpError(400, `${e} is there twice`);
        seen.add(mail(e));
      }
      const old = race.testers.find(x => x.name.toLowerCase() === name.toLowerCase());
      return { id: old ? old.id : 'TEST-' + (++last), name, emails };
    });
    await setRace(c, race, { testers: teams });
    await c.query('delete from speedway_cars where not (entry_id = any($1))', [teams.map(t => t.id)]);
    await fillPits(c, race);
  },
  // the end of the team test (or back to one): the track is cleared either way
  async test(c, race, b) {
    if (['running', 'paused'].includes(race.status)) throw new HttpError(409, 'end the lap first');
    if (b.sure !== (b.on ? 'TEST' : 'OPEN')) throw new HttpError(400, `type ${b.on ? 'TEST' : 'OPEN'} to go on`);
    await clear(c, race);
    await setRace(c, race, { test: !!b.on });
    openAt.at = 0;
  }
};

async function act(req) {
  const user = await requireAdmin(req);
  const b = req.body || {};
  const fn = Object.prototype.hasOwnProperty.call(ACTIONS, b.action) ? ACTIONS[b.action] : null;
  if (!fn) throw new HttpError(400, 'action: unknown');
  await change((c, race) => fn(c, race, b, user));
  await staffSvc.audit(user.email, 'speedway.' + b.action, { round: b.round, minutes: b.minutes, count: b.count, no: b.no, do: b.do, points: b.points });
  return control(req);
}

const slotOf = v => {
  const slot = v ? Number(v) : null;
  if (slot !== null && !(Number.isInteger(slot) && slot >= 1 && slot <= LAP)) throw new HttpError(400, `checkpoint: 1 to ${LAP}, or a spare`);
  return slot;
};

// A question as the organiser wrote it → the values of its row, in the order of COLUMNS
const KINDS = ['output', 'bug', 'logic', 'puzzle', 'numbers', 'picture', 'computer', 'network', 'data', 'ai', 'tech'];
const COLUMNS = ['round_no', 'slot', 'level', 'kind', 'title', 'prompt', 'figure', 'code_c', 'code_py', 'answers', 'exact', 'sample', 'clue', 'wrong', 'detour'];
function questionRow(b) {
  const round = Number(b.round_no), slot = slotOf(b.slot);
  if (![1, 2].includes(round)) throw new HttpError(400, 'round: 1 or 2');
  const detour = !!b.detour;
  const text = (v, max, what) => {
    const s = String(v || '').replace(/\r\n?/g, '\n').replace(/\s+$/, '');
    if (s.length > max) throw new HttpError(400, `${what}: at most ${max} letters`);
    return s;
  };
  const kind = KINDS.includes(b.kind) ? b.kind : 'output';
  const level = b.level === undefined ? 2 : Number(b.level);
  if (!POINTS[level]) throw new HttpError(400, 'level: 1 easy, 2 medium or 3 hard');
  const prompt = text(b.prompt, 600, 'question').trim();
  const answers = (Array.isArray(b.answers) ? b.answers : []).map(a => String(a).trim()).filter(a => plain(a)).slice(0, 12);
  if (!prompt) throw new HttpError(400, 'write the question');
  if (!answers.length || answers.some(a => a.length > 200)) throw new HttpError(400, 'write at least one accepted answer (at most 200 letters)');
  // what the Crossroads needs. A detour question has no Crossroads of its own.
  const wrong = detour ? [] : (Array.isArray(b.wrong) ? b.wrong : []).map(a => String(a).trim()).filter(a => plain(a));
  if (!detour) {
    if (wrong.length !== 3 || new Set(wrong.map(a => plain(a))).size !== 3 || wrong.some(a => a.length > 200)) throw new HttpError(400, 'write three different wrong answers for the Gamble');
    if (wrong.some(w => answers.some(a => same(a, w, false)))) throw new HttpError(400, 'one of the three wrong answers is also an accepted answer');
  }
  return [round, slot, level, kind, text(b.title, 60, 'title').trim(), prompt, text(b.figure, 20000, 'figure'), text(b.code_c, 4000, 'C code'), text(b.code_py, 4000, 'Python code'), answers, !!b.exact, !!b.sample,
    detour ? '' : text(b.clue, 300, 'clue').trim(), wrong, detour];
}
const insertQuestion = (c, row) => c.query(
  `insert into speedway_questions (${COLUMNS.join(', ')}) values (${COLUMNS.map((_, i) => '$' + (i + 1)).join(', ')})`, row);

// A detour question has its own places 1, 2, 3 … in a lap: the order in which teams get them.
// { id?, round_no, slot|null, … } saves · { id, slot } alone moves (the question it replaces becomes a spare) · { id, remove: true } deletes
// { load: [question, …] } puts a whole file in place of the questions of the laps it covers
async function saveQuestion(req) {
  const user = await requireAdmin(req);
  const b = req.body || {};
  if (b.load) return loadQuestions(req, user, b);
  const id = b.id ? Number(b.id) : null;
  if (b.id && !Number.isSafeInteger(id)) throw new HttpError(400, 'id: invalid');
  const slot = slotOf(b.slot);
  await change(async c => {
    const old = id ? (await c.query('select * from speedway_questions where id = $1', [id])).rows[0] : null;
    if (id && !old) throw new HttpError(404, 'question not found');
    if (b.remove) { await c.query('delete from speedway_questions where id = $1', [id]); return; }
    const move = old && b.prompt === undefined;
    const row = move ? null : questionRow(b);
    const round = move ? old.round_no : row[0], detour = move ? old.detour : !!b.detour;
    if (slot) await c.query('update speedway_questions set slot = null where round_no = $1 and slot = $2 and detour = $4 and id is distinct from $3', [round, slot, id, detour]);
    if (move) await c.query('update speedway_questions set slot = $2 where id = $1', [id, slot]);
    else if (old) await c.query(`update speedway_questions set ${COLUMNS.map((k, i) => `${k} = $${i + 1}`).join(', ')}, updated_at = now() where id = $${COLUMNS.length + 1}`, [...row, id]);
    else await insertQuestion(c, row);
  });
  await staffSvc.audit(user.email, 'speedway.question', { id, round: b.round_no, slot, remove: !!b.remove }); // never the answers
  return control(req);
}

async function loadQuestions(req, user, b) {
  if (!Array.isArray(b.load) || !b.load.length || b.load.length > 200) throw new HttpError(400, 'the file must hold 1 to 200 questions');
  const list = b.load.filter(q => !q || Number(q.round_no) !== 0); // older files still hold a practice question
  if (!list.length) throw new HttpError(400, 'the file has no question for a lap');
  const taken = new Set();
  const rows = list.map((q, i) => {
    let row;
    try { row = questionRow(q || {}); } catch (e) { throw new HttpError(400, `question ${i + 1} of the file: ${e.message}`); }
    const place = row[0] + ':' + row[1] + ':' + !!q.detour;
    if (row[1] && taken.has(place)) throw new HttpError(400, `question ${i + 1} of the file: checkpoint ${row[1]} is used twice in the same lap`);
    taken.add(place);
    return row;
  });
  const rounds = [...new Set(rows.map(r => r[0]))];
  await change(async (c, race) => {
    if (race.status === 'running' || race.status === 'paused') throw new HttpError(409, 'load questions between laps, not during one');
    const own = (await c.query('select count(*)::int as n from speedway_questions where round_no = any($1) and not sample', [rounds])).rows[0].n;
    if (own && !b.sure) throw new HttpError(409, `this replaces ${own} question${own === 1 ? '' : 's'} already written here`, { confirm: true });
    await c.query('delete from speedway_questions where round_no = any($1)', [rounds]);
    for (const row of rows) await insertQuestion(c, row);
  });
  await staffSvc.audit(user.email, 'speedway.questions.load', { count: rows.length, rounds });
  return control(req);
}

module.exports = { isOpen, state, stream, answer, road, card, control, act, saveQuestion, changed, plain };
