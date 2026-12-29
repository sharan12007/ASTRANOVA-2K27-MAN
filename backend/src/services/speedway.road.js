// Where every car is on the circuit, so that all screens show the same race on the road.
// The picture only: points and places never depend on it, and it is kept in memory. After a restart the cars
// simply drive on from the start line.
// frontend/src/engine/speedway/circuit.ts has the same sums: change both.

function driven(c, race, now) {
  const [d, at, nitro] = c.run || [0, 0, 0];
  if (!c.here || race.status === 'closed' || race.status === 'lobby' || !race.starts) return 0;
  const t = race.status === 'paused' ? race.paused : now;
  const from = Math.max(at, c.pit, c.frozen, race.starts);
  const x = Math.max(0, t - from) / 1000;
  const v = c.fin ? 26 : 33 + c.cleared * 0.43 + ((c.no * 7) % 11) * 0.3;
  return d + v * x
    + 9 * (Math.sin(x * 0.21 + c.no) - Math.sin(c.no))
    - (from > at ? v * 1.4 * (1 - Math.exp(-x / 1.4)) : 0)
    + (nitro && from === at ? 130 * (1 - Math.exp(-x / 1.1)) : 0);
}

const last = new Map(); // car number -> the car as it was last seen, with its run
let lastRace = null;

// Gives every car (as the pages see it) its run: a new one whenever its driving changed.
function follow(race, cars, now = Date.now()) {
  const fresh = !lastRace || lastRace.heat !== race.heat;
  const resumed = !fresh && lastRace.status === 'paused' && race.status === 'running';
  for (const c of cars) {
    const o = fresh ? null : last.get(c.no);
    if (!o) c.run = [0, 0, 0];
    else if (!o.here && c.here) c.run = [0, now, 0]; // a late car leaves its box now
    else if (resumed || o.cleared !== c.cleared || o.pit !== c.pit || o.frozen !== c.frozen || o.fin !== c.fin) {
      c.run = [Math.round(driven(o, lastRace, now) * 10) / 10, now, c.cleared > o.cleared && c.lost === o.lost ? 1 : 0];
    } else c.run = o.run;
  }
  last.clear();
  cars.forEach(c => last.set(c.no, c));
  lastRace = race;
  return cars;
}

module.exports = { driven, follow };
