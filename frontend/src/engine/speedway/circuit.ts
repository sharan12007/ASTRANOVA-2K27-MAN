/**
 * The circuit: one ampersand, closed into a lap. The map, the 3D track and every screen place a car with the same
 * two functions, so a rival that is close on the map is the rival you see in front of you.
 */

/** The ampersand itself, then the road that brings the cars back to the start. Drawn on a 250 x 256 board. */
export const AMP = 'M 214 236 L 88 92 C 58 56 80 16 122 16 C 164 16 184 58 150 90 C 116 120 44 132 38 184 C 33 226 74 246 112 238 C 160 228 196 186 208 134';
export const BACK = 'M 208 134 C 215 104 247 104 248 140 L 250 226 C 251 262 232 256.6 214 236';
const SCALE = 2.6; // 3D units for one unit of the board
const BRIDGE = 9;
/** Where the start line is, in 3D units from the first point of the path. */
export const START = 372; // the grid behind it is straight for 26 rows
export const ROAD = 7.3; // half the width, kerbs included

export interface Spot { x: number; z: number; y: number; /** heading: 0 looks along −z, more turns left */ a: number; /** bend: + turns left */ k: number }

const pts = (() => {
  const out: [number, number][] = [];
  let p: [number, number] = [0, 0];
  for (const m of (AMP + BACK.replace(/^M \S+ \S+/, '')).matchAll(/([MLC])([^MLC]*)/g)) {
    const n = m[2].trim().split(/\s+/).map(Number);
    if (m[1] === 'M') out.push([n[0], n[1]]);
    else {
      const [a, b, c, d, e, f] = m[1] === 'L' ? [p[0] + (n[0] - p[0]) / 3, p[1] + (n[1] - p[1]) / 3, p[0] + ((n[0] - p[0]) * 2) / 3, p[1] + ((n[1] - p[1]) * 2) / 3, n[0], n[1]] : n;
      for (let i = 1; i <= 200; i++) {
        const t = i / 200, u = 1 - t;
        out.push([u * u * u * p[0] + 3 * u * u * t * a + 3 * u * t * t * c + t * t * t * e, u * u * u * p[1] + 3 * u * u * t * b + 3 * u * t * t * d + t * t * t * f]);
      }
    }
    p = [n[n.length - 2], n[n.length - 1]];
  }
  return out;
})();
const along = [0];
for (let i = 1; i < pts.length; i++) along.push(along[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));

/** Length of one lap in 3D units, and the number of even steps it is cut into. */
export const LAP = along[along.length - 1] * SCALE;
export const N = 900;
export const STEP = LAP / N;
const wrap = (i: number) => ((i % N) + N) % N;
export const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

const X = new Float64Array(N), Z = new Float64Array(N), Y = new Float64Array(N), A = new Float64Array(N), K = new Float64Array(N);
for (let i = 0, j = 0; i < N; i++) {
  const d = (i / N) * along[along.length - 1];
  while (along[j + 1] < d) j++;
  const t = (d - along[j]) / (along[j + 1] - along[j]);
  X[i] = (pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t - 125) * SCALE;
  Z[i] = (pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t - 128) * SCALE;
}
for (let i = 0; i < N; i++) A[i] = Math.atan2(X[wrap(i - 1)] - X[wrap(i + 1)], Z[wrap(i - 1)] - Z[wrap(i + 1)]);
for (let i = 0; i < N; i++) for (let j = -3; j <= 3; j++) K[i] += turn(A[wrap(i + j + 1)] - A[wrap(i + j)]) / STEP / 7;

/** Where the road crosses itself: the later pass goes over. */
export const crossings: number[] = [];
for (let i = 0; i < N; i++) for (let j = i + 20; j < N - 20; j++) {
  if (Math.hypot(X[i] - X[j], Z[i] - Z[j]) < STEP * 0.75 && !crossings.some((c) => Math.abs(c - j) < 12)) crossings.push(j);
}
for (const c of crossings) for (let i = 0; i < N; i++) {
  const d = Math.abs(i - c) * STEP;
  if (d < 105) Y[i] = Math.max(Y[i], BRIDGE * (d < 13 ? 1 : (1 + Math.cos(((d - 13) / 92) * Math.PI)) / 2));
}

/** The road at a distance from the first point of the path. */
export function spot(s: number, out: Spot = { x: 0, z: 0, y: 0, a: 0, k: 0 }): Spot {
  const f = wrap(s / STEP), i = Math.floor(f) % N, j = (i + 1) % N, t = f - Math.floor(f);
  out.x = X[i] + (X[j] - X[i]) * t;
  out.z = Z[i] + (Z[j] - Z[i]) * t;
  out.y = Y[i] + (Y[j] - Y[i]) * t;
  out.a = A[i] + turn(A[j] - A[i]) * t;
  out.k = K[i] + (K[j] - K[i]) * t;
  return out;
}
/** How far a point is from the nearest piece of road. */
export function offRoad(x: number, z: number) {
  let m = Infinity;
  for (let i = 0; i < N; i++) m = Math.min(m, (X[i] - x) ** 2 + (Z[i] - z) ** 2);
  return Math.sqrt(m);
}
export const onMap = (s: number) => { const p = spot(s); return { x: p.x / SCALE + 125, y: p.z / SCALE + 128 }; };
/** Checkpoint i of n (from 1) stands on the ampersand, the last one at its tip. */
export const gateAt = (i: number, n: number) => (i / n) * 816.2 * SCALE;

/* ---------- where a car is ---------- */

export interface RoadCar {
  no: number; /** its pit box, from 1 */ box: number; /** its team has come */ here: boolean; cleared: number; fin: number; pit: number; frozen: number;
  /** the last time its driving changed: distance then, server time, 1 = left with nitro */
  run?: [d: number, at: number, nitro: number, /** a finished car stops here */ end?: number];
  /** it slides on oil until then */ slip?: number;
}
export interface RoadRace { status: string; starts: number; paused: number }

/**
 * Distance driven since the start line. Every cleared checkpoint makes a car faster, a pit stop or a freeze
 * stops it. backend/src/services/speedway.road.js has the same sums: change both.
 */
export function driven(c: RoadCar, race: RoadRace, now: number): number {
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
/** Behind the finish line the cars stop on both sides of the road, the first one nearest to the line. */
export const homeSide = (fin: number) => (fin % 2 ? 6 : -6);
/** Is this car home, or on its last metres? */
export const isHome = (c: RoadCar, race: RoadRace, now: number) => !!c.fin && c.run?.[3] !== undefined && c.run[3] - driven(c, race, now) < 45;
/** The pit boxes stand behind the start line in two rows: odd numbers on the left, even ones on the right. */
export const BOX = 8;
export const boxPos = (box: number) => START - 7 - Math.floor((box - 1) / 2) * BOX;
export const boxSide = (box: number) => (box % 2 ? -1 : 1);
/** The same, as a place on the road: from its box over the line. */
export const roadPos = (c: RoadCar, race: RoadRace, now: number) => boxPos(c.box) + driven(c, race, now);
