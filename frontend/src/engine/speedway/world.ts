/**
 * The 3D race behind Syntax Speedway: a chase camera on the real circuit (circuit.ts), through five worlds
 * built of code signs. Every car is where the server's race puts it, so rivals come up and pass by themselves.
 *
 * Only what is near is drawn. A sign takes the look of the current world while it is out of sight, so a cleared
 * checkpoint turns the whole place over in one rush of speed. The ground falls away in the vertex shaders.
 *
 * It must never get in the way of answering: the picture lowers its own resolution when frames are slow,
 * stops while the tab is hidden, and `calm` (reduced motion) draws a still picture only when something changes.
 */
import * as THREE from 'three';
import { FontLoader, type FontData } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import glyphs from './glyphs.json';
import { BOX, boxPos, boxSide, crossings, driven, gateAt, homeSide, isHome, LAP, N, offRoad, ROAD, roadPos, spot, START, STEP, turn, type RoadCar, type RoadRace, type Spot } from './circuit';
import { carFactory, mirrorOf, type CarBody } from './car';
import { createSpill, type Spill } from './oil';
import { createStop, type Pose, type Stop } from './patrol';
import { createPits, type PitBox } from './pits';
import { CHECKPOINTS, livery, WORLDS, worldOf } from './worlds';

export type Mood = 'idle' | 'race' | 'pit' | 'frozen' | 'finish';
export interface Scene {
  world: number;
  mood: Mood;
  oil: boolean;
  reverse: boolean;
  double: boolean;
  /** the car the camera follows; 0 = none: a ride along the pit lane, then a place at the start line */
  no: number;
  race: RoadRace;
  cars: (RoadCar & { name: string; place: number; rev: number; oil: boolean })[];
  /** every box of the pit lane, also those whose team is still missing */
  pits: PitBox[];
}
export interface World {
  set(s: Partial<Scene>): void;
  /** a checkpoint was cleared: full throttle through the gate */
  surge(): void;
  spin(): void;
  /** where on the canvas the road should be centred, −1 … 1 */
  focus(x: number, y: number): void;
  /** what the speedometer shows */
  kmh(): number;
  step(dt: number): void;
  destroy(): void;
}

/** the shorter way round from b to a */
const gapOf = (a: number, b: number) => { const g = (a - b) % LAP; return g > LAP / 2 ? g - LAP : g < -LAP / 2 ? g + LAP : g; };

const SLOTS = 760; // signs around the whole circuit
const SEE = 205;
const FALL = 0.0009;

/** Lets the ground fall away with distance, for anything that uses the standard shader chunks. */
function bent<M extends THREE.Material>(m: M, more?: (sh: THREE.WebGLProgramParametersWithUniforms) => void): M {
  if (more) m.customProgramCacheKey = () => more.toString();
  m.onBeforeCompile = (sh) => {
    more?.(sh);
    sh.vertexShader = sh.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
       mvPosition.y -= dot(mvPosition.xz, mvPosition.xz) * ${FALL};
       gl_Position = projectionMatrix * mvPosition;`,
    );
  };
  return m;
}

/** The sign over a rival: place and team. */
function nameTexture(place: number, name: string, no: number) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const g = c.getContext('2d')!;
  g.font = '600 44px Lexend, system-ui, sans-serif';
  let t = name;
  while (t.length > 3 && g.measureText(t).width > 350) t = t.slice(0, -2).trimEnd() + '…';
  const w = g.measureText(t).width + 134;
  const x = (512 - w) / 2;
  g.fillStyle = '#1d0630';
  g.beginPath();
  g.roundRect(x, 6, w, 78, 39);
  g.fill();
  const l = livery(no);
  g.fillStyle = l.a;
  g.strokeStyle = l.b;
  g.lineWidth = 9;
  g.beginPath();
  g.roundRect(x + 11, 17, 84, 56, 28);
  g.fill();
  g.stroke();
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  g.fillText(t, x + 110, 48);
  g.font = '34px Bungee, "Arial Black", sans-serif';
  g.textAlign = 'center';
  g.lineJoin = 'round';
  g.lineWidth = 9;
  g.strokeStyle = '#14041d';
  g.strokeText(place ? 'P' + place : '–', x + 53, 48);
  g.fillText(place ? 'P' + place : '–', x + 53, 48);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 'auto' looks at the machine and then at the frames; the player can also choose. */
export type Picture = 'auto' | 'full' | 'smooth';

/** What draws the picture. A laptop without a working graphics driver draws 3D with its processor: far too slow. */
export function machine(): 'none' | 'soft' | 'weak' | 'good' {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return 'none';
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext(); // only a look: a page may hold few contexts
  if (/swiftshader|llvmpipe|softpipe|basic render|software/i.test(name)) return 'soft';
  return /intel.*\b(u?hd|gma|iris)\b(?!.*\bxe\b)|radeon(\(tm\))? (r[2-7]\b|graphics|vega [3-8]\b)|geforce (9[1-4]0m|mx1|[4-8][12]0m)|mali|powervr|adreno.* [3-5]\d\d/i.test(name) || (navigator.hardwareConcurrency || 8) <= 4 ? 'weak' : 'good';
}

export function createWorld(canvas: HTMLCanvasElement, opts: { calm?: boolean; manual?: boolean; clock: () => number; picture?: Picture; weak?: boolean; lost?: () => void }): World {
  const picture = opts.picture || 'auto';
  /** 0 everything · 1 fewer triangles, signs and rivals · 2 also half the frames, so the page stays quick */
  let level = picture === 'smooth' ? 2 : picture === 'auto' && opts.weak ? 1 : 0;
  // smooth edges cost weak graphics a lot; `high-performance` asks a laptop with two graphics chips for the strong one
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !level, powerPreference: 'high-performance' });
  // the driver restarted, or the laptop changed its graphics chip: a new picture is built (useWorld)
  let dead = false;
  const onLost = (e: Event) => { e.preventDefault(); if (!dead) opts.lost?.(); };
  canvas.addEventListener('webglcontextlost', onLost);
  let quality = Math.min(window.devicePixelRatio || 1, level ? 1 : 1.5);
  /** phones and slow machines get cars with fewer triangles */
  const small = window.matchMedia('(pointer: coarse)').matches;
  const light = () => small || level > 0;
  renderer.setPixelRatio(quality);
  renderer.autoClear = false;

  const scene = new THREE.Scene();
  const fog = new THREE.Fog('#ffc247', 70, 195);
  scene.fog = fog;
  const camera = new THREE.PerspectiveCamera(62, 1, 0.7, 420);
  const hemi = new THREE.HemisphereLight('#ffffff', '#7a2a5a', 1.7);
  const sun = new THREE.DirectionalLight('#fff6df', 2.3);
  sun.position.set(-6, 14, 10);
  scene.add(hemi, sun);

  const trash: { dispose(): void }[] = [renderer];
  const keep = <T extends { dispose(): void }>(x: T): T => (trash.push(x), x);

  /* ---- the state everything eases towards ---- */
  const s: Scene = { world: 0, mood: 'idle', oil: false, reverse: false, double: false, no: 1, race: { status: 'closed', starts: 0, paused: 0 }, cars: [], pits: [] };
  const look = (i: number) => {
    const w = WORLDS[i];
    return [...w.sky, ...w.ground].map((c) => new THREE.Color(c));
  };
  const looks = WORLDS.map((_, i) => look(i));
  const cur = look(0); // sky top, horizon, sun, rays, ground a, ground b, road, kerb
  const ice = ['#8fd3ff', '#e8f8ff', '#ffffff', '#b9e6ff', '#cfeeff', '#b5e0f7', '#5f8fb0', '#ffffff'].map((c) => new THREE.Color(c));
  const tmpC = new THREE.Color();

  /* ---- sky: a circus sunburst ---- */
  const skyU = {
    a: { value: cur[0] }, b: { value: cur[1] }, sun: { value: cur[2] }, ray: { value: cur[3] },
    c: { value: new THREE.Vector2(0.5, 0.5) }, asp: { value: 1 }, t: { value: 0 }, rk: { value: 1 },
  };
  const sky = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(2, 2)),
    keep(new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: skyU,
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 1., 1.); }',
      fragmentShader: `varying vec2 v; uniform vec3 a, b, sun, ray; uniform vec2 c; uniform float asp, t, rk;
        void main(){
          vec2 p = (v - c) * vec2(asp, 1.);
          float r = length(p), an = atan(p.y, p.x);
          vec3 col = mix(b, a, smoothstep(0., .62, r));
          float k = sin(an * 14. + t * .12);
          float w = fwidth(k) + .002;
          col = mix(col, mix(col, ray, .62), rk * smoothstep(-w, w, k) * smoothstep(.12, .5, r));
          float e = fwidth(r) + .001;
          col = mix(col, mix(sun, b, .35), 1. - smoothstep(.185 - e, .185 + e, r));
          col = mix(col, sun, 1. - smoothstep(.145 - e, .145 + e, r));
          gl_FragColor = vec4(col, 1.);
          #include <colorspace_fragment>
        }`,
    })),
  );
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);

  /* ---- ground ---- */
  const landU = {
    ga: { value: cur[4] }, gb: { value: cur[5] }, road: { value: cur[6] }, kerb: { value: cur[7] }, fogC: { value: cur[1] },
    t: { value: 0 }, oil: { value: 0 },
  };
  const vary = `varying vec3 w; varying float d;
      vec4 fall(vec3 p){ vec4 g = modelMatrix * vec4(p, 1.); w = g.xyz; vec4 m = viewMatrix * g; d = length(m.xz); m.y -= d * d * ${FALL}; return projectionMatrix * m; }`;
  const band = 'float band(float v, float f){ float s = sin(v * f); float k = fwidth(v * f) + .001; return smoothstep(-k, k, s); }';
  const GRID = 7;
  const landG = keep(new THREE.PlaneGeometry(60 * GRID, 60 * GRID, 60, 60));
  landG.rotateX(-Math.PI / 2);
  const land = new THREE.Mesh(landG, keep(new THREE.ShaderMaterial({
    uniforms: landU,
    vertexShader: `${vary} void main(){ gl_Position = fall(position); }`,
    fragmentShader: `varying vec3 w; varying float d; uniform vec3 ga, gb, fogC;
      ${band}
      void main(){
        vec3 col = mix(ga, gb, band(w.x * .8 + w.z * .6, .36));
        gl_FragColor = vec4(mix(col, fogC, smoothstep(62., 190., d)), 1.);
        #include <colorspace_fragment>
      }`,
  })));
  land.position.y = -0.16;
  land.frustumCulled = false;
  scene.add(land);

  /* ---- the road: one ribbon round the circuit, with walls where it climbs over itself ---- */
  {
    const pos: number[] = [], ls: number[] = [], idx: number[] = [];
    const at = (p: Spot, l: number, y: number) => { pos.push(p.x + Math.cos(p.a) * l, y, p.z - Math.sin(p.a) * l); };
    const quad = (i: number) => idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    for (let i = 0; i < N; i++) {
      const s0 = i * STEP, s1 = s0 + STEP;
      const a = spot(s0), b = spot(i === N - 1 ? 0 : s1);
      quad(pos.length / 3);
      for (const [p, sd] of [[a, s0], [b, s1]] as const) for (const l of [-ROAD, ROAD]) { at(p, l, p.y); ls.push(l, sd, 0); }
      if (a.y + b.y < 0.1) continue;
      const over = crossings.some((c) => Math.abs(i - c) * STEP < 14); // the other road passes here
      for (const l of [-ROAD, ROAD]) {
        quad(pos.length / 3);
        for (const [p, sd] of [[a, s0], [b, s1]] as const) { at(p, l, p.y + 0.5); at(p, l, over ? p.y - 1.1 : -0.3); ls.push(l, sd, 1, l, sd, 1); }
      }
      if (over) {
        quad(pos.length / 3);
        for (const [p, sd] of [[a, s0], [b, s1]] as const) for (const l of [-ROAD, ROAD]) { at(p, l, p.y - 1); ls.push(l, sd, 2); }
      }
    }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('ls', new THREE.Float32BufferAttribute(ls, 3));
    g.setIndex(idx);
    const road = new THREE.Mesh(g, keep(new THREE.ShaderMaterial({
      uniforms: landU, side: THREE.DoubleSide,
      vertexShader: `${vary} attribute vec3 ls; varying vec3 r; void main(){ r = ls; gl_Position = fall(position); }`,
      fragmentShader: `varying vec3 w, r; varying float d; uniform vec3 road, kerb, fogC; uniform float t, oil;
        ${band}
        void main(){
          float x = abs(r.x), s = r.y;
          vec3 k = mix(kerb, road, band(s, 1.3));
          vec3 col = mix(road, road * 1.2, band(s, .32));
          col = mix(col, kerb, step(abs(x - 2.15), .1) * band(s, .62) * .85);
          vec3 slick = .55 + .45 * cos(6.2832 * (vec3(0., .33, .67) + r.x * .09 + sin(s * .35 + t) * .22 + t * .25));
          col = mix(col, mix(road * .45, slick, .3), oil * .75);
          // the start line: a chequered strip
          float g = s - ${START.toFixed(1)};
          float line = step(0., g) * step(g, 3.);
          col = mix(col, vec3(mod(floor(g / 1.) + floor((r.x + 20.) / 1.05), 2.)), line);
          float e = fwidth(x) + .001;
          col = mix(col, k, smoothstep(6.3 - e, 6.3 + e, x));
          if (r.z > .5) col = r.z > 1.5 ? road * .6 : mix(kerb * .55, road * 1.1, band(s, .65));
          gl_FragColor = vec4(mix(col, fogC, smoothstep(62., 190., d)), 1.);
          #include <colorspace_fragment>
        }`,
    })));
    road.frustumCulled = false;
    scene.add(road);
  }

  /* ---- signs along the road ---- */
  const font = new FontLoader().parse(glyphs as unknown as FontData);
  const geos = new Map<string, THREE.BufferGeometry>();
  const geoOf = (ch: string) => {
    let g = geos.get(ch);
    if (!g) {
      g = keep(new TextGeometry(ch, {
        font, size: 1, depth: 0.26, curveSegments: 5, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.035, bevelSegments: 2,
      }));
      g.computeBoundingBox();
      const b = g.boundingBox!;
      const h = b.max.y - b.min.y;
      g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -0.13);
      g.scale(1 / h, 1 / h, 1 / h); // every sign is 1 tall and stands on the ground
      geos.set(ch, g);
    }
    return g;
  };
  const signMat = keep(bent(new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: false })));
  const signs = new Map<string, THREE.InstancedMesh>();
  const signOf = (ch: string) => {
    let m = signs.get(ch);
    if (!m) {
      m = keep(new THREE.InstancedMesh(geoOf(ch), signMat, SLOTS));
      m.frustumCulled = false;
      m.setColorAt(0, tmpC.set('#fff'));
      signs.set(ch, m);
      scene.add(m);
    }
    return m;
  };
  WORLDS.forEach((w) => w.flora.forEach(([ch]) => signOf(ch)));

  // a small repeatable random, so the track looks the same on every screen
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  interface Slot { x: number; z: number; y: number; a: number; h: number; ch: string; col: THREE.Color; spin: number; tier: number; ph: number; world: number; /** stands where the garages are */ pit: boolean }
  const slots: Slot[] = [];
  const dress = (o: Slot) => {
    o.world = s.world;
    const [ch, cols] = WORLDS[s.world].flora[o.tier];
    o.ch = ch;
    o.col = new THREE.Color(cols[Math.floor(rnd() * cols.length)]);
  };
  for (let i = 0, tries = 0; i < SLOTS && tries < SLOTS * 4; tries++) {
    const tier = i % 5 < 2 ? 0 : i % 5 < 4 ? 1 : 2;
    const sd = rnd() * LAP, p = spot(sd);
    const side = rnd() < 0.5 ? -1 : 1;
    const l = side * (tier === 0 ? 9.5 + rnd() * 5 : tier === 1 ? 14 + rnd() * 16 : 26 + rnd() * 48);
    const h = tier === 0 ? 2 + rnd() * 2.2 : tier === 1 ? 4 + rnd() * 5 : 12 + rnd() * 18;
    const o = { x: p.x + Math.cos(p.a) * l, z: p.z - Math.sin(p.a) * l, y: 0, a: p.a, h, tier, spin: rnd() * 0.7 - 0.35, ph: rnd() * 6.28 } as Slot;
    if (offRoad(o.x, o.z) < ROAD + 1 + h * 0.5) continue; // the circuit comes back this way
    const back = gapOf(START, sd);
    o.pit = back > -30 && back < 230 && Math.abs(l) < 18 + h * 0.5;
    dress(o);
    slots.push(o);
    i++;
  }

  /* ---- gates: pairs of braces over the road, one for each checkpoint and one that opens when you clear it ---- */
  const makeGate = (color: string) => {
    const g = new THREE.Group();
    const mat = keep(bent(new THREE.MeshLambertMaterial({ color, emissive: '#442200' })));
    [['{', -8.9], ['}', 8.9]].forEach(([ch, x]) => {
      const m = new THREE.Mesh(geoOf(ch as string), mat);
      m.scale.set(13, 13, 9);
      m.position.x = x as number;
      m.frustumCulled = false;
      g.add(m);
    });
    scene.add(g);
    return { g, mat, s: 0 };
  };
  const stand = (g: THREE.Group, sd: number) => { spot(sd, sp); g.position.set(sp.x, sp.y, sp.z); g.rotation.y = sp.a; };
  const sp: Spot = { x: 0, z: 0, y: 0, a: 0, k: 0 };
  const gates = Array.from({ length: CHECKPOINTS }, (_, i) => { const g = makeGate(WORLDS[worldOf(i)].ui[2]); g.s = gateAt(i + 1, CHECKPOINTS); stand(g.g, g.s); return g; });
  const gate = makeGate('#ffffff');
  gate.g.visible = false;

  const pits = keep(createPits(bent, small));
  scene.add(pits.g);

  /* ---- the finish: a chequered banner over the line ---- */
  const finish = new THREE.Group();
  {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 160;
    const paint = () => {
      const g = c.getContext('2d')!;
      for (let x = 0; x < 26; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#ffffff' : '#14041d'; g.fillRect(x * 40, y * 40, 40, 40); }
      g.fillStyle = '#e8202e';
      g.fillRect(272, 0, 480, 160);
      g.fillStyle = '#ffffff';
      g.font = '104px Bungee, "Arial Black", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('FINISH', 512, 88);
      tex.needsUpdate = true;
    };
    const tex = keep(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    paint();
    document.fonts?.load('68px Bungee').then(paint, () => {});
    const post = keep(bent(new THREE.MeshLambertMaterial({ color: '#f3ecff' })));
    const cloth = keep(bent(new THREE.MeshBasicMaterial({ map: tex })));
    const postG = keep(new THREE.BoxGeometry(0.6, 9.6, 0.6)), clothG = keep(new THREE.BoxGeometry(18.4, 2.8, 0.3));
    for (const x of [-9, 9]) { const m = new THREE.Mesh(postG, post); m.position.set(x, 4.6, 0); m.frustumCulled = false; finish.add(m); }
    const m = new THREE.Mesh(clothG, cloth);
    m.position.y = 8.2;
    m.frustumCulled = false;
    finish.add(m);
    stand(finish, START + 1.5);
    scene.add(finish);
  }

  /* ---- cars ---- */
  const factory = keep(carFactory(bent));
  const white = keep(bent(new THREE.MeshLambertMaterial({ color: '#ffffff' })));
  const pmrem = keep(new THREE.PMREMGenerator(renderer));
  const mirrors: (THREE.WebGLRenderTarget | undefined)[] = [];
  let mirrored = -1;
  const mirror = (w: number) => {
    if (w === mirrored) return;
    mirrored = w;
    scene.environment = (mirrors[w] ??= keep(mirrorOf(pmrem, looks[w]))).texture;
  };

  interface Car {
    g: THREE.Group; body: CarBody; ice: THREE.Mesh; tag: THREE.Sprite; tagged: string;
    no: number; /** distance, sideways, and where it wants to be */ s: number; x: number; xt: number; v: number; seen: boolean; /** seconds until it stands in its box */ roll: number;
  }
  const iceG = keep(new THREE.BoxGeometry(3.7, 2.2, 6.9));
  const iceM = keep(bent(new THREE.MeshLambertMaterial({ color: '#c9f0ff', transparent: true, opacity: 0.45, emissive: '#4fa8d8', emissiveIntensity: 0.35, depthWrite: false })));
  const makeCar = (): Car => {
    const body = keep(factory.make());
    const g = body.g;
    g.rotation.order = 'YXZ';
    const ice = new THREE.Mesh(iceG, iceM);
    ice.position.y = 1.08;
    ice.frustumCulled = false;
    ice.visible = false;
    g.add(ice);
    const tag = new THREE.Sprite(keep(new THREE.SpriteMaterial({ transparent: true, fog: false, depthWrite: false })));
    tag.visible = false;
    scene.add(g, tag);
    return { g, body, ice, tag, tagged: '', no: 0, s: 0, x: 0, xt: 0, v: 0, seen: false, roll: 0 };
  };
  const paintCar = (c: Car, no: number) => {
    c.no = no;
    c.body.setNo(no);
  };
  const mine = makeCar();
  mine.body.detail(0);
  paintCar(mine, 1);
  /** rivals drawn at once: on the road the nearest, in the pits everyone the machine can take */
  const RIVALS = [8, 6, 4];
  const crowd = () => (light() ? 18 : 59);
  const others: Car[] = [];
  const spare = () => { let o = others.find((c) => !c.no); if (!o) { o = makeCar(); others.push(o); } return o; };
  /* ---- the patrol car and the pit shop, for me and the nearest rivals that answered wrong ---- */
  const stops: Stop[] = [];
  const held = (no: number) => stops.find((q) => q.no === no);
  /** where a car with a wrong answer is; null = it drives */
  function stopOf(c: Car, r: RoadCar, at: number, now: number, lane: number): Pose | null {
    let q = held(r.no);
    if (r.pit > now && (!q || q.until !== r.pit)) {
      const long = [30, 90, 120].find((d) => r.pit - now < d * 1000 + 600) || 120;
      if (q && q.until > now) q.start += r.pit - q.until; // the organisers' pause moved it
      else {
        q ??= stops.find((x) => !x.no);
        if (!q) {
          if (stops.length > (r.no === s.no ? 3 : light() ? 0 : 2)) return null;
          q = keep(createStop(factory.make(), bent));
          scene.add(q.g);
          stops.push(q);
        }
        q.start = r.pit - long * 1000;
        q.no = r.no;
        q.open(at, c.seen ? c.x : lane);
      }
      q.until = r.pit;
    }
    if (!q) return null;
    if (r.pit < now && r.pit !== q.until) q.until = Math.min(q.until, now); // let out by the organisers
    const gone = (now - q.until) / 1000;
    if (gone > 7 || s.race.status !== 'running') { q.close(); return null; }
    const t = opts.calm ? 60 : (now - q.start) / 1000;
    q.step(t, gone, time);
    return q.pose(t, gone, lane);
  }
  /* ---- oil slicks, for me and the nearest rivals ---- */
  const spills: Spill[] = [];
  const SLIDE = 45000;
  function spillOf(c: Car, r: RoadCar, at: number, now: number, lane: number, dt: number): Pose | null {
    const until = r.slip || 0;
    let q = spills.find((x) => x.no === r.no);
    if (until > now && (!q || q.until !== until)) {
      if (q && q.until > now) q.start += until - q.until; // a pause moved it
      else {
        q ??= spills.find((x) => !x.no);
        if (!q) {
          if (spills.length > (r.no === s.no ? 3 : light() ? 0 : 2)) return null;
          q = keep(createSpill(bent, FALL));
          scene.add(q.g);
          spills.push(q);
        }
        q.start = until - SLIDE;
        q.no = r.no;
        q.open(at, c.seen ? c.x : lane);
      }
      q.until = until;
    }
    if (!q) return null;
    if (until < now && until !== q.until) q.until = Math.min(q.until, now);
    const gone = (now - q.until) / 1000;
    if (gone > 7 || s.race.status !== 'running') { q.close(); return null; }
    const t = opts.calm ? 40 : (now - q.start) / 1000;
    q.step(t, gone, time);
    if (gone < 0 && !opts.calm) {
      const on = P.set(c.g.position.x, c.g.position.y + 0.4, c.g.position.z);
      if (q.splash(t, dt)) { rig.updateMatrixWorld(); throwBits(34, ['#0c0614', '#1d0f33', '#3b1f63', '#7a4cff'], rig.worldToLocal(on), 7, 0.55, 16); }
      else if (Math.random() < dt * (q.sliding(t) ? 45 : 2)) { rig.updateMatrixWorld(); throwBits(1, q.sliding(t) ? ['#1d0f33', '#ffffff', '#cfc4da'] : ['#cfc4da'], rig.worldToLocal(on), 2.2, 0.9, 1); }
    }
    return q.pose(t, gone, lane);
  }
  // everything that travels with my car: confetti, smoke, streaks of speed
  const rig = new THREE.Group();
  rig.rotation.order = 'YXZ';
  scene.add(rig);

  /* ---- sparks: confetti of signs, smoke, snow ---- */
  const BITS = 90;
  const bitG = keep(new THREE.BoxGeometry(0.34, 0.34, 0.09));
  const bitM = keep(new THREE.MeshBasicMaterial({ color: '#fff' }));
  const bits = keep(new THREE.InstancedMesh(bitG, bitM, BITS));
  bits.frustumCulled = false;
  const bit = Array.from({ length: BITS }, () => ({ p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), life: 0, size: 1, g: 9 }));
  bit.forEach((_, i) => bits.setColorAt(i, tmpC.set('#fff')));
  rig.add(bits);
  let nextBit = 0;
  const throwBits = (n: number, colors: string[], at: THREE.Vector3, power: number, size = 1, g = 9) => {
    for (let i = 0; i < n; i++) {
      const b = bit[nextBit];
      b.p.copy(at);
      const a = Math.random() * 6.28;
      b.v.set(Math.cos(a) * power * Math.random(), power * (0.5 + Math.random() * 0.8), Math.sin(a) * power * 0.5 * Math.random() - power * 0.3);
      b.life = 1.2 + Math.random();
      b.size = size * (0.6 + Math.random());
      b.g = g;
      bits.setColorAt(nextBit, tmpC.set(colors[i % colors.length]));
      nextBit = (nextBit + 1) % BITS;
    }
    if (bits.instanceColor) bits.instanceColor.needsUpdate = true;
  };

  const ringG = geoOf('<');
  const ring = new THREE.Group();
  const ringM = keep(bent(new THREE.MeshBasicMaterial({ color: '#7dff9b' })));
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(ringG, ringM);
    const a = (i / 8) * Math.PI * 2;
    m.position.set(Math.cos(a) * 2.9, 0.7, Math.sin(a) * 2.9);
    m.rotation.y = -a + Math.PI / 2;
    ring.add(m);
  }
  ring.visible = false;
  rig.add(ring);

  const LINES = 46;
  const lineM = keep(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, fog: false }));
  const lines = keep(new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.05, 0.05, 1)), lineM, LINES));
  lines.frustumCulled = false;
  const line = Array.from({ length: LINES }, (_, i) => ({ x: (i % 2 ? 1 : -1) * (5 + Math.random() * 13), y: 0.6 + Math.random() * 9, z: -Math.random() * 90 }));
  rig.add(lines);

  // nitro: bright at the pipe and gone at the tip
  const flameG = keep(new THREE.ConeGeometry(0.2, 1.7, 14, 6, true));
  flameG.translate(0, 0.85, 0);
  const heat = flameG.attributes.position.array, glow = new Float32Array(heat.length);
  for (let i = 0; i < heat.length; i += 3) {
    const k = Math.pow(Math.max(0, 1 - heat[i + 1] / 1.7), 3);
    glow.set([k * k * 0.5, k * 0.45, k * 0.9], i);
  }
  flameG.setAttribute('color', new THREE.BufferAttribute(glow, 3));
  const flameM = keep(bent(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })));
  const flames = [-0.92, 0.92].map((x) => {
    const m = new THREE.Mesh(flameG, flameM);
    m.rotation.x = Math.PI / 2;
    m.position.set(x, 0.4, 2.85);
    m.visible = false;
    mine.g.add(m);
    return m;
  });

  /* ---- each frame ---- */
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), V = new THREE.Vector3();
  let speed = 0, time = 0, surging = 0, spinning = 0, fov = 62, frozenK = 0, oilK = 0, blast = 0, head = 0, slide = 0, drift = 0, lane = 0, kmh = 0;
  let fx = 0, fy = 0, fxT = 0, fyT = 0, fresh = true;
  const born = opts.clock();
  const cam = new THREE.Vector3(0, 4.4, 10.5);
  const eye = new THREE.Vector3(), aim = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const here: Spot = { x: 0, z: 0, y: 0, a: 0, k: 0 }, ahead: Spot = { ...here }, there: Spot = { ...here };
  const ease = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
  /** rivals keep to the middle and the right, where the question does not cover them */
  const laneOf = (no: number) => [0, 4.2, 2.4][no % 3];
  /** in its box a car stands at an angle, its nose towards the lane */
  const PARK = 5, NOSE = 0.42;
  const parked = (far: number) => 1 - THREE.MathUtils.smoothstep(far, 0.5, 16);

  /** Drives a car towards where the race puts it, without jumps. */
  function follow(c: Car, to: number, dt: number) {
    const off = to - c.s;
    const before = c.s;
    if (!c.seen || Math.abs(off) > 260 || dt > 0.2) { c.s = to; if (!c.seen) c.v = 0; c.seen = true; return 0; }
    c.s += off * (1 - Math.exp(-9 * dt));
    const v = (c.s - before) / Math.max(dt, 0.001);
    c.v = ease(c.v, v, 8, dt);
    return c.s - before;
  }
  function setDown(c: Car, p: Spot, x: number, yaw: number, roll: number, bump: number) {
    const n = spot(c.s + 3, ahead);
    c.g.position.set(p.x + Math.cos(p.a) * x, p.y + bump, p.z - Math.sin(p.a) * x);
    c.g.rotation.set(Math.atan2(n.y - p.y, 3), p.a + yaw, roll);
  }

  /** The front wheels point into the bend and into a change of lane, a little less while the tail slides, straight when parked. */
  const steering = (k: number, v: number, aside: number, drifting: number) =>
    THREE.MathUtils.clamp((k * 14 - drifting * 0.4) * Math.min(1, v / 12) - aside * 0.035, -0.42, 0.42);

  const pitEye = new THREE.Vector3(), pitAim = new THREE.Vector3();
  function step(dt: number) {
    time += dt;
    const now = opts.manual ? Math.max(born + time * 1000, opts.clock()) : opts.clock();
    surging = Math.max(0, surging - dt);
    spinning = Math.max(0, spinning - dt);

    /* where my car is */
    const me = s.cars.find((c) => c.no === s.no);
    const left = s.race.starts - now; // until GO
    const grid = s.race.status === 'lobby' || s.race.status === 'closed' || (s.race.status === 'running' && left > 0);
    const homeNow = !!me && isHome(me, s.race, now);
    const inPits = s.pits.length > 0 && (grid || (s.race.status === 'running' && left > -14000 && !stops.some((q) => q.no)));
    pits.g.visible = inPits;
    const gone = me ? driven(me, s.race, now) : 0;
    const waiting = !me || !gone;
    const box = me ? me.box : 1;
    const back = boxSide(box) * PARK;
    mine.g.visible = !!me || !s.pits.length;
    for (const q of stops) if (q.no && !s.cars.some((c) => c.no === q.no)) q.close();
    const myAt = me ? roadPos(me, s.race, now) : boxPos(1);
    for (const q of spills) if (q.no && !s.cars.some((c) => c.no === q.no)) q.close();
    const stop = me ? stopOf(mine, me, myAt, now, lane) || spillOf(mine, me, myAt, now, lane, dt) : null;
    const lineBefore = gapOf(mine.s, START);
    const move = follow(mine, myAt + (stop?.ds || 0), fresh ? 9 : dt);
    if (me?.fin && lineBefore < 0 && lineBefore > -60 && gapOf(mine.s, START) >= 0) throwBits(70, ['#ffffff', '#14041d', '#ffd000', '#e8202e', '#5dff8f'], P.set(0, 6, -6), 14, 1.4);
    speed = mine.v;
    kmh = Math.min(498, Math.max(0, Math.min(speed, 45) * 5.6 + Math.max(0, speed - 45) * 0.9));
    spot(mine.s, here);
    if (fresh) { head = here.a; mine.x = lane = waiting ? back : -4.2; }

    frozenK = ease(frozenK, s.mood === 'frozen' ? 1 : 0, fresh ? 999 : 3, dt);
    oilK = ease(oilK, s.oil ? 1 : 0, fresh ? 999 : 2.5, dt);
    const to = looks[s.world];
    for (let i = 0; i < cur.length; i++) {
      tmpC.copy(to[i]).lerp(ice[i], frozenK * 0.82);
      cur[i].lerp(tmpC, fresh ? 1 : 1 - Math.exp(-2.4 * dt));
    }
    mirror(s.world);
    fog.color.copy(cur[1]);
    hemi.groundColor.copy(cur[4]);
    skyU.t.value = time;
    landU.t.value = time;
    landU.oil.value = oilK;

    /* the rivals close enough to see */
    const near = s.cars.filter((c) => c.no !== s.no).map((c) => {
      const at = roadPos(c, s.race, now);
      spot(at, there);
      return { c, at, d: Math.hypot(there.x - here.x, there.z - here.z), gap: gapOf(at, mine.s) };
    }).filter((r) => inPits || (r.d < SEE - 10 && r.gap > -60)).sort((a, b) => a.d - b.d).slice(0, inPits ? crowd() : RIVALS[level]);
    for (const o of others) if (o.no && !near.some((r) => r.c.no === o.no)) { o.no = 0; o.seen = false; o.g.visible = o.tag.visible = false; }
    for (const q of [...stops, ...spills]) if (q.no && q.no !== s.no && !near.some((r) => r.c.no === q.no)) q.close();
    let names = 0;
    for (const r of near) {
      let o = others.find((c) => c.no === r.c.no);
      if (!o) {
        o = spare();
        paintCar(o, r.c.no);
        o.roll = grid && s.race.status !== 'running' && !fresh && time > 1.5 ? 1 : 0; // a team that comes now rolls in along the lane
        o.x = o.xt = grid ? boxSide(r.c.box) * PARK : laneOf(r.c.no);
        o.g.visible = true;
      }
      const far = driven(r.c, s.race, now);
      const halt = stopOf(o, r.c, r.at, now, laneOf(r.c.no)) || spillOf(o, r.c, r.at, now, laneOf(r.c.no), dt);
      const m = follow(o, r.at + (halt?.ds || 0), dt);
      o.roll = Math.max(0, o.roll - dt / 2.4);
      const stopped = r.c.pit > now, iced = r.c.frozen > now;
      o.xt = !far ? boxSide(r.c.box) * PARK : stopped ? (r.c.no % 2 ? 5.4 : -5.4) : laneOf(r.c.no);
      // nobody drives through anybody
      for (const q of [mine, ...others]) {
        if (q === o || !q.no || !far || inPits) continue;
        const g = gapOf(o.s, q.s);
        if (Math.abs(g) < 7.5 && Math.abs(o.x - q.x) < 3 && (q === mine || q.no < o.no)) o.xt = q.x + (o.x > q.x || (o.x === q.x && o.no % 2) ? 3.4 : -3.4);
      }
      if (Math.abs(o.xt) > 5.4) o.xt -= Math.sign(o.xt) * 6.8;
      if (isHome(r.c, s.race, now)) o.xt = homeSide(r.c.fin);
      const was = o.x;
      o.x = halt ? halt.x : ease(o.x, o.xt, 2.4, dt);
      spot(o.s, there);
      const side = halt ? 0 : (o.x - was) / Math.max(dt, 0.001);
      const slot = parked(far) * (1 - o.roll) * boxSide(r.c.box) * NOSE;
      const keepS = o.s;
      if (o.roll) { o.s += -46 * o.roll * o.roll; spot(o.s, there); }
      setDown(o, there, o.x * (1 - THREE.MathUtils.smoothstep(o.roll, 0.05, 0.5)), slot + (halt?.yaw || 0) + there.k * 9 * Math.min(1, o.v / 25) - side * 0.03, -there.k * 3, Math.abs(Math.sin(time * 16 + o.no)) * 0.04 * Math.min(1, o.v / 20) + (grid && left < 9000 && s.race.status === 'running' ? Math.abs(Math.sin(time * 31 + o.no)) * 0.025 : 0));
      o.s = keepS;
      o.ice.visible = iced;
      o.body.roll(o.roll ? 38 * o.roll * dt : m, dt);
      o.body.steer(steering(there.k, o.v, side, 0));
      o.body.brake(stopped || iced || (r.c.slip || 0) > now || (grid && s.race.status === 'running'));
      o.body.detail(light() ? (r.d < (level > 1 ? 12 : 25) ? 1 : 2) : r.d < 13 ? 0 : r.d < 62 ? 1 : 2);
      if (stopped && Math.random() < dt * 9) {
        rig.updateMatrixWorld();
        throwBits(1, ['#ffffff', '#d9cfe0'], rig.worldToLocal(P.set(o.g.position.x, there.y + 1.4, o.g.position.z)), 2, 1.8, -1.5);
      }
      // the name over the car, the same size near and far
      const text = `${r.c.place}|${r.c.name}`;
      if (o.tagged !== text + r.c.no) {
        o.tagged = text + r.c.no;
        o.tag.material.map?.dispose();
        o.tag.material.map = nameTexture(r.c.place, r.c.name, r.c.no);
        o.tag.material.needsUpdate = true;
      }
      const d = eye.distanceTo(o.g.position);
      o.tag.visible = s.mood !== 'idle' && !inPits && r.gap > 3 && d < 120 && names < 3; // nearest first, each a step higher
      const k = Math.max(0.62, Math.min(1.9, d / 30));
      o.tag.scale.set(8.6 * k, 1.62 * k, 1);
      o.tag.position.set(o.g.position.x, o.g.position.y + 2.2 + k + (o.tag.visible ? names++ : 0) * 1.5 * k - d * d * FALL, o.g.position.z);
      o.tag.material.opacity = Math.min(1, (120 - d) / 30);
    }

    /* my line: pull out to pass, tuck in again */
    if (!waiting) {
      let best = Infinity, pick = lane;
      for (const l of [-4.2, 0, 4.2]) {
        let cost = Math.abs(l - lane) * 1.2 + (l + 4.2) * 0.3;
        for (const o of others) if (o.no) {
          const g = gapOf(o.s, mine.s);
          if (g > -8 && g < 40 && Math.abs(o.x - l) < 3) cost += 44 - Math.abs(g);
        }
        if (cost < best - 0.5) { best = cost; pick = l; }
      }
      lane = pick;
    } else lane = back;
    if (homeNow) lane = homeSide(me!.fin);
    const rolling = Math.min(1, speed / 20);
    const wob = oilK * Math.sin(time * 5) * 1.1 * rolling;
    const was = mine.x;
    mine.x = ease(mine.x, lane + wob, fresh ? 999 : 2.6 * (waiting || homeNow ? 1 : rolling), dt);
    if (stop) mine.x = stop.x;
    slide = ease(slide, fresh || stop ? 0 : (mine.x - was) / Math.max(dt, 0.001), 9, dt);
    drift = ease(drift, here.k * 15 * rolling, 3.5, dt);
    const sp1 = spinning > 0 ? (1 - Math.pow(1 - spinning / 1.3, 3)) * Math.PI * 4 : 0;
    setDown(mine, here, mine.x, sp1 + (stop?.yaw || 0) + (inPits ? parked(gone) * boxSide(box) * NOSE : 0) + drift - slide * 0.035 - wob * 0.12, -here.k * 4.5 * rolling + 0, Math.abs(Math.sin(time * 17)) * 0.04 * rolling + (grid && left < 9000 && s.race.status === 'running' ? Math.abs(Math.sin(time * 33)) * 0.025 : 0));
    mine.body.roll(move, dt);
    mine.body.steer(steering(here.k, speed, slide, drift));
    mine.body.brake((grid && s.race.status === 'running') || s.mood === 'pit' || s.mood === 'frozen');
    mine.ice.visible = frozenK > 0.03;
    mine.ice.scale.setScalar(Math.max(0.01, frozenK));
    mine.body.detail(light() ? 1 : 0);
    flames.forEach((f, i) => {
      f.visible = (s.double || surging > 0 || (inPits && left < 0 && left > -2600)) && s.mood !== 'frozen';
      f.scale.y = 0.7 + Math.sin(time * 40 + i * 2) * 0.25 + (surging > 0 ? 0.6 : 0);
    });
    rig.position.set(here.x, here.y, here.z);
    rig.rotation.set(0, here.a, 0);
    ring.visible = s.reverse;
    ring.position.set(mine.x, 0.2 + Math.sin(time * 3) * 0.2, 0);
    ring.rotation.y -= dt * 2.6;

    /* ground and signs */
    land.position.x = Math.round(here.x / GRID) * GRID;
    land.position.z = Math.round(here.z / GRID) * GRID;
    const lx = -Math.sin(head), lz = -Math.cos(head);
    signs.forEach((m) => (m.count = 0));
    const thin = [1, 2, 3][level]; // of the big and the small signs every second, or third
    for (let n = 0; n < slots.length; n++) {
      const o = slots[n];
      if (n % thin) continue;
      const dx = o.x - here.x, dz = o.z - here.z;
      const d = Math.hypot(dx, dz), front = dx * lx + dz * lz;
      if (stops.some((q) => q.no && Math.hypot(o.x - q.x, o.z - q.z) < 12 + o.h * 0.5)) continue;
      if (d > SEE || (front < -14 - o.h && !inPits) || (inPits && o.pit)) { if (o.world !== s.world) dress(o); continue; }
      if (o.world !== s.world && (fresh || d > 60)) dress(o);
      const m = signs.get(o.ch)!;
      const i = m.count++;
      const sway = s.mood === 'frozen' ? 0 : Math.sin(time * 1.5 + o.ph);
      const hop = o.tier === 0 ? Math.max(0, Math.sin(time * 3.2 + o.ph)) * 0.5 * (1 - frozenK) : 0;
      const round = o.ch === '*' || o.ch === '@' || o.ch === '%';
      E.set(0, o.a + o.spin + (o.ch === '*' && o.tier === 0 ? time * 0.8 : 0), round ? sway * 0.35 : sway * 0.09);
      const h = o.h * Math.max(0.01, Math.min(1, (SEE - d) / 24)); // signs rise out of the ground as they appear
      M.compose(P.set(o.x, hop - 0.2, o.z), Q.setFromEuler(E), V.set(h, h, o.tier === 2 ? h * 0.8 : h));
      m.setMatrixAt(i, M);
      m.setColorAt(i, frozenK > 0.01 ? tmpC.copy(o.col).lerp(ice[1], frozenK * 0.6) : o.col);
    }
    signs.forEach((m) => {
      m.visible = m.count > 0;
      if (!m.count) return;
      // only what is drawn goes to the graphics chip: the whole buffers are a megabyte in every frame
      for (const [b, n] of [[m.instanceMatrix, 16], [m.instanceColor, 3]] as const) if (b) { b.clearUpdateRanges(); b.addUpdateRange(0, m.count * n); b.needsUpdate = true; }
    });
    finish.visible = !inPits && Math.hypot(finish.position.x - here.x, finish.position.z - here.z) < SEE;
    gates.forEach((g) => (g.g.visible = Math.hypot(g.g.position.x - here.x, g.g.position.z - here.z) < SEE && !stops.some((q) => q.no && Math.abs(gapOf(g.s, q.s)) < 16) && !(inPits && g.s > START - 230 && g.s < START + 60)));
    if (gate.g.visible) {
      const past = gapOf(mine.s, gate.s);
      if (past > 0 && blast) {
        blast = 0;
        const w = WORLDS[s.world];
        throwBits(60, [...w.flora[0][1], w.ui[2], '#ffffff'], P.set(0, 4, -3), 13, 1.2);
      }
      if (past > 20) gate.g.visible = false;
    }

    /* smoke from the tyres in a slide and in the pit, snow when frozen, fireworks at the finish */
    if (Math.abs(drift) > 0.17 && speed > 20 && Math.random() < dt * 40) throwBits(1, ['#ffffff', '#e9dff0'], P.set(mine.x + (Math.random() < 0.5 ? -1.2 : 1.2), 0.3, 2.4), 1.6, 1.5, -1.2);
    if (stop && stop.parked === 1 && time % 1.7 < 0.5 && Math.random() < dt * 40) throwBits(1, ['#ffe45c', '#ffffff', '#ff9a2e'], P.set(mine.x + (Math.random() < 0.5 ? -1.3 : 1.3), 0.5, 1.9), 3, 0.35, 7); // sparks of the mechanics
    if (s.oil && !stop && speed > 15 && Math.random() < dt * 14) throwBits(1, ['#0c0614', '#3b1f63'], P.set(mine.x + (Math.random() < 0.5 ? -0.9 : 0.9), 0.35, 2.3), 1.4, 0.8, 9);
    if (s.mood === 'frozen' && Math.random() < dt * 30) throwBits(1, ['#ffffff', '#bfe9ff'], P.set((Math.random() - 0.5) * 18, 9, -8 + Math.random() * 10), 0.6, 0.6, 1.6);
    if (s.mood === 'finish' && Math.random() < dt * 1.5) throwBits(26, WORLDS[Math.floor(Math.random() * 5)].flora[0][1], P.set((Math.random() - 0.5) * 22, 6 + Math.random() * 5, -16), 9, 1.3);
    for (let i = 0; i < BITS; i++) {
      const b = bit[i];
      if (b.life <= 0) {
        M.makeScale(0, 0, 0);
      } else {
        b.life -= dt;
        b.v.y -= b.g * dt;
        b.p.addScaledVector(b.v, dt);
        b.p.z += move * 0.25;
        const k = b.size * Math.min(1, Math.max(0, b.life) * 2);
        E.set(b.life * 7, b.life * 5, i);
        M.compose(b.p, Q.setFromEuler(E), V.set(k, k, k));
      }
      bits.setMatrixAt(i, M);
    }
    bits.instanceMatrix.needsUpdate = true;
    lineM.opacity = ease(lineM.opacity, surging > 0 ? 0.75 : Math.max(0, Math.min(0.34, (speed - 24) / 40)), 4, dt);
    Q.identity();
    line.forEach((l, i) => {
      l.z += Math.max(speed, 0) * dt * 1.6;
      if (l.z > 12) { l.z -= 100; l.y = 0.6 + Math.random() * 9; }
      lines.setMatrixAt(i, M.compose(P.set(l.x, l.y, l.z), Q, V.set(1, 1, 2 + speed * 0.1)));
    });
    lines.instanceMatrix.needsUpdate = true;

    /* the chase camera: a little late into every bend, so the car shows its side */
    const tall = W / H < 0.8;
    fov = ease(fov, surging > 0 ? 94 : (tall ? 74 : 60) + Math.min(8, Math.max(0, speed) * 0.18), surging > 0 ? 5 : 2, dt);
    fx = ease(fx, fxT, fresh ? 999 : 4, dt);
    fy = ease(fy, fyT, fresh ? 999 : 6, dt);
    head += turn(spot(mine.s + 7, ahead).a - head) * (1 - Math.exp(-3.4 * dt));
    const still = s.mood === 'idle' || s.mood === 'finish';
    const orbit = s.mood === 'idle' ? Math.sin(time * 0.22) * 5.5 : s.mood === 'finish' ? Math.sin(time * 0.35) * (homeNow ? 4 : 7) : 0;
    cam.x = ease(cam.x, orbit + mine.x * (homeNow ? 1 : 0.72), fresh ? 999 : 2.2, dt);
    cam.y = ease(cam.y, still ? 2.3 : surging > 0 ? 2.3 : 3.05, 1.8, dt);
    cam.z = ease(cam.z, still ? 8.6 : surging > 0 ? 7.2 : 8.7, 1.8, dt);
    const shake = surging > 1 ? 0.07 : spinning > 0.6 ? 0.1 : 0;
    const local = (v: THREE.Vector3, x: number, y: number, z: number) => v.set(x, y, z).applyAxisAngle(up, head).add(rig.position);
    local(eye, cam.x + (Math.random() - 0.5) * shake, cam.y + (Math.random() - 0.5) * shake, cam.z);
    local(aim, mine.x * (homeNow ? 1 : 0.85), 1.35, -7);
    if (stop) { // from the road side, with the countdown over the shop in view
      const sd = Math.sign(mine.x) || 1;
      eye.lerp(local(pitEye, mine.x - sd * (6 + Math.sin(time * 0.35) * 1.2), 3.4, 19), stop.parked);
      aim.lerp(local(pitAim, mine.x - sd * 0.6, 3.1, 0), stop.parked);
    }
    if (inPits) pitCamera(me ? mine.s : 0, back, left, grid);
    camera.position.copy(eye);
    camera.lookAt(aim);
    camera.rotateZ(here.k * 5 * rolling);
    camera.fov = fov;
    camera.setViewOffset(W, H, (-fx * W) / 2, (fy * H) / 2, W, H);
    camera.updateProjectionMatrix();
    // three suns round the horizon, so there is always one to drive into; they change places out of sight
    const third = (Math.PI * 2) / 3;
    const yaw = Math.atan2(eye.x - aim.x, eye.z - aim.z);
    const off = yaw + 0.35 - Math.round((yaw + 0.35) / third) * third;
    const half = Math.tan((fov * Math.PI) / 360) * (W / H);
    skyU.rk.value = 1 - THREE.MathUtils.smoothstep(Math.abs(off), 0.55, 1.0);
    skyU.c.value.set(0.5 + fx / 2 + (Math.tan(off) / half) * 0.5, 0.57 + fy / 2);
    fresh = false;
    renderer.clear();
    renderer.render(scene, camera);
  }

  /**
   * In the pits: in front of the own car, with the other rows behind it (from behind, when it stands at the back);
   * after Start it swings round behind the car, and is there before the 3. Without a car: a slow ride along the lane,
   * then low beside the start line, so the whole field comes past.
   */
  function pitCamera(at: number, x: number, left: number, grid: boolean) {
    const starting = s.race.status === 'running';
    const lane = (v: THREE.Vector3, sd: number, side: number, y: number) => { spot(sd, there); return v.set(there.x + Math.cos(there.a) * side, there.y + y, there.z - Math.sin(there.a) * side); };
    if (!at) {
      const rows = Math.ceil(Math.max(2, ...s.pits.map((b) => b.box)) / 2);
      const ride = START + 6 - (0.5 - 0.5 * Math.cos(time * Math.min(0.12, 1.6 / rows))) * Math.max(0, rows - 5) * BOX;
      const k = starting ? THREE.MathUtils.smoothstep(9500 - left, 0, 4500) : 0;
      lane(eye, ride + (START + 9 - ride) * k, Math.sin(time * 0.3) * 1.2 * (1 - k), 4.6 - 1.7 * k);
      lane(aim, ride - 26 + (START - 12 - ride + 26) * k, 0, 1.4 + 1.3 * k);
      return;
    }
    if (!grid) return;
    const rowsBack = Math.max(0, ...s.pits.filter((b) => b.here).map((b) => boxPos(s.pits.find((q) => q.no === s.no)?.box || 1) - boxPos(b.box))) / BOX;
    const front = rowsBack >= 2 ? 1 : 0;
    const k = starting ? THREE.MathUtils.smoothstep(9300 - left, 0, 4600) : 0;
    // round the car on the side of the lane, never through the garages
    const open = Math.sign(x) * (front ? Math.PI - 0.58 - Math.sin(time * 0.25) * 0.1 : 0.42 + Math.sin(time * 0.25) * 0.14);
    const phi = (1 - k) * open;
    const r = 10.5 - 1.8 * k;
    lane(pitEye, at - Math.cos(phi) * r, x * (1 - 0.28 * k) - Math.sin(phi) * r, 3.4 - 0.35 * k + Math.sin(k * Math.PI) * 2.6);
    lane(pitAim, at - (front ? 2.5 : -2) * (1 - k), x * 0.92, 1.3);
    eye.lerpVectors(pitEye, eye, THREE.MathUtils.smoothstep(k, 0.75, 1));
    aim.lerpVectors(pitAim, aim, k);
  }

  let W = 1, H = 1, shown = false;
  const size = () => {
    W = Math.max(1, canvas.clientWidth);
    H = Math.max(1, canvas.clientHeight);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    skyU.asp.value = W / H;
    if (opts.calm || opts.manual) step(0.001);
  };
  const ro = new ResizeObserver(size);
  ro.observe(canvas);

  /* ---- the clock: full speed when the machine can, fewer pixels when it cannot ---- */
  let raf = 0, last = 0, slow = 0, frames = 0, drawn = 0;
  const loop = (t: number) => {
    raf = requestAnimationFrame(loop);
    if (document.hidden) { last = drawn = 0; return; }
    const dt = last ? (t - last) / 1000 : 0.016;
    last = t;
    frames++;
    if (dt < 0.5) slow = frames > 20 ? slow * 0.95 + dt * 0.05 : dt;
    // First fewer pixels, but never so few that it looks broken; then fewer things; then every second frame.
    if (picture !== 'full' && slow > 0.026 && frames > 90) {
      const sharp = Math.min(1, window.devicePixelRatio || 1) * 0.75;
      if (quality > 1) quality = 1;
      else if (level < 1) level = 1;
      else if (quality > sharp) quality = sharp;
      else if (level < 2) level = 2;
      renderer.setPixelRatio(quality);
      size();
      frames = 0;
    }
    if (level > 1 && t - drawn < 30) return; // about 30 pictures a second
    const gap = drawn ? (t - drawn) / 1000 : 0.016;
    drawn = t;
    step(Math.min(gap, 0.1));
  };
  // reduced motion: settle on the new picture at once, then stand still
  const still = () => { fresh = true; [mine, ...others].forEach((c) => (c.seen = false)); step(0.001); };
  document.fonts?.load('68px Bungee').then(() => { mine.body.setNo(0); mine.body.setNo(mine.no); pits.redraw(); pits.set(s.pits, s.no); others.forEach((c) => { c.no = 0; c.body.setNo(0); c.tagged = ''; c.g.visible = c.tag.visible = c.seen = false; }); if (opts.calm) still(); }, () => {});
  if (!opts.calm && !opts.manual) raf = requestAnimationFrame(loop);

  return {
    set(n) {
      const jump = !shown || (n.world !== undefined && Math.abs(n.world - s.world) > 1);
      Object.assign(s, n);
      if (jump) { // first picture, or another lap: no trip through the worlds between
        shown = true;
        fresh = true;
        slots.forEach(dress);
      }
      paintCar(mine, s.no);
      pits.set(s.pits, s.no);
      if (opts.calm) still();
    },
    surge() {
      if (opts.calm) return;
      surging = 2.3;
      spinning = 0;
      blast = 1;
      gate.g.visible = true;
      gate.s = mine.s + 95;
      stand(gate.g, gate.s);
      gate.mat.color.set(WORLDS[s.world].ui[2]);
    },
    spin() {
      if (!opts.calm) spinning = 1.3;
    },
    focus(x, y) {
      fxT = x;
      fyT = y;
      if (opts.calm) still();
    },
    kmh: () => kmh,
    step,
    destroy() {
      dead = true;
      canvas.removeEventListener('webglcontextlost', onLost);
      cancelAnimationFrame(raf);
      ro.disconnect();
      [mine, ...others].forEach((c) => { c.tag.material.map?.dispose(); });
      trash.reverse().forEach((x) => x.dispose());
    },
  };
}
