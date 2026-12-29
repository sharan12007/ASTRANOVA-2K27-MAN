/**
 * Oil Slick: a barrel bounces onto the road and bursts, the car runs into the spill, spins round twice and slides
 * to the edge, and drives on when its slide is over. Like the patrol (patrol.ts) it is worked out from the time
 * since it began, so every screen shows the same moment.
 */
import * as THREE from 'three';
import { spot, type Spot } from './circuit';
import type { Pose } from './patrol';

const HIT = 1; // seconds until the wheels reach the spill
const STOP = 4.2; // … until the car stands
const LEAVE = 5; // seconds until it is back in its place on the road
const AT = 17; // the spill is this far ahead of where the car was
const SLID = 44; // and the car comes to rest here
const ease = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;
const out = (k: number) => 1 - (1 - k) * (1 - k);

/** A puddle: a wobbly disc, wider along the road. */
function blob(seed: number, r: number, long: number) {
  const n = 40, pos = [0, 0, 0], uv = [0, 0], idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = r * (0.8 + 0.13 * Math.sin(a * 3 + seed) + 0.09 * Math.sin(a * 5 + seed * 2.3) + 0.06 * Math.sin(a * 8 + seed * 4));
    pos.push(Math.cos(a) * k, 0, Math.sin(a) * k * long);
    uv.push(Math.cos(a), Math.sin(a));
    idx.push(0, 1 + ((i + 1) % n), 1 + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export function createSpill(bent: <M extends THREE.Material>(m: M) => M, fall: number) {
  const g = new THREE.Group();
  const trash: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T): T => (trash.push(x), x);

  const u = { t: { value: 0 } };
  // black oil with a thin rainbow that crawls over it, and a shine at the edge
  const oilM = keep(new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: `varying vec2 v; varying vec3 w; void main(){ v = uv; vec4 g = modelMatrix * vec4(position, 1.); w = g.xyz; vec4 m = viewMatrix * g; m.y -= dot(m.xz, m.xz) * ${fall}; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `varying vec2 v; varying vec3 w; uniform float t;
      void main(){
        float r = length(v), f = sin(w.x * .9 + sin(w.z * .7 + t * .8) * 1.3) + cos(w.z * .8 - t * .5);
        vec3 film = .5 + .5 * cos(6.2832 * (vec3(0., .33, .67) + f * .22 + r * .7));
        vec3 col = mix(vec3(.018, .012, .03), film * .6, .05 + .45 * smoothstep(.62, .9, r) * smoothstep(1., .92, r) + .1 * smoothstep(.6, 1., sin(f * 2.)));
        col += vec3(.9) * smoothstep(.9, .96, r) * smoothstep(1., .97, r) * .5;
        gl_FragColor = vec4(col, .96);
        #include <colorspace_fragment>
      }`,
  }));
  const pool = new THREE.Mesh(keep(blob(1, 6, 1.5)), oilM);
  const dropG = keep(blob(4, 1.5, 1.6));
  const drops = Array.from({ length: 9 }, () => new THREE.Mesh(dropG, oilM));
  for (const m of [pool, ...drops]) { m.frustumCulled = false; m.renderOrder = 1; g.add(m); }

  const barrel = new THREE.Group();
  const red = keep(bent(new THREE.MeshLambertMaterial({ color: '#ff5a1f' }))), dark = keep(bent(new THREE.MeshLambertMaterial({ color: '#241033' }))), band = keep(bent(new THREE.MeshLambertMaterial({ color: '#ffd000' })));
  const can = (m: THREE.Material, r: number, h: number, y: number) => { const c = new THREE.Mesh(keep(new THREE.CylinderGeometry(r, r, h, 18)), m); c.position.y = y; c.frustumCulled = false; barrel.add(c); };
  can(red, 0.95, 2.4, 0);
  can(band, 0.98, 0.55, 0);
  can(dark, 1, 0.14, 1.15);
  can(dark, 1, 0.14, -1.15);
  g.add(barrel);
  g.visible = false;

  const p: Spot = { x: 0, z: 0, y: 0, a: 0, k: 0 };
  let from = 0, x0 = 0, side = 1;
  const lay = (o: THREE.Object3D, s: number, x: number, y: number) => { spot(s, p); o.position.set(p.x + Math.cos(p.a) * x, p.y + y, p.z - Math.sin(p.a) * x); o.rotation.y = p.a; };
  const ahead = (t: number, gone: number) => (t < HIT ? (AT / HIT) * t : mix(AT, SLID, out(Math.min(1, (t - HIT) / (STOP - HIT))))) * (gone > 0 ? 1 - ease(gone, 0, LEAVE) : 1);

  return {
    g, no: 0, until: 0, start: 0,
    open(s: number, x: number) {
      from = s;
      x0 = x;
      side = x > 0 ? 1 : -1;
      lay(pool, s + AT + 3, x0, 0.05);
      drops.forEach((d, i) => { const k = (i + 1) / drops.length; lay(d, s + AT + 5 + k * 24, x0 + Math.sin(k * 9) * 2.4 * (1 - k * 0.4) + side * k * 1.5, 0.04); });
      g.visible = true;
    },
    pose(t: number, gone: number, lane: number): Pose {
      const k = out(Math.max(0, Math.min(1, (t - HIT) / (STOP - HIT))));
      const x = mix(mix(x0, side * 5.2, k) + Math.sin(k * 8) * 1.6 * (1 - k), lane, gone > 0 ? ease(gone, 0.3, 3) : 0);
      // twice round and it stands askew
      return { parked: 0, ds: ahead(t, gone), x, yaw: gone > 0 ? side * 0.75 * (1 - ease(gone, 0, 1.6)) : side * k * (Math.PI * 4 + 0.75) };
    },
    /** true while it slides: smoke and splashes */
    sliding: (t: number) => t > HIT && t < STOP,
    /** true in the moment the wheels go in */
    splash: (t: number, dt: number) => t >= HIT && t - dt < HIT,
    step(t: number, gone: number, time: number) {
      u.t.value = time;
      const grow = t < 0.5 ? 0.001 : Math.min(1.12, 0.25 + 2.6 * (t - 0.5)) - 0.12 * ease(t, 0.8, 1.1);
      const dry = gone > 0 ? 1 - ease(gone, 1, 6) : 1;
      pool.scale.setScalar(Math.max(0.001, grow * dry));
      drops.forEach((d, i) => d.scale.setScalar(Math.max(0.001, (0.35 + ((i * 37) % 10) * 0.07) * ease(t, HIT + i * 0.2, HIT + 0.3 + i * 0.2) * dry)));
      // the barrel: falls, bursts, and tumbles off the road
      barrel.visible = t < 2.6 && gone < 0;
      if (!barrel.visible) return;
      const f = Math.min(1, t / 0.55), after = Math.max(0, t - 0.55);
      lay(barrel, from + AT + 3 + (1 - f) * 14 + after * 16, x0 - side * after * 5.5, 1 + (1 - f * f) * 8 + Math.abs(Math.sin(after * 5)) * 2.2 * Math.exp(-after));
      barrel.rotation.set(f * 2.6 + after * 9, p.a, 0.9);
    },
    close() { this.no = 0; g.visible = false; },
    dispose() { trash.forEach((x) => x.dispose()); },
  };
}
export type Spill = ReturnType<typeof createSpill>;
