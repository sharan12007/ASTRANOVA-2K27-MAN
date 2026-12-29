/**
 * The pit lane behind the start line: one numbered box for every team of the round, with a garage door in the
 * team's paint and a board with its name. A box whose team has not come yet is grey and says so.
 */
import * as THREE from 'three';
import { boxPos, boxSide, spot, type Spot } from './circuit';
import { livery } from './worlds';

export interface PitBox { box: number; no: number; name: string; here: boolean }

const COLS = 4, ROWS = 16, CW = 512, CH = 128; // the boards share one picture: room for 64
const WALL = 12.6;

export function createPits(bent: <M extends THREE.Material>(m: M) => M, small: boolean) {
  const g = new THREE.Group();
  const k = small ? 0.5 : 1;
  const canvas = document.createElement('canvas');
  canvas.width = COLS * CW * k;
  canvas.height = ROWS * CH * k;
  const pen = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const boardM = bent(new THREE.MeshBasicMaterial({ map: tex, fog: false }));
  const wallM = bent(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  const paintM = bent(new THREE.MeshBasicMaterial({ color: '#ffffff', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const boards = new THREE.Mesh(new THREE.BufferGeometry(), boardM);
  const walls = new THREE.Mesh(new THREE.BufferGeometry(), wallM);
  const marks = new THREE.Mesh(new THREE.BufferGeometry(), paintM);
  for (const m of [boards, walls, marks]) { m.frustumCulled = false; g.add(m); }
  g.visible = false;

  const p: Spot = { x: 0, z: 0, y: 0, a: 0, k: 0 };
  /** a point of the pit lane: sideways, up, and along the road from the middle of a box */
  const at = (box: number, x: number, y: number, along: number) => {
    spot(boxPos(box) + along, p);
    return [p.x + Math.cos(p.a) * x, p.y + y, p.z - Math.sin(p.a) * x];
  };
  let was = '';
  const drawn = new Map<number, string>();

  function board(b: PitBox, mine: boolean) {
    const i = b.box - 1;
    pen.setTransform(k, 0, 0, k, (i % COLS) * CW * k, Math.floor(i / COLS) * CH * k);
    pen.fillStyle = b.here ? '#ffffff' : '#3b3348';
    pen.fillRect(0, 0, CW, CH);
    const l = livery(b.no);
    pen.fillStyle = b.here ? l.a : '#5a5069';
    pen.fillRect(0, 0, 118, CH);
    pen.fillStyle = b.here ? l.b : '#5a5069';
    pen.fillRect(118, 0, 14, CH);
    pen.textBaseline = 'middle';
    pen.textAlign = 'center';
    pen.lineJoin = 'round';
    pen.font = `${b.no > 99 ? 46 : 66}px Bungee, "Arial Black", sans-serif`;
    pen.lineWidth = 14;
    pen.strokeStyle = '#14041d';
    if (b.here) pen.strokeText(String(b.no), 59, 68);
    pen.fillStyle = b.here ? '#ffffff' : '#c9bfd6';
    pen.fillText(String(b.no), 59, 68);
    pen.textAlign = 'left';
    pen.fillStyle = b.here ? '#1d0630' : '#ffffff';
    const line = (t: string, size: number, y: number) => {
      pen.font = `600 ${size}px Lexend, system-ui, sans-serif`;
      while (t.length > 3 && pen.measureText(t).width > 356) t = t.slice(0, -2).trimEnd() + '…';
      pen.fillText(t, 148, y);
    };
    if (b.here && !mine) line(b.name, 50, 67);
    else { line(b.name, 46, 45); pen.fillStyle = b.here ? '#b3123a' : '#ffd43b'; line(mine ? 'Your box' : 'Not here yet', 34, 95); }
  }

  return {
    g,
    /** `mine`: the car number of this team */
    set(boxes: PitBox[], mine: number) {
      const key = JSON.stringify([boxes, mine]);
      if (key === was) return;
      was = key;
      const list = boxes.filter((b) => b.box <= COLS * ROWS);
      for (const b of list) {
        const t = JSON.stringify([b, b.no === mine]);
        if (drawn.get(b.box) !== t) { drawn.set(b.box, t); board(b, b.no === mine); }
      }
      tex.needsUpdate = true;

      const bp: number[] = [], uv: number[] = [], wp: number[] = [], wn: number[] = [], wc: number[] = [], mp: number[] = [];
      const c = new THREE.Color();
      const quad = (to: number[], a: number[], b: number[], d: number[], e: number[]) => to.push(...a, ...b, ...d, ...b, ...e, ...d);
      const wall = (color: string, box: number, side: number, x: number, y0: number, y1: number, s0: number, s1: number) => {
        quad(wp, at(box, x, y0, s0), at(box, x, y0, s1), at(box, x, y1, s0), at(box, x, y1, s1));
        spot(boxPos(box), p);
        c.set(color);
        for (let i = 0; i < 6; i++) { wn.push(-side * Math.cos(p.a), 0.35, side * Math.sin(p.a)); wc.push(c.r, c.g, c.b); }
      };
      for (const b of list) {
        const side = boxSide(b.box), l = livery(b.no), i = b.box - 1;
        // the board, readable from both ends of the lane
        const x0 = side > 0 ? 7.3 : -12.5, x1 = x0 + 5.2, y0 = 3, y1 = 4.3, s = 2.6;
        const u0 = (i % COLS) / COLS, u1 = u0 + 1 / COLS, v1 = 1 - Math.floor(i / COLS) / ROWS, v0 = v1 - 1 / ROWS;
        quad(bp, at(b.box, x0, y0, s), at(b.box, x1, y0, s), at(b.box, x0, y1, s), at(b.box, x1, y1, s));
        uv.push(u0, v0, u1, v0, u0, v1, u1, v0, u1, v1, u0, v1);
        quad(bp, at(b.box, x1, y0, s + 0.06), at(b.box, x0, y0, s + 0.06), at(b.box, x1, y1, s + 0.06), at(b.box, x0, y1, s + 0.06));
        uv.push(u0, v0, u1, v0, u0, v1, u1, v0, u1, v1, u0, v1);
        // the garage: a wall with a door in the paint of the team
        const w = side * WALL;
        wall('#f3ecff', b.box, side, w, 0, 5.4, -4, 4);
        wall(b.here ? l.a : '#6d6480', b.box, side, w - side * 0.05, 0, 3.6, -3.2, 3.2);
        wall(b.here ? l.b : '#837a96', b.box, side, w - side * 0.08, 1.4, 2.2, -3.2, 3.2);
        wall('#1d0630', b.box, side, w - side * 0.05, 5, 5.5, -4, 4);
        // the painted box: a bracket at the nose and lines on both sides
        const a = side * 2.3, z = side * 8.3, t = 0.16, y = 0.07;
        const strip = (xa: number, xb: number, sa: number, sb: number) => quad(mp, at(b.box, Math.min(xa, xb), y, sa), at(b.box, Math.max(xa, xb), y, sa), at(b.box, Math.min(xa, xb), y, sb), at(b.box, Math.max(xa, xb), y, sb));
        strip(a, z, 3.75, 3.75 + t * 1.6);
        strip(a, a + side * t * 1.4, -1.5, 3.75);
        strip(z, z - side * t * 1.4, -3.4, 3.75);
      }
      const fill = (m: THREE.Mesh, o: Record<string, [number[], number]>) => {
        m.geometry.dispose();
        m.geometry = new THREE.BufferGeometry();
        for (const n in o) m.geometry.setAttribute(n, new THREE.Float32BufferAttribute(o[n][0], o[n][1]));
      };
      fill(boards, { position: [bp, 3], uv: [uv, 2] });
      fill(walls, { position: [wp, 3], normal: [wn, 3], color: [wc, 3] });
      fill(marks, { position: [mp, 3] });
    },
    /** the fonts have come: write the boards again */
    redraw() { was = ''; drawn.clear(); },
    dispose() { [boards, walls, marks].forEach((m) => m.geometry.dispose()); tex.dispose(); boardM.dispose(); wallM.dispose(); paintM.dispose(); },
  };
}
