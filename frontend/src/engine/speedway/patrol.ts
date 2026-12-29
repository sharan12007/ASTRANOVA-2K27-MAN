/**
 * A wrong answer: the patrol car comes up from behind with its lights on, leads the car off the road into the
 * pit shop beside it, and drives away. The car stands there until its time is over and then joins the road again.
 *
 * Everything is worked out from the time since the stop began, so every screen, and a page opened in the middle,
 * shows the same moment. On the server the car simply stands still: it gets `lead` ahead here, and gives that back
 * while it speeds up again.
 */
import * as THREE from 'three';
import type { CarBody } from './car';
import { offRoad, spot, type Spot } from './circuit';

const BAY = 13; // from the middle of the road to the middle of the shop
export const ARRIVED = 9; // seconds until it stands in the shop
const LEAVE = 5; // seconds until it is back in its place on the road
const ease = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;

export interface Pose { /** 0 on the road, 1 in the shop */ parked: number; /** ahead of the place on the road */ ds: number; x: number; yaw: number }

export function createStop(patrol: CarBody, bent: <M extends THREE.Material>(m: M) => M) {
  const g = new THREE.Group();
  const trash: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T): T => (trash.push(x), x);

  /* ---- the shop: a roof on posts, a back wall with tools of the trade, and a sign that counts down ---- */
  const shop = new THREE.Group();
  const mat = (color: string) => keep(bent(new THREE.MeshLambertMaterial({ color })));
  const wall = mat('#f3ecff'), dark = mat('#1d0630'), red = mat('#e8202e'), yellow = mat('#ffd000'), floor = mat('#7d7590');
  const block = (m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const b = new THREE.Mesh(keep(new THREE.BoxGeometry(w, h, d)), m);
    b.position.set(x, y, z);
    b.frustumCulled = false;
    shop.add(b);
  };
  // x: + away from the road (turned round for the left side) · z: along the road
  block(floor, 9.4, 12, 15, 0.6, -5.93, 0);
  block(wall, 0.4, 5.2, 12, 4.4, 2.6, 0);
  block(red, 9, 0.5, 12.6, 0.2, 5.3, 0);
  block(yellow, 9.06, 0.18, 12.66, 0.2, 5, 0);
  for (const z of [-5.8, 5.8]) block(dark, 0.4, 5.2, 0.4, -3.9, 2.6, z);
  for (let i = 0; i < 4; i++) { // spare tyres
    const t = new THREE.Mesh(keep(new THREE.TorusGeometry(0.5, 0.22, 8, 18)), dark);
    t.position.set(3.4, 0.3 + (i % 2) * 0.46, i < 2 ? -4.4 : 4.4);
    t.rotation.x = Math.PI / 2;
    t.frustumCulled = false;
    shop.add(t);
  }
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 224;
  const pen = c.getContext('2d')!;
  const tex = keep(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  const signM = keep(bent(new THREE.MeshBasicMaterial({ map: tex, fog: false })));
  const signG = keep(new THREE.PlaneGeometry(6.6, 1.45));
  for (const back of [0, 1]) {
    const m = new THREE.Mesh(signG, signM);
    m.position.set(0.2, 6.3, back ? -6.1 : 6.1);
    m.rotation.y = back ? Math.PI : 0;
    m.frustumCulled = false;
    shop.add(m);
  }
  let shown = -1;
  const sign = (left: number) => {
    const n = Math.max(0, Math.ceil(left));
    if (n === shown) return;
    shown = n;
    pen.fillStyle = '#1d0630';
    pen.fillRect(0, 0, 1024, 224);
    pen.textBaseline = 'middle';
    pen.font = '110px Bungee, "Arial Black", sans-serif';
    pen.textAlign = 'left';
    pen.fillStyle = '#ffd000';
    pen.fillText('PIT SHOP', 44, 122);
    pen.textAlign = 'right';
    pen.fillStyle = n ? '#ffffff' : '#5dff8f';
    pen.fillText(n ? String(n) : 'GO', 984, 122);
    tex.needsUpdate = true;
  };

  /* ---- the patrol car: its lights throw red and blue on the road ---- */
  patrol.patrol();
  const bar = new THREE.Group();
  const lampG = keep(new THREE.BoxGeometry(0.62, 0.2, 0.34));
  const glowG = keep(new THREE.PlaneGeometry(9, 9));
  glowG.rotateX(-Math.PI / 2);
  const gc = document.createElement('canvas');
  gc.width = gc.height = 64;
  const gp = gc.getContext('2d')!;
  const fade = gp.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, '#fff');
  fade.addColorStop(1, '#000');
  gp.fillStyle = fade;
  gp.fillRect(0, 0, 64, 64);
  const glowT = keep(new THREE.CanvasTexture(gc));
  const lamps = [['#ff1430', -0.4], ['#1450ff', 0.4]].map(([color, x]) => {
    const m = keep(bent(new THREE.MeshBasicMaterial({ color, fog: false })));
    const lamp = new THREE.Mesh(lampG, m);
    lamp.position.set(x as number, 1.68, 0.1);
    lamp.frustumCulled = false;
    const gm = keep(bent(new THREE.MeshBasicMaterial({ color, map: glowT, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })));
    const glow = new THREE.Mesh(glowG, gm);
    glow.position.set((x as number) * 5, 0.12, 0);
    glow.frustumCulled = false;
    bar.add(lamp, glow);
    return { m, glow, color: new THREE.Color(color as string) };
  });
  patrol.g.add(bar);
  patrol.g.rotation.order = 'YXZ';
  g.add(shop, patrol.g);
  g.visible = false;

  const p: Spot = { x: 0, z: 0, y: 0, a: 0, k: 0 }, n: Spot = { ...p };
  let side = 1, lead = 24, from = 0, x0 = 0, last = 0, lastT = 0;
  const free = (s: number, sd: number) => { spot(s, p); return p.y < 0.4 && offRoad(p.x + Math.cos(p.a) * sd * 19, p.z - Math.sin(p.a) * sd * 19) > 17; };
  const road = (t: number, gone: number) => mix(0, lead, ease(t, 3, ARRIVED)) * (gone > 0 ? 1 - ease(gone, 0, LEAVE) : 1);

  return {
    g,
    /** the car that is taken care of, 0 = none */
    no: 0, until: 0, start: 0,
    x: 0, z: 0, s: 0,
    /** where the shop stands: the first free piece of land a little ahead */
    open(s: number, x: number) {
      from = s;
      x0 = x;
      [lead, side] = [[24, 1], [24, -1], [36, 1], [36, -1], [50, 1], [50, -1], [66, 1], [66, -1]].find(([l, sd]) => free(s + l, sd)) || [24, 1];
      this.s = s + lead;
      spot(this.s, p);
      this.x = p.x + Math.cos(p.a) * side * BAY;
      this.z = p.z - Math.sin(p.a) * side * BAY;
      shop.position.set(this.x, p.y, this.z);
      shop.rotation.y = p.a + (side < 0 ? Math.PI : 0);
      shown = -1;
      last = 0;
      g.visible = true;
    },
    /** `t` seconds since it began, `gone` seconds since it was over (< 0 = still held), `lane` where it drives on */
    pose(t: number, gone: number, lane: number): Pose {
      const xAt = (q: number, o: number) => (o > 0 ? mix(side * BAY, lane, ease(o, 0.4, 3)) : mix(x0, side * BAY, ease(q, 4.4, ARRIVED - 0.3)));
      const dx = xAt(t + 0.05, gone + 0.05) - xAt(t - 0.05, gone - 0.05);
      const ds = gone > 0 ? Math.max(1, gone * 2) : Math.max(0.35, (road(t + 0.05, gone) - road(t - 0.05, gone)));
      return { parked: ease(t, 5, ARRIVED) * (gone > 0 ? 1 - ease(gone, 0.3, 3) : 1), ds: road(t, gone), x: xAt(t, gone), yaw: -Math.atan2(dx, ds) * (gone > 0 ? 0.35 : 0.8) };
    },
    step(t: number, gone: number, time: number) {
      sign(-gone);
      // it overtakes, leads the way in, waits a moment and drives off
      const q = t + 0.7, off = Math.max(0, t - ARRIVED - 1.6);
      const seen = off < 3.4 && gone < 0;
      patrol.g.visible = seen;
      if (!seen) return;
      const at = (u: number, o: number) => {
        const near = ease(u, 0, 3.2);
        return {
          s: from + mix(-46, 9.6, near) + mix(0, lead, ease(u, 3.2, ARRIVED)) + 9 * o * o,
          x: mix(x0 + (x0 > 0 ? -3.6 : 3.6) * Math.sin(near * Math.PI), side * BAY, ease(u, 4.2, ARRIVED - 0.4)) - (side * BAY - side * 2.4) * ease(o, 0.2, 2),
        };
      };
      const a = at(q, off), b = at(q + 0.05, off ? off + 0.05 : 0);
      spot(a.s, p);
      spot(a.s + 3, n);
      patrol.g.position.set(p.x + Math.cos(p.a) * a.x, p.y, p.z - Math.sin(p.a) * a.x);
      patrol.g.rotation.set(Math.atan2(n.y - p.y, 3), p.a - Math.atan2(b.x - a.x, Math.max(0.35, b.s - a.s)) * 0.8, 0);
      patrol.roll(last ? Math.max(0, Math.min(3, a.s - last)) : 0, Math.min(0.1, Math.max(0, time - lastT)));
      lastT = time;
      patrol.brake(t > ARRIVED - 1.5 && !off);
      last = a.s;
      lamps.forEach((l, i) => {
        const on = Math.floor(time * 7) % 2 === i && Math.floor(time * 21) % 3 < 2;
        l.m.color.copy(l.color).multiplyScalar(on ? 3 : 0.35);
        l.glow.visible = on;
      });
    },
    close() { this.no = 0; g.visible = false; },
    dispose() { trash.forEach((x) => x.dispose()); patrol.dispose(); },
  };
}
export type Stop = ReturnType<typeof createStop>;
