// Where every car is on the circuit, so that all screens show the same race on the road.
// The picture only: points and places never depend on it, and it is kept in memory. After a restart the cars
// simply drive on from the start line.
// frontend/src/engine/speedway/circuit.ts has the same sums: change both.

function driven(c, race, now) {
  const [d, at, nitro, end] = c.run || [0, 0, 0];
  if (!c.here || race.status === 'closed' || race.status === 'lobby' || !race.starts) return 0;
  const t = race.status === 'paused' ? race.paused : now;
  const from = Math.max(at, c.pit, c.frozen, c.slip || 0, race.starts);
  const x = Math.max(0, t - from) / 1000;
  if (end !== undefined) { // home: a last dash to its place behind the finish line, braking all the way
    const k = Math.min(1, x / Math.max(3.5, Math.min(13, (end - d) / 60)));
    return d + (end - d) * (1 - (1 - k) * (1 - k));
  }
  const v = 33 + c.cleared * 0.43 + ((c.no * 7) % 11) * 0.3;
  return d + v * x
    + 9 * (Math.sin(x * 0.21 + c.no) - Math.sin(c.no))
    - (from > at ? v * 1.4 * (1 - Math.exp(-x / 1.4)) : 0)
    + (nitro && from === at ? 130 * (1 - Math.exp(-x / 1.1)) : 0);
}

// The finish: across the line, then one behind the other on both sides of the road. The same sums as homeAt there.
const LAP = 2688.38, START = 372;
const boxPos = box => START - 7 - Math.floor((box - 1) / 2) * 8;
const homeAt = fin => START + 18 + Math.floor((fin - 1) / 2) * 13;
// Where a car that has driven d stops: at the next pass of the line that leaves room to brake
function home(c, d) {
  let to = homeAt(c.fin) - boxPos(c.box);
  while (to < d + 160) to += LAP;
  return Math.round(to * 10) / 10;
}

const last = new Map(); // car number -> the car as it was last seen, with its run
let lastRace = null;

// Gives every car (as the pages see it) its run: a new one whenever its driving changed.
function follow(race, cars, now = Date.now()) {
  const fresh = !lastRace || lastRace.heat !== race.heat;
  const resumed = !fresh && lastRace.status === 'paused' && race.status === 'running';
  const over = race.status === 'finished' && (fresh || lastRace.status !== 'finished');
  for (const c of cars) {
    const o = fresh ? null : last.get(c.no);
    if (!o) c.run = c.fin ? [home(c, 0), 0, 0, home(c, 0)] : [0, 0, 0];
    else if (c.fin && (!o.fin || !o.run || o.run[3] === undefined)) { const d = Math.round(driven(o, lastRace, now) * 10) / 10; c.run = [d, now, 0, home(c, d)]; }
    else if (over && !c.fin && c.here) { const d = Math.round(driven(o, lastRace, now) * 10) / 10; c.run = [d, now, 0, d + 120]; } // the flag: everybody rolls out
    else if (o.run && o.run[3] !== undefined) c.run = resumed ? [Math.round(driven(o, lastRace, now) * 10) / 10, now, 0, o.run[3]] : o.run;
    else if (!o.here && c.here) c.run = [0, now, 0]; // a late car leaves its box now
    else if (resumed || o.cleared !== c.cleared || o.pit !== c.pit || o.frozen !== c.frozen || o.slip !== c.slip || o.fin !== c.fin) {
      c.run = [Math.round(driven(o, lastRace, now) * 10) / 10, now, c.cleared > o.cleared && c.lost === o.lost ? 1 : 0];
    } else c.run = o.run;
  }
  last.clear();
  cars.forEach(c => last.set(c.no, c));
  lastRace = race;
  return cars;
}

module.exports = { driven, follow };
