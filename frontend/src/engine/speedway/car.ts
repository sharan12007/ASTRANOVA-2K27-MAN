/**
 * The race car. Every team drives the same model in its own paint and pattern, in three levels of detail.
 *
 * Model: "Car Concept" by Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH, CC BY 4.0
 * (github.com/KhronosGroup/glTF-Sample-Assets), from a public domain model by Unity Fan. Changed here: logos and
 * small inner parts left out, parts merged, simplified and packed into car.json, new materials.
 * The licence asks for this credit; it is also on the entry page.
 */
import * as THREE from 'three';
import data from './car.json';
import { livery } from './worlds';

type Part = keyof typeof data.parts;
const PARTS: Part[] = ['paint', 'trim', 'dark', 'glass', 'chrome', 'light'];
const SIZE = 1.36; // metres of the model to units of the road
const RADIUS = 0.384 * SIZE; // of a wheel
// A screen shows a wheel only 60 times a second. Turned further than half a spoke between two pictures it seems to
// stand still or run backwards, so the spokes never turn faster than this, and at speed they melt into a disc.
const MOST_TURN = 0.42;

const bytes = (t: string) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));

/** [part][level of detail]; the three levels share their points. */
function unpack() {
  const out = {} as Record<Part, THREE.BufferGeometry[]>;
  (Object.keys(data.parts) as Part[]).forEach((k) => {
    const d = data.parts[k];
    const q = new Uint16Array(bytes(d.p).buffer);
    const p = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) p[i] = (d.lo[i % 3] + (q[i] / 65535) * (d.hi[i % 3] - d.lo[i % 3])) * SIZE;
    const pos = new THREE.BufferAttribute(p, 3);
    const nor = new THREE.BufferAttribute(new Int8Array(bytes(d.n).buffer), 3, true);
    const col = new THREE.BufferAttribute(bytes(d.c), 3, true);
    // colours are packed with a gamma of 2.2, to keep the dark ones apart
    const lin = new Float32Array(col.count * 3);
    for (let i = 0; i < lin.length; i++) lin[i] = Math.pow((col.array as Uint8Array)[i] / 255, 2.2);
    const c = new THREE.BufferAttribute(lin, 3);
    out[k] = d.i.map((t) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', pos);
      g.setAttribute('normal', nor);
      g.setAttribute('color', c);
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(t).buffer), 1));
      return g;
    });
  });
  return out;
}

function draw(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** White number with a dark edge, for the roof (it has to stand out from any paint), and a plate for the tail. */
const roofNumber = (no: number) => draw(256, 256, (g) => {
  g.translate(128, 136);
  g.font = `${no > 99 ? 104 : no > 9 ? 150 : 180}px Bungee, "Arial Black", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 26;
  g.strokeStyle = '#0b0b10';
  g.strokeText(String(no), 0, 0);
  g.fillStyle = '#fff';
  g.fillText(String(no), 0, 0);
});
const plate = (no: number) => draw(256, 96, (g) => {
  g.fillStyle = '#f4f4f1';
  g.beginPath();
  g.roundRect(2, 2, 252, 92, 14);
  g.fill();
  g.strokeStyle = '#111';
  g.lineWidth = 5;
  g.stroke();
  g.fillStyle = '#111';
  g.font = '66px Bungee, "Arial Black", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(no).padStart(2, '0'), 128, 52);
});

export interface CarBody {
  g: THREE.Group;
  setNo(no: number): void;
  /** the paint of the patrol car, for good */
  patrol(): void;
  /** 0 close, 1 on the road ahead, 2 far away */
  detail(level: 0 | 1 | 2): void;
  /** the wheels turn by this much road, in this many seconds */
  roll(by: number, dt: number): void;
  steer(angle: number): void;
  brake(on: boolean): void;
  dispose(): void;
}

type Shader = THREE.WebGLProgramParametersWithUniforms;
/** The pattern of a team over its paint, from where a point is on the car: x across, y up, −z the nose. */
const PATTERN = `
  uniform vec3 paintA, paintB; uniform float pattern; varying vec3 onCar;
  float cut(float v){ float e = fwidth(v) + .001; return smoothstep(-e, e, v); }
  vec3 liveryAt(vec3 p){
    float k = 0.;
    if (pattern < .5) k = cut(.24 - abs(abs(p.x) - .46));
    else if (pattern < 1.5) k = cut(p.z * .75 + p.x * 1.3);
    else if (pattern < 2.5) {
      vec2 q = vec2(p.z, abs(p.x) > 1.22 ? p.y : p.x) / .46;
      vec2 f = abs(fract(q * .5) - .5) * 2. - .5, w = fwidth(q) + .001;
      vec2 s = clamp(f / w, -1., 1.);
      k = .5 - .5 * s.x * s.y;
    }
    else if (pattern < 3.5) k = cut(.27 - abs(fract(p.z / 1.5 + .1) - .5));
    else if (pattern < 4.5) k = cut(.86 - p.y);
    else k = cut(1.05 - abs(p.z + .1)); // the patrol car: dark doors
    return mix(paintA, paintB, k);
  }`;

export function carFactory(bent: <M extends THREE.Material>(m: M, more?: (sh: Shader) => void) => M) {
  const geo = unpack();
  const std = (o: THREE.MeshStandardMaterialParameters) => bent(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }));
  const trim = std({ color: '#111216', metalness: 0.55, roughness: 0.24 });
  const dark = std({ metalness: 0.1, roughness: 0.62, side: THREE.DoubleSide });
  const chrome = std({ metalness: 1, roughness: 0.06 });
  const rim = std({ metalness: 0.85, roughness: 0.27 });
  const tyre = std({ metalness: 0, roughness: 0.88 });
  const caliper = std({ metalness: 0.15, roughness: 0.42 });
  const glass = bent(new THREE.MeshStandardMaterial({ color: '#07090d', metalness: 0.2, roughness: 0.04, transparent: true, opacity: 0.72, envMapIntensity: 1.5, side: THREE.DoubleSide }));
  const lights = [0, 1].map((on) => bent(new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color().setScalar(on ? 2.4 : 1.15) })));
  const shadowT = draw(128, 256, (g) => {
    g.filter = 'blur(13px)';
    g.fillStyle = 'rgba(0,0,0,.95)';
    g.beginPath();
    g.roundRect(26, 26, 76, 204, 22);
    g.fill();
  });
  const shade = bent(new THREE.MeshBasicMaterial({ map: shadowT, transparent: true, opacity: 0.8, depthWrite: false }));
  // spokes at speed: what the eye sees of them, with a few soft streaks
  const blurT = draw(128, 128, (g) => {
    g.translate(64, 64);
    const c = g.createRadialGradient(0, 0, 0, 0, 0, 64);
    for (const [at, v, a] of [[0, 70, 1], [0.13, 78, 1], [0.24, 150, 1], [0.36, 138, 0.96], [0.6, 108, 0.9], [0.88, 96, 0.88], [0.95, 150, 0.92], [1, 150, 0]]) c.addColorStop(at, `rgba(${v},${v + 2},${v + 8},${a})`);
    g.fillStyle = c;
    g.beginPath();
    g.arc(0, 0, 64, 0, 7);
    g.fill();
    const k = g.createConicGradient(0, 0, 0);
    for (let i = 0; i <= 10; i++) k.addColorStop(i / 10, i % 2 ? 'rgba(255,255,255,.13)' : 'rgba(0,0,0,.18)');
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = k;
    g.fillRect(-64, -64, 128, 128);
  });
  const blurG = new THREE.CircleGeometry(0.292 * SIZE, 32);
  blurG.rotateY(-Math.PI / 2);
  blurG.translate(-0.128 * SIZE, 0, 0);
  const shadowG = new THREE.PlaneGeometry(4.5, 8.1);
  shadowG.rotateX(-Math.PI / 2);
  const roofG = new THREE.PlaneGeometry(0.95, 0.95);
  const plateG = new THREE.PlaneGeometry(0.72, 0.27);
  const shared: { dispose(): void }[] = [...Object.values(geo).flat(), trim, dark, chrome, rim, tyre, caliper, glass, blurT, blurG, ...lights, shadowT, shade, shadowG, roofG, plateG];
  const mats = { trim, dark, chrome, glass, light: lights[0] } as Partial<Record<Part, THREE.Material>>;

  function make(): CarBody {
    const g = new THREE.Group();
    const look = { paintA: { value: new THREE.Color() }, paintB: { value: new THREE.Color() }, pattern: { value: 0 } };
    const paint = bent(new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.32, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.03 }), (sh) => {
      Object.assign(sh.uniforms, look);
      sh.vertexShader = 'varying vec3 onCar;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nonCar = position;');
      sh.fragmentShader = PATTERN + '\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= liveryAt(onCar);');
    });
    const add = (ge: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D = g) => {
      const x = new THREE.Mesh(ge, m);
      x.frustumCulled = false;
      to.add(x);
      return x;
    };
    const swap: [THREE.Mesh, Part][] = PARTS.map((k) => [add(geo[k][1], mats[k] || paint), k]);
    const blur = bent(new THREE.MeshStandardMaterial({ map: blurT, transparent: true, opacity: 0, depthWrite: false, metalness: 0.5, roughness: 0.4 }));
    blur.visible = false;
    let turning = 0;
    const wheels = Object.entries(data.wheels).map(([name, at]) => {
      const hub = new THREE.Group(), w = new THREE.Group();
      hub.position.set(at[0] * SIZE, at[1] * SIZE, at[2] * SIZE);
      hub.add(w);
      g.add(hub);
      const flip = at[0] * data.wheels.WheelFrontL[0] < 0; // the other side: the same wheel, turned round
      const inner = new THREE.Group();
      if (flip) inner.rotation.y = Math.PI;
      w.add(inner);
      swap.push([add(geo.rim[1], rim, inner), 'rim'], [add(geo.tyre[1], tyre, inner), 'tyre']);
      add(blurG, blur, inner);
      // the brake steers with the wheel but does not turn with it, and sits behind the axle on both sides
      const brake = add(geo.caliper[1], caliper, hub);
      if (flip) brake.scale.x = -1;
      swap.push([brake, 'caliper']);
      return { hub, w, front: name.startsWith('WheelFront') };
    });
    const sh = add(shadowG, shade);
    sh.position.y = 0.05;
    sh.renderOrder = -1;
    const roofM = bent(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    const plateM = bent(new THREE.MeshBasicMaterial({ transparent: true }));
    const roof = add(roofG, roofM);
    const tail = add(plateG, plateM);
    const lamp = swap.find((x) => x[1] === 'light')![0];
    let no = 0, lod = 1;
    return {
      g,
      setNo(n) {
        if (n === no) return;
        no = n;
        if (!n) return;
        const l = livery(n);
        look.paintA.value.set(l.a).multiplyScalar(0.95);
        look.paintB.value.set(l.b).multiplyScalar(0.95);
        look.pattern.value = l.pattern;
        roofM.map?.dispose();
        plateM.map?.dispose();
        roofM.map = roofNumber(n);
        plateM.map = plate(n);
        roofM.needsUpdate = plateM.needsUpdate = true;
        roof.rotation.set(-Math.PI / 2 + 0.02, 0, 0);
        roof.position.set(0, 1.15 * SIZE + 0.012, 0.08 * SIZE);
        tail.position.set(0, 0.62 * SIZE, 1.96 * SIZE);
      },
      patrol() {
        look.paintA.value.set('#f2f4f8');
        look.paintB.value.set('#0d1220');
        look.pattern.value = 5;
        plateM.map = draw(256, 96, (x) => { x.fillStyle = '#f4f4f1'; x.fillRect(0, 0, 256, 96); x.fillStyle = '#1a2a8a'; x.font = '46px "Arial Black", sans-serif'; x.textAlign = 'center'; x.fillText('PATROL', 128, 64); });
        roof.visible = false;
        tail.position.set(0, 0.62 * SIZE, 1.96 * SIZE);
      },
      detail(l) {
        if (l === lod) return;
        lod = l;
        swap.forEach(([m, k]) => (m.geometry = geo[k][l]));
      },
      roll(by, dt) {
        const turn = by / RADIUS;
        turning += (Math.abs(turn) / Math.max(dt, 0.004) - turning) * Math.min(1, dt * 12);
        blur.opacity = THREE.MathUtils.smoothstep(turning, 14, 44) * 0.92;
        blur.visible = blur.opacity > 0.02;
        const seen = Math.sign(turn) * Math.min(Math.abs(turn), MOST_TURN);
        wheels.forEach((w) => { w.w.rotation.x = (w.w.rotation.x - seen) % (Math.PI * 2); });
      },
      steer: (a) => wheels.forEach((w) => { if (w.front) w.hub.rotation.y = a; }),
      brake: (on) => { lamp.material = lights[on ? 1 : 0]; },
      dispose() { paint.dispose(); blur.dispose(); roofM.map?.dispose(); plateM.map?.dispose(); roofM.dispose(); plateM.dispose(); },
    };
  }
  return { make, dispose: () => shared.forEach((x) => x.dispose()) };
}

/** What the paint mirrors: the sky of a world, its sun, a dark road, and two long lamps for a clean edge. */
export function mirrorOf(pm: THREE.PMREMGenerator, sky: THREE.Color[]) {
  const s = new THREE.Scene();
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { a: { value: sky[0] }, b: { value: sky[1] }, sun: { value: sky[2] }, g: { value: sky[6] } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 a, b, sun, g;
      void main(){
        vec3 n = normalize(d);
        vec3 up = mix(b * 1.1, mix(a, vec3(dot(a, vec3(.33))), .35) * .75, smoothstep(0., .75, n.y));
        vec3 c = mix(g * .35, up, smoothstep(-.03, .03, n.y));
        for (int i = 0; i < 3; i++) { float t = float(i) * 2.0944 - .35; c += sun * 5. * smoothstep(.955, .985, dot(n, normalize(vec3(-sin(t), .22, -cos(t))))); }
        float lamp = smoothstep(.10, .06, abs(abs(n.x) - .42)) * smoothstep(.72, .82, n.y);
        c += vec3(1.) * 3.2 * lamp;
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), m);
  s.add(ball);
  const t = pm.fromScene(s, 0.012, 0.1, 50);
  ball.geometry.dispose();
  m.dispose();
  return t;
}
