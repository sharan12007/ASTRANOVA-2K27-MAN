/* ==================================================================
   LANYARD — hanging 3D ID cards (React Bits Lanyard, vanilla port)
   three.js is bundled from npm (three@0.170.0, same version as before).
   createLanyard(container, options) → { flip(), destroy() }
   options = the component's props, plus onFlip(isBack)
   ================================================================== */
import * as THREE from 'three';

const CARD_SIZES = {portrait:[1.6, 2.25], landscape:[2.25, 1.6]};
const ANCHORS = {left:.27, center:.5, right:.73};
const THICKNESS = .018, BEVEL = .007, JOINTS = 4, NODE_WEIGHT = 1 / .05, MAX_STEP = 1 / 960, ITERATIONS = 2, SAMPLES = 72, FOV = 24;
const STRAP_WIDTH = .36, RING_RADIUS = .095, RING_TUBE = .0135, EYELET_RADIUS = .036, CLAMP_BODY = .15, FACE_WIDTH = 1024;
const FINISHES = {
  glossy:{roughness:.42, metalness:0, clearcoat:1, clearcoatRoughness:.06, foil:0, anisotropy:0},
  matte:{roughness:.85, metalness:0, clearcoat:0, clearcoatRoughness:.6, foil:0, anisotropy:0},
  holographic:{roughness:.3, metalness:0, clearcoat:1, clearcoatRoughness:.04, foil:1, anisotropy:0},
  metallic:{roughness:.36, metalness:.75, clearcoat:.5, clearcoatRoughness:.18, foil:0, anisotropy:.7}
};
const BAND_COLUMNS = [0, .07, .93, 1], BAND_BEND = [-.95, -.28, .28, .95], FLIP_SPIN = 13; // a quick flip

const FOIL_VERTEX_HEAD = `
varying vec2 vFoilUv;
varying vec3 vFoilX;
varying vec3 vFoilY;
`;
const FOIL_VERTEX_BODY = `
vFoilUv = uv;
vFoilX = normalize((modelViewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
vFoilY = normalize((modelViewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
`;
const FOIL_FRAGMENT_HEAD = `
uniform float foilStrength;
uniform float foilAspect;
uniform vec3 foilKey;
uniform vec3 foilFill;
uniform vec3 foilTop;
varying vec2 vFoilUv;
varying vec3 vFoilX;
varying vec3 vFoilY;
float foilHash(vec2 p) { p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float foilBump(float t, float center, float width) { float x = (t - center) / width; return max(0.0, 1.0 - x * x); }
vec3 foilSpectrum(float t) {
  return vec3(foilBump(t, 0.82, 0.32) + 0.4 * foilBump(t, 0.02, 0.12), foilBump(t, 0.5, 0.26), foilBump(t, 0.18, 0.24));
}
vec3 foilGrating(float u, float spacing) {
  vec3 color = vec3(0.0);
  for (int m = 1; m <= 2; m++) { float order = float(m); float t = (spacing * abs(u) / order - 0.38) / 0.32; color += foilSpectrum(t) / order; }
  return color;
}
vec3 foilShard(vec2 p) {
  vec2 base = floor(p); float best = 9.0; float edge = 9.0; vec2 id = base;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 cell = base + vec2(float(i), float(j));
      vec2 site = cell + vec2(foilHash(cell), foilHash(cell + 7.31)) * 0.9 + 0.05;
      float d = length(site - p);
      if (d < best) { edge = best; best = d; id = cell; } else if (d < edge) { edge = d; }
    }
  }
  return vec3(foilHash(id + 3.17), foilHash(id + 11.73), edge - best);
}
`;
const FOIL_FRAGMENT_BODY = `
if (foilStrength > 0.0) {
  vec3 foilView = normalize(vViewPosition);
  vec3 foilNormal = normalize(normal);
  vec2 foilP = vec2(vFoilUv.x, vFoilUv.y * foilAspect);
  vec3 shard = foilShard(foilP * 26.0);
  vec2 ray = foilP - vec2(-1.6, 2.6 * foilAspect);
  float angle = atan(ray.y, ray.x) + (shard.x - 0.5) * 0.16;
  vec3 grating = normalize(vFoilX * cos(angle) + vFoilY * sin(angle));
  float spacing = 1.7 * (0.95 + shard.y * 0.1);
  vec3 rainbow = foilGrating(dot(foilKey + foilView, grating), spacing);
  rainbow += 0.6 * foilGrating(dot(foilTop + foilView, grating), spacing);
  rainbow *= 0.8 + 0.2 * smoothstep(0.0, 0.04, shard.z);
  rainbow = max(rainbow - 0.35 * min(rainbow.r, min(rainbow.g, rainbow.b)), 0.0);
  vec2 grid = foilP * 64.0;
  vec2 cell = floor(grid);
  vec2 jitter = vec2(foilHash(cell + 1.7), foilHash(cell + 9.2));
  float flake = smoothstep(0.32, 0.06, length(fract(grid) - jitter * 0.6 - 0.2)) * step(0.45, foilHash(cell + 4.4));
  vec3 facet = normalize(foilNormal + (vFoilX * (jitter.x - 0.5) + vFoilY * (jitter.y - 0.5)) * 0.8);
  float glint = pow(max(dot(reflect(-foilKey, facet), foilView), 0.0), 28.0);
  glint += 0.7 * pow(max(dot(reflect(-foilTop, facet), foilView), 0.0), 28.0);
  float fine = 1.0 - smoothstep(0.35, 0.9, max(fwidth(grid.x), fwidth(grid.y)));
  vec3 sparkle = flake * glint * fine * (vec3(0.7) + foilGrating(dot(foilKey + foilView, grating) + jitter.x * 0.4, spacing));
  float ink = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  float foil = foilStrength * (0.08 + 0.92 * smoothstep(0.04, 0.7, ink));
  float facing = clamp(dot(foilNormal, foilView), 0.0, 1.0);
  float tint = clamp(dot(rainbow, vec3(0.4)), 0.0, 1.0);
  outgoingLight = outgoingLight * (1.0 - foil * (0.3 + 0.32 * tint)) + (rainbow * 0.62 * (0.4 + 0.6 * facing) + sparkle * 1.6) * foil;
}
`;
const METALS = {silver:{color:'#d9dce2', roughness:.16}, gold:{color:'#e4b965', roughness:.2}, graphite:{color:'#4d4f55', roughness:.28}};

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const parseColor = (value, fallback) => {
  try {
    const ctx = document.createElement('canvas').getContext('2d'); if (!ctx) return fallback;
    ctx.fillStyle = '#000000'; ctx.fillStyle = value; const r = ctx.fillStyle;
    if (r.startsWith('#')){ const n = parseInt(r.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }
    const p = r.match(/[\d.]+/g); if (!p || p.length < 3) return fallback;
    return [p[0] / 255, p[1] / 255, p[2] / 255];
  } catch { return fallback; }
};
const luminance = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
const toCss = (c, a = 1) => `rgba(${Math.round(c[0] * 255)}, ${Math.round(c[1] * 255)}, ${Math.round(c[2] * 255)}, ${a})`;
const seeded = start => { let s = start >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const traceRoundedRect = (path, x, y, w, h, radius) => {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2)), k = r * .4477;
  path.moveTo(x + r, y); path.lineTo(x + w - r, y); path.bezierCurveTo(x + w - k, y, x + w, y + k, x + w, y + r);
  path.lineTo(x + w, y + h - r); path.bezierCurveTo(x + w, y + h - k, x + w - k, y + h, x + w - r, y + h);
  path.lineTo(x + r, y + h); path.bezierCurveTo(x + k, y + h, x, y + h - k, x, y + h - r);
  path.lineTo(x, y + r); path.bezierCurveTo(x, y + k, x + k, y, x + r, y);
};
// accepts a URL or an already-drawn canvas / image
const loadImage = (cache, src) => {
  if (!src) return Promise.resolve(null);
  if (typeof src !== 'string') return Promise.resolve(src);
  if (cache.has(src)) return cache.get(src);
  const p = new Promise(res => { const im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async'; im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  cache.set(src, p); return p;
};
const cardLayout = (orientation, cornerRadius) => {
  const [width, height] = CARD_SIZES[orientation] || CARD_SIZES.portrait;
  const radius = mix(.03, Math.min(width, height) * .2, clamp(cornerRadius, 0, 1));
  const slot = {width:.34, height:.07, y:height / 2 - .13};
  const ringY = height / 2 - .055;
  return {width, height, radius, slot, ringY, hangY:ringY + RING_RADIUS};
};
const buildCardGeometry = L => {
  const {width, height, radius, slot} = L;
  const outline = new THREE.Shape();
  traceRoundedRect(outline, -width / 2 + BEVEL, -height / 2 + BEVEL, width - BEVEL * 2, height - BEVEL * 2, Math.max(radius - BEVEL, .005));
  const hole = new THREE.Path();
  traceRoundedRect(hole, -slot.width / 2 - BEVEL, slot.y - slot.height / 2 - BEVEL, slot.width + BEVEL * 2, slot.height + BEVEL * 2, slot.height / 2 + BEVEL);
  outline.holes.push(hole);
  const body = new THREE.ExtrudeGeometry(outline, {depth:THICKNESS, bevelEnabled:true, bevelThickness:BEVEL, bevelSize:BEVEL, bevelSegments:5, curveSegments:24});
  body.translate(0, 0, -THICKNESS / 2);
  const face = new THREE.ShapeGeometry(outline, 24);
  const pos = face.getAttribute('position'), uv = face.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + width / 2) / width, (pos.getY(i) + height / 2) / height);
  uv.needsUpdate = true;
  return {body, face};
};
const buildClampGeometry = width => {
  const shape = new THREE.Shape(), w = width * 1.16;
  traceRoundedRect(shape, -w / 2 + .014, -CLAMP_BODY / 2 + .014, w - .028, CLAMP_BODY - .028, .024);
  const g = new THREE.ExtrudeGeometry(shape, {depth:.02, bevelEnabled:true, bevelThickness:.014, bevelSize:.014, bevelSegments:6, curveSegments:10});
  g.translate(0, 0, -.01); return g;
};
const buildBandGeometry = count => {
  const columns = BAND_COLUMNS.length, g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * columns * 3), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * columns * 3), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * columns * 2), 2));
  const index = [];
  for (let i = 0; i < count - 1; i++) for (let c = 0; c < columns - 1; c++){ const a = i * columns + c; index.push(a, a + columns, a + 1, a + 1, a + columns, a + columns + 1); }
  g.setIndex(index); return g;
};
const buildEnvironment = renderer => {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(.035, .035, .04);
  const geometry = new THREE.PlaneGeometry(1, 1), mats = [];
  const panel = (k, p, s, rot = 0) => {
    const m = new THREE.MeshBasicMaterial({color:new THREE.Color(k, k, k), side:THREE.DoubleSide}); mats.push(m);
    const mesh = new THREE.Mesh(geometry, m); mesh.position.set(...p); mesh.scale.set(s[0], s[1], 1); mesh.lookAt(0, 0, 0); mesh.rotateZ(rot); scene.add(mesh);
  };
  panel(2.6, [0, 4.5, 8], [9, 4]); panel(6, [-5.5, .5, 7], [.9, 14]); panel(4, [5, -.5, 8], [.6, 14]);
  panel(3.5, [0, -1, 9], [24, .35], Math.PI / 3); panel(2.5, [1, 2.5, 9], [24, .2], Math.PI / 3);
  panel(1.4, [0, 6, -6], [12, 4]); panel(.5, [0, -7, 1], [16, 6]); panel(.9, [8, 0, -2], [4, 10]);
  const pmrem = new THREE.PMREMGenerator(renderer), target = pmrem.fromScene(scene, .035);
  pmrem.dispose(); geometry.dispose(); mats.forEach(m => m.dispose());
  return target;
};
const makeCanvasTexture = (canvas, aniso) => { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; };
const buildGrainTexture = () => {
  const size = 128, canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d'), random = seeded(7);
  const field = Float32Array.from({length:size * size}, () => random());
  const height = (x, y) => { let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += field[((y + j + size) % size) * size + ((x + i + size) % size)]; return s / 9 * 1.6; };
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++){
    const nx = height((x - 1 + size) % size, y) - height((x + 1) % size, y), ny = height(x, (y - 1 + size) % size) - height(x, (y + 1) % size);
    const l = Math.hypot(nx, ny, 1), i = (y * size + x) * 4;
    img.data[i] = (nx / l * .5 + .5) * 255; img.data[i + 1] = (ny / l * .5 + .5) * 255; img.data[i + 2] = (1 / l * .5 + .5) * 255; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 7); return t;
};
const buildWeaveTexture = () => {
  const size = 128, threads = 8, random = seeded(19);
  const fiber = Float32Array.from({length:size * size}, () => random());
  const profile = f => Math.sqrt(Math.max(0, 1 - 4 * f * f));
  const height = (x, y) => {
    const px = ((x % size) + size) % size, py = ((y % size) + size) % size, u = px / size * threads, v = py / size * threads;
    const cu = Math.floor(u), cv = Math.floor(v), fu = u - cu - .5, fv = v - cv - .5, lift = (cu + cv) % 2 === 0;
    const warp = profile(fu) * (.55 + .45 * Math.cos(fv * Math.PI * (lift ? 1 : .6)));
    const weft = profile(fv) * (.55 + .45 * Math.cos(fu * Math.PI * (lift ? .6 : 1)));
    return (lift ? Math.max(warp, weft * .7) : Math.max(weft, warp * .7)) + fiber[py * size + px] * .08;
  };
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++){
    const nx = (height(x - 1, y) - height(x + 1, y)) * 1.6, ny = (height(x, y - 1) - height(x, y + 1)) * 1.6, l = Math.hypot(nx, ny, 1), i = (y * size + x) * 4;
    data[i] = (nx / l * .5 + .5) * 255; data[i + 1] = (ny / l * .5 + .5) * 255; data[i + 2] = (1 / l * .5 + .5) * 255; data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
};
const drawFitted = (ctx, im, w, h, fit) => {
  const s = (fit === 'contain' ? Math.min : Math.max)(w / im.width, h / im.height), iw = im.width * s, ih = im.height * s;
  ctx.drawImage(im, (w - iw) / 2, (h - ih) / 2, iw, ih);
};
const paintFace = (canvas, im, color, fit) => { const ctx = canvas.getContext('2d'); ctx.fillStyle = toCss(color); ctx.fillRect(0, 0, canvas.width, canvas.height); if (im) drawFitted(ctx, im, canvas.width, canvas.height, fit); };
const paintStrap = (canvas, im, color) => {
  const across = 192, along = im ? Math.max(64, Math.round(im.width / im.height * across)) : across * 2;
  canvas.width = across; canvas.height = along;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = toCss(color); ctx.fillRect(0, 0, across, along);
  if (im){ ctx.save(); ctx.translate(across, 0); ctx.rotate(Math.PI / 2); ctx.drawImage(im, 0, 0, along, across); ctx.restore(); return along / across; }
  const ink = luminance(color) > .5 ? [0, 0, 0] : [1, 1, 1];
  ctx.fillStyle = toCss(ink, .05); for (let y = 0; y < along; y += 4) ctx.fillRect(0, y, across, 1);
  ctx.fillStyle = toCss(ink, .2); for (let y = 0; y < along; y += 14){ ctx.fillRect(across * .075, y, 2, 8); ctx.fillRect(across * .925 - 2, y, 2, 8); }
  return along / across;
};

const createSimulation = () => {
  const vecs = () => Array.from({length:JOINTS + 1}, () => new THREE.Vector3());
  return {nodes:vecs(), previous:vecs(), velocities:vecs(), lengths:new Float64Array(JOINTS), impulses:new Float64Array(JOINTS), rest:1, anchor:new THREE.Vector3(),
    body:{position:new THREE.Vector3(), previous:new THREE.Vector3(), velocity:new THREE.Vector3(), quaternion:new THREE.Quaternion(), previousQuaternion:new THREE.Quaternion(),
      angular:new THREE.Vector3(), mass:1, inverseInertia:new THREE.Vector3(1, 1, 1), hang:new THREE.Vector3()},
    grab:null, turn:0, twist:0, twistRaw:0, calm:0};
};
const scratch = {a:new THREE.Vector3(), b:new THREE.Vector3(), c:new THREE.Vector3(), d:new THREE.Vector3(), e:new THREE.Vector3(), f:new THREE.Vector3(), g:new THREE.Vector3(), pin:new THREE.Vector3(), q:new THREE.Quaternion(), r:new THREE.Quaternion()};
const applyInverseInertia = (body, v, out) => {
  scratch.r.copy(body.quaternion).invert(); out.copy(v).applyQuaternion(scratch.r);
  out.set(out.x * body.inverseInertia.x, out.y * body.inverseInertia.y, out.z * body.inverseInertia.z);
  return out.applyQuaternion(body.quaternion);
};
const rotateBody = (q, w) => {
  const {x:qx, y:qy, z:qz, w:qw} = q;
  q.x += .5 * (w.x * qw + w.y * qz - w.z * qy); q.y += .5 * (w.y * qw + w.z * qx - w.x * qz);
  q.z += .5 * (w.z * qw + w.x * qy - w.y * qx); q.w += .5 * (-w.x * qx - w.y * qy - w.z * qz); q.normalize();
};
const bodyWeight = (body, r, n) => { const rn = scratch.c.crossVectors(r, n); return 1 / body.mass + rn.dot(applyInverseInertia(body, rn, scratch.d)); };
const pushBody = (body, r, imp) => { body.position.addScaledVector(imp, 1 / body.mass); rotateBody(body.quaternion, applyInverseInertia(body, scratch.e.crossVectors(r, imp), scratch.f)); };
const solveSegment = (sim, i, h, ph) => {
  const {nodes, body} = sim, a = nodes[i], wa = i === 0 ? 0 : NODE_WEIGHT, last = i === JOINTS - 1, r = scratch.g;
  let b = nodes[i + 1];
  if (last){ r.copy(body.hang).applyQuaternion(body.quaternion); b = scratch.b.copy(body.position).add(r); }
  const delta = scratch.a.subVectors(b, a), length = delta.length(), stretch = length - sim.rest;
  if (stretch <= 0 || length < 1e-9) return;
  const n = delta.divideScalar(length), wb = last ? bodyWeight(body, r, n) : NODE_WEIGHT;
  const rate = (length - sim.lengths[i]) / h;
  const tension = ph.hold * Math.tanh(ph.stiffness * stretch / ph.hold) + ph.spring * stretch + ph.bandDamping * Math.max(0, rate);
  const room = tension * h * h - sim.impulses[i]; if (room <= 0) return;
  const lambda = Math.min(stretch / (wa + wb), room);
  sim.impulses[i] += lambda;
  if (wa) a.addScaledVector(n, lambda * wa);
  if (last) pushBody(body, r, n.multiplyScalar(-lambda)); else b.addScaledVector(n, -lambda * wb);
};
const solvePin = (body, grab, target) => {
  const r = scratch.g.copy(grab.local).applyQuaternion(body.quaternion);
  const delta = scratch.a.copy(target).sub(body.position).sub(r), d = delta.length(); if (d < 1e-9) return;
  const n = delta.divideScalar(d); pushBody(body, r, n.multiplyScalar(d / bodyWeight(body, r, n)));
};
// The intro starts the card already hanging, tilted a little, so it settles in about a second and
// the photo is in view at once (a card swinging in from the side was cut off by its box).
const INTRO_TILT = .5;
const placeHanging = (sim, L, intro) => {
  const {nodes, previous, velocities, body, anchor} = sim;
  nodes[0].copy(anchor);
  const tilt = intro ? INTRO_TILT : 0;
  for (let i = 1; i <= JOINTS; i++){ nodes[i].copy(nodes[i - 1]); nodes[i].x += sim.rest * Math.sin(tilt); nodes[i].y -= sim.rest * Math.cos(tilt); }
  body.quaternion.identity();
  if (intro) body.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), tilt);
  body.hang.set(0, L.hangY, 0);
  body.position.copy(nodes[JOINTS]).sub(scratch.a.copy(body.hang).applyQuaternion(body.quaternion));
  body.previous.copy(body.position); body.previousQuaternion.copy(body.quaternion); body.velocity.set(0, 0, 0); body.angular.set(0, 0, 0);
  for (let i = 0; i <= JOINTS; i++){ previous[i].copy(nodes[i]); velocities[i].set(0, 0, 0); }
  sim.lengths.fill(sim.rest); sim.turn = 0; sim.twist = 0; sim.twistRaw = 0; sim.calm = 0;
};
const configureSimulation = (sim, L, length) => {
  sim.rest = length / JOINTS;
  const {width, height} = L, b = sim.body, t = THICKNESS + BEVEL * 2;
  b.mass = 1; b.inverseInertia.set(12 / (height * height + t * t), 12 / (width * width + t * t), 12 / (width * width + height * height));
  b.hang.set(0, L.hangY, 0);
};
const stepSimulation = (sim, dt, ph, time) => {
  const steps = Math.max(1, Math.ceil(dt / MAX_STEP - 1e-6)), h = dt / steps;
  const {nodes, previous, velocities, body} = sim;
  const windX = ph.breeze * (Math.sin(time * .53) * .7 + Math.sin(time * 1.31 + 1.7) * .3) * 3, windZ = ph.breeze * Math.sin(time * .37 + .6) * 2;
  const grab = sim.grab, pin = scratch.pin;
  const nodeDrag = Math.exp(-ph.nodeDrag * h), linearDrag = Math.exp(-ph.linearDrag * h), angularDrag = Math.exp(-ph.angularDrag * h);
  for (let s = 0; s < steps; s++){
    for (let i = 1; i < JOINTS; i++){ const v = velocities[i]; v.y -= ph.gravity * h; v.x += windX * h; v.z += windZ * h; previous[i].copy(nodes[i]); nodes[i].addScaledVector(v, h); }
    body.previous.copy(body.position); body.previousQuaternion.copy(body.quaternion);
    const q = body.quaternion;
    if (grab){
      const turn = scratch.q.copy(grab.rotation).multiply(scratch.r.copy(q).invert());
      if (turn.w < 0) turn.set(-turn.x, -turn.y, -turn.z, -turn.w);
      const torque = scratch.a.set(turn.x, turn.y, turn.z).multiplyScalar(2 * ph.grip);
      torque.addScaledVector(body.angular, -ph.gripDamping);
      body.angular.addScaledVector(applyInverseInertia(body, torque, scratch.b), h);
    }
    const up = scratch.a.set(0, 1, 0).applyQuaternion(q);
    const front = scratch.b.set(-up.x * up.z, -up.y * up.z, 1 - up.z * up.z);
    if (front.lengthSq() > 1e-3){
      const facing = scratch.d.set(0, 0, 1).applyQuaternion(q);
      const raw = Math.atan2(scratch.e.crossVectors(front, facing).dot(up), front.dot(facing));
      let turned = raw - sim.twistRaw;
      if (turned > Math.PI) turned -= Math.PI * 2; else if (turned < -Math.PI) turned += Math.PI * 2;
      sim.twist += turned; sim.twistRaw = raw;
    }
    if (!grab){ const spin = body.angular.dot(up); body.angular.addScaledVector(up, (ph.twist * (sim.turn - sim.twist) - ph.twistDamping * spin) * h); }
    body.velocity.y -= ph.gravity * h; body.velocity.x += windX * .35 * h; body.velocity.z += windZ * .35 * h;
    body.position.addScaledVector(body.velocity, h);
    rotateBody(body.quaternion, scratch.f.copy(body.angular).multiplyScalar(h));
    sim.impulses.fill(0);
    if (grab) pin.lerpVectors(grab.from, grab.target, (s + 1) / steps);
    for (let it = 0; it < ITERATIONS; it++){ for (let i = 0; i < JOINTS; i++) solveSegment(sim, i, h, ph); if (grab) solvePin(body, grab, pin); }
    for (let i = 1; i < JOINTS; i++){ const v = velocities[i].subVectors(nodes[i], previous[i]).divideScalar(h).multiplyScalar(nodeDrag); v.multiplyScalar(1 / (1 + ph.nodeAir * v.length() * h)); }
    body.velocity.subVectors(body.position, body.previous).divideScalar(h);
    const dq = scratch.q.copy(body.previousQuaternion).invert().premultiply(body.quaternion);
    body.angular.set(dq.x, dq.y, dq.z).multiplyScalar(2 / h * (dq.w < 0 ? -1 : 1));
    const normal = scratch.a.set(0, 0, 1).applyQuaternion(body.quaternion), across = body.velocity.dot(normal);
    const along = scratch.b.copy(body.velocity).addScaledVector(normal, -across);
    along.multiplyScalar(1 / (1 + ph.air * along.length() * h));
    body.velocity.copy(along).addScaledVector(normal, across / (1 + ph.broadside * Math.abs(across) * h)).multiplyScalar(linearDrag);
    body.angular.multiplyScalar(angularDrag / (1 + ph.spinAir * body.angular.length() * h));
    if (body.velocity.lengthSq() > 3600) body.velocity.setLength(60);
    if (body.angular.lengthSq() > 1600) body.angular.setLength(40);
    nodes[JOINTS].copy(body.hang).applyQuaternion(body.quaternion).add(body.position);
    for (let i = 0; i < JOINTS; i++) sim.lengths[i] = nodes[i].distanceTo(nodes[i + 1]);
  }
  if (grab) grab.from.copy(grab.target);
  let energy = body.velocity.lengthSq() + body.angular.lengthSq() * .3;
  for (let i = 1; i < JOINTS; i++) energy += velocities[i].lengthSq() * .05;
  sim.calm = energy < 2e-4 ? sim.calm + dt : 0;
};

// One WebGL context draws every card. Each card used to own a renderer, so every card that scrolled in
// built its own context, environment map and shaders (a long freeze each time, worst on phones).
// Now shaders, the environment and the grain/weave maps are made once; each card renders into the
// shared context and the frame is handed to the card's own canvas (a zero-copy bitmap where supported).
let shared;
const getShared = () => {
  if (shared !== undefined) return shared;
  shared = null;
  try {
    const offscreen = typeof OffscreenCanvas !== 'undefined' && typeof ImageBitmapRenderingContext !== 'undefined';
    const glCanvas = offscreen ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
    const renderer = new THREE.WebGLRenderer({canvas:glCanvas, antialias:true, alpha:true, powerPreference:'high-performance'});
    renderer.setPixelRatio(1); renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1;
    shared = {renderer, glCanvas, bitmap:offscreen, w:0, h:0, environment:buildEnvironment(renderer), grain:buildGrainTexture(), weave:buildWeaveTexture(),
      anisotropy:Math.min(8, renderer.capabilities.getMaxAnisotropy()), ticks:new Set(), raf:0, prev:0, slow:0, scale:1};
    // One animation loop drives every moving card. If frames keep coming slowly (a weak GPU), the cards
    // render at a slightly lower resolution, never below 1 pixel per CSS pixel.
    shared.loop = now => {
      const S = shared; S.raf = 0;
      const gap = now - S.prev; S.prev = now;
      if (gap > 24 && gap < 250) S.slow++; else if (gap <= 20 && S.slow > 0) S.slow--;
      if (S.slow > 40 && S.scale > .6){ S.scale -= .2; S.slow = 0; }
      S.ticks.forEach(t => t(now));
      if (S.ticks.size) S.raf = requestAnimationFrame(S.loop);
    };
  } catch { shared = null; }
  return shared;
};

export function createLanyard(container, opts = {}){
  const s = Object.assign({imageFit:'cover', cardColor:'#ffffff', orientation:'portrait', finish:'glossy', cornerRadius:.3, size:.6, anchor:'center', strapLength:.5,
    strapColor:'#111111', strapWidth:.65, metal:'silver', gravity:1, damping:.5, elasticity:.5, breeze:.5, interactive:true, intro:true}, opts);
  const S = getShared(); if (!S) return null;
  const {renderer, anisotropy, grain, weave} = S;
  const canvas = document.createElement('canvas'); canvas.className = 'lanyard-canvas'; canvas.setAttribute('aria-hidden', 'true');
  const out = S.bitmap ? canvas.getContext('bitmaprenderer') : canvas.getContext('2d');
  if (!out) return null;
  container.appendChild(canvas);
  let ratio = 1;

  const scene = new THREE.Scene();
  scene.environment = S.environment.texture;
  const camera = new THREE.PerspectiveCamera(FOV, 1, .1, 200);
  const keyLight = new THREE.DirectionalLight(0xffffff, 1.6); keyLight.position.set(-2.5, 4, 6);
  const fillLight = new THREE.DirectionalLight(0xffffff, .35); fillLight.position.set(3, -1, 4);
  const rimLight = new THREE.DirectionalLight(0x4ef0b4, .6); rimLight.position.set(4, 2, -3); // mint rim so the cards match the site
  scene.add(keyLight, fillLight, rimLight);

  const imageCache = new Map(), images = {front:null, back:null, strap:null};
  const frontCanvas = document.createElement('canvas'), backCanvas = document.createElement('canvas'), strapCanvas = document.createElement('canvas');
  const frontTexture = makeCanvasTexture(frontCanvas, anisotropy), backTexture = makeCanvasTexture(backCanvas, anisotropy), strapTexture = makeCanvasTexture(strapCanvas, anisotropy);
  strapTexture.wrapS = THREE.ClampToEdgeWrapping; strapTexture.wrapT = THREE.RepeatWrapping;
  const foilUniforms = {foilStrength:{value:0}, foilAspect:{value:1.4}, foilKey:{value:new THREE.Vector3()}, foilFill:{value:new THREE.Vector3()}, foilTop:{value:new THREE.Vector3()}};
  const injectFoil = sh => {
    Object.assign(sh.uniforms, foilUniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${FOIL_VERTEX_HEAD}`).replace('#include <project_vertex>', `#include <project_vertex>\n${FOIL_VERTEX_BODY}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${FOIL_FRAGMENT_HEAD}`).replace('#include <opaque_fragment>', `${FOIL_FRAGMENT_BODY}\n#include <opaque_fragment>`);
  };
  const frontMaterial = new THREE.MeshPhysicalMaterial({map:frontTexture, normalMap:grain, normalScale:new THREE.Vector2(.06, .06)});
  const backMaterial = new THREE.MeshPhysicalMaterial({map:backTexture, normalMap:grain, normalScale:new THREE.Vector2(.06, .06)});
  frontMaterial.onBeforeCompile = injectFoil; backMaterial.onBeforeCompile = injectFoil;
  const edgeMaterial = new THREE.MeshPhysicalMaterial(), metalMaterial = new THREE.MeshStandardMaterial({metalness:1});
  const bandMaterial = new THREE.MeshPhysicalMaterial({map:strapTexture, normalMap:weave, normalScale:new THREE.Vector2(.7, .7), roughness:.68, sheen:1, sheenRoughness:.42, sheenColor:new THREE.Color(.32, .32, .34), side:THREE.DoubleSide});

  const cardGroup = new THREE.Group();
  const bodyMesh = new THREE.Mesh(undefined, edgeMaterial), frontMesh = new THREE.Mesh(undefined, frontMaterial), backMesh = new THREE.Mesh(undefined, backMaterial);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(RING_RADIUS, RING_TUBE, 18, 72), metalMaterial); ring.rotation.y = Math.PI / 2 - .7;
  cardGroup.add(bodyMesh, frontMesh, backMesh, ring); scene.add(cardGroup);
  const bandGeometry = buildBandGeometry(SAMPLES), band = new THREE.Mesh(bandGeometry, bandMaterial); band.frustumCulled = false; scene.add(band);
  const clampGroup = new THREE.Group(), clampMesh = new THREE.Mesh(buildClampGeometry(STRAP_WIDTH), metalMaterial);
  clampMesh.position.y = EYELET_RADIUS + CLAMP_BODY / 2 - .004;
  const eyelet = new THREE.Mesh(new THREE.TorusGeometry(EYELET_RADIUS, .0105, 14, 40), metalMaterial);
  clampGroup.add(clampMesh, eyelet); scene.add(clampGroup);

  const sim = createSimulation(), controls = [], mouth = new THREE.Vector3(), tuck = new THREE.Vector3();
  const curve = new THREE.CatmullRomCurve3(controls, false, 'centripetal');
  const view = {width:1, height:1};
  let layout = cardLayout('portrait', .3), applied = {}, strapScale = STRAP_WIDTH, tileRatio = 2;
  let running = false, last = performance.now(), time = 0, visible = true, alive = true, placed = false, hovering = false, press = null;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const paintFaces = () => {
    const color = parseColor(s.cardColor, [1, 1, 1]), w = FACE_WIDTH, h = Math.round(FACE_WIDTH * layout.height / layout.width);
    if (frontCanvas.width !== w || frontCanvas.height !== h){ frontCanvas.width = backCanvas.width = w; frontCanvas.height = backCanvas.height = h; frontTexture.dispose(); backTexture.dispose(); }
    const ready = im => im instanceof HTMLCanvasElement && im.width === w && im.height === h; // the crew faces are drawn at exactly this size
    if (ready(images.front)) frontTexture.image = images.front; else { frontTexture.image = frontCanvas; paintFace(frontCanvas, images.front, color, s.imageFit); }
    const bk = images.back || images.front;
    if (ready(bk)) backTexture.image = bk; else { backTexture.image = backCanvas; paintFace(backCanvas, bk, color, s.imageFit); }
    frontTexture.needsUpdate = backTexture.needsUpdate = true; start();
  };
  const repaintStrap = () => {
    tileRatio = paintStrap(strapCanvas, images.strap, parseColor(s.strapColor, [.07, .07, .07]));
    weave.repeat.set(2, 2 * tileRatio); strapTexture.dispose(); strapTexture.needsUpdate = true; start();
  };
  const frameView = () => {
    const aspect = view.width / view.height;
    let vh = layout.height / clamp(s.size, .15, .9);
    const minW = layout.width / .72; if (vh * aspect < minW) vh = minW / aspect;
    const vw = vh * aspect;
    camera.aspect = aspect; camera.position.set(0, 0, vh / 2 / Math.tan(FOV * Math.PI / 360)); camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    foilUniforms.foilKey.value.set(-2.5, 4, 6).normalize().transformDirection(camera.matrixWorldInverse);
    foilUniforms.foilFill.value.set(3, -1, 4).normalize().transformDirection(camera.matrixWorldInverse);
    foilUniforms.foilTop.value.set(.5, 4.5, 8).normalize().transformDirection(camera.matrixWorldInverse);
    const ax = ((ANCHORS[s.anchor] ?? .5) - .5) * vw, ay = vh / 2 + .2;
    const cardTop = vh / 2 - vh * mix(.12, .42, clamp(s.strapLength, 0, 1)), hangTop = cardTop + (layout.hangY - layout.height / 2);
    sim.anchor.set(ax, ay, 0); configureSimulation(sim, layout, ay - hangTop);
    sim.nodes[0].copy(sim.anchor); sim.previous[0].copy(sim.anchor);
  };
  const apply = () => {
    const layoutKey = `${s.orientation}|${s.cornerRadius}`;
    if (layoutKey !== applied.layoutKey){
      layout = cardLayout(s.orientation, s.cornerRadius);
      const g = buildCardGeometry(layout);
      bodyMesh.geometry.dispose(); frontMesh.geometry.dispose(); backMesh.geometry.dispose();
      bodyMesh.geometry = g.body; frontMesh.geometry = g.face; backMesh.geometry = g.face.clone();
      frontMesh.position.z = THICKNESS / 2 + BEVEL + .0006; backMesh.rotation.y = Math.PI; backMesh.position.z = -(THICKNESS / 2 + BEVEL + .0006);
      ring.position.set(0, layout.ringY, 0); applied.framingKey = '';
    }
    const framingKey = `${layoutKey}|${s.size}|${s.anchor}|${s.strapLength}|${view.width}|${view.height}`;
    if (framingKey !== applied.framingKey){
      frameView();
      if (!placed){ placeHanging(sim, layout, s.intro && !reducedMotion); placed = true; }
      else if (layoutKey !== applied.layoutKey) placeHanging(sim, layout, false);
    }
    if (!applied.imageKey){
      Promise.all([loadImage(imageCache, s.frontImage), loadImage(imageCache, s.backImage), loadImage(imageCache, s.strapImage)]).then(([f, b, st]) => {
        if (!alive) return; images.front = f; images.back = b; images.strap = st; paintFaces(); repaintStrap();
      });
    }
    const faceKey = `${layoutKey}|${s.cardColor}|${s.imageFit}`;
    if (faceKey !== applied.faceKey) paintFaces();
    if (s.strapColor !== applied.strapColor) repaintStrap();
    const fin = FINISHES[s.finish] || FINISHES.glossy, card = parseColor(s.cardColor, [1, 1, 1]);
    [frontMaterial, backMaterial].forEach(m => { m.roughness = fin.roughness; m.metalness = fin.metalness; m.clearcoat = fin.clearcoat; m.clearcoatRoughness = fin.clearcoatRoughness; m.anisotropy = fin.anisotropy; });
    foilUniforms.foilStrength.value = fin.foil; foilUniforms.foilAspect.value = layout.height / layout.width;
    edgeMaterial.color.setRGB(card[0] * .92, card[1] * .92, card[2] * .92, THREE.SRGBColorSpace);
    edgeMaterial.roughness = Math.min(fin.roughness, .35); edgeMaterial.metalness = fin.metalness; edgeMaterial.clearcoat = 1; edgeMaterial.clearcoatRoughness = .08;
    const ml = METALS[s.metal] || METALS.silver; metalMaterial.color.set(ml.color); metalMaterial.roughness = ml.roughness;
    strapScale = STRAP_WIDTH * clamp(s.strapWidth, .4, 2);
    if (strapScale !== applied.strapScale){ clampMesh.geometry.dispose(); clampMesh.geometry = buildClampGeometry(strapScale); }
    canvas.style.touchAction = s.interactive ? 'pan-y' : 'auto';
    applied = {layoutKey, framingKey, imageKey:'loaded', faceKey, strapColor:s.strapColor, strapScale};
    start();
  };

  const points = Array.from({length:SAMPLES}, () => new THREE.Vector3()), sides = Array.from({length:SAMPLES}, () => new THREE.Vector3());
  const bends = BAND_BEND.map(a => [Math.cos(a), Math.sin(a)]);
  const work = {tangent:new THREE.Vector3(), toCamera:new THREE.Vector3(), basis:new THREE.Matrix4(), up:new THREE.Vector3(), across:new THREE.Vector3(), facing:new THREE.Vector3(), end:new THREE.Vector3()};
  const updateBand = () => {
    const hang = sim.nodes[JOINTS], reach = EYELET_RADIUS + CLAMP_BODY + .05;
    let guide = JOINTS - 1;
    while (guide > 0 && sim.nodes[guide].distanceTo(hang) < reach * 1.1) guide--;
    const axis = work.up.subVectors(sim.nodes[guide], hang);
    if (axis.lengthSq() < 1e-8) axis.set(0, 1, 0).applyQuaternion(sim.body.quaternion);
    axis.normalize();
    mouth.copy(hang).addScaledVector(axis, reach); tuck.copy(hang).addScaledVector(axis, EYELET_RADIUS + CLAMP_BODY * .35);
    controls.length = 0; for (let i = 0; i <= guide; i++) controls.push(sim.nodes[i]); controls.push(mouth, tuck);
    curve.updateArcLengths();
    for (let i = 0; i < SAMPLES; i++) curve.getPointAt(i / (SAMPLES - 1), points[i]);
    const length = curve.getLength(), held = 1 - mouth.distanceTo(tuck) / Math.max(length, .001);
    const position = bandGeometry.getAttribute('position'), normal = bandGeometry.getAttribute('normal'), uv = bandGeometry.getAttribute('uv');
    const columns = BAND_COLUMNS.length, restLength = sim.rest * JOINTS, repeats = restLength / (strapScale * tileRatio);
    const width = strapScale / Math.pow(Math.max(1, length / Math.max(restLength, .001)), .35);
    const {tangent, toCamera, across, facing} = work;
    for (let i = 0; i < SAMPLES; i++){
      tangent.subVectors(points[Math.min(SAMPLES - 1, i + 1)], points[Math.max(0, i - 1)]);
      if (tangent.lengthSq() < 1e-12) tangent.set(0, -1, 0);
      tangent.normalize();
      toCamera.subVectors(camera.position, points[i]).normalize();
      const side = sides[i].crossVectors(toCamera, tangent);
      if (side.lengthSq() < 1e-10) side.copy(i > 0 ? sides[i - 1] : scratch.a.set(1, 0, 0));
      side.normalize(); if (i > 0 && side.dot(sides[i - 1]) < 0) side.negate();
      const angle = -sim.twist * Math.pow(Math.min(1, i / (SAMPLES - 1) / held), 1.3);
      facing.crossVectors(tangent, side);
      across.copy(side).multiplyScalar(Math.cos(angle)).addScaledVector(facing, Math.sin(angle));
      facing.crossVectors(tangent, across);
      const p = points[i], v = (1 - i / (SAMPLES - 1)) * repeats;
      for (let c = 0; c < columns; c++){
        const k = i * columns + c, off = (BAND_COLUMNS[c] - .5) * width, [bc, bs] = bends[c];
        position.setXYZ(k, p.x + across.x * off, p.y + across.y * off, p.z + across.z * off);
        normal.setXYZ(k, facing.x * bc + across.x * bs, facing.y * bc + across.y * bs, facing.z * bc + across.z * bs);
        uv.setXY(k, BAND_COLUMNS[c], v);
      }
    }
    work.end.copy(across);
    position.needsUpdate = normal.needsUpdate = uv.needsUpdate = true;
    across.copy(work.end).addScaledVector(axis, -work.end.dot(axis)).normalize();
    facing.crossVectors(across, axis).normalize();
    work.basis.makeBasis(across, axis, facing);
    clampGroup.quaternion.setFromRotationMatrix(work.basis); clampGroup.position.copy(hang);
  };
  const render = () => { cardGroup.position.copy(sim.body.position); cardGroup.quaternion.copy(sim.body.quaternion); updateBand();
    const r = Math.max(Math.min(ratio, 1), ratio * S.scale);
    const w = Math.max(1, Math.round(view.width * r)), h = Math.max(1, Math.round(view.height * r));
    if (S.w !== w || S.h !== h){ renderer.setSize(w, h, false); S.w = w; S.h = h; }
    renderer.render(scene, camera);
    if (S.bitmap) out.transferFromImageBitmap(S.glCanvas.transferToImageBitmap());
    else { if (canvas.width !== w || canvas.height !== h){ canvas.width = w; canvas.height = h; } else out.clearRect(0, 0, w, h); out.drawImage(S.glCanvas, 0, 0); }
  };
  const physics = () => {
    const gravity = 40 * clamp(s.gravity, 0, 3), weight = Math.max(gravity, 20), springy = clamp(s.elasticity, 0, 1), settle = clamp(s.damping, 0, 1);
    return {gravity, hold:weight * mix(2.2, 5.5, springy), stiffness:weight * 10 * JOINTS, spring:weight * mix(.1, .4, springy) * JOINTS, bandDamping:weight * mix(.3, .08, springy) * JOINTS,
      linearDrag:.25 * Math.pow(16, settle), angularDrag:.5 * Math.pow(12, settle), air:.15, broadside:.5, spinAir:.03, nodeDrag:2, nodeAir:.2,
      twist:30, twistDamping:3, grip:40, gripDamping:6, breeze:reducedMotion ? 0 : clamp(s.breeze, 0, 1)};
  };
  const tick = now => {
    if (!alive){ S.ticks.delete(tick); running = false; return; }
    const dt = Math.min(1 / 12, Math.max(1 / 240, (now - last) / 1000)); last = now; time += dt;
    const ph = physics(); stepSimulation(sim, dt, ph, time);
    const b = sim.body;
    if (!Number.isFinite(b.position.x + b.position.y + b.position.z + b.quaternion.w)){ sim.grab = null; placeHanging(sim, layout, false); }
    render();
    const resting = sim.calm > 1.2 && !sim.grab && ph.breeze === 0;
    if (!visible || resting){ S.ticks.delete(tick); running = false; }
  };
  function start(){
    if (running || !visible || !alive) return;
    running = true; sim.calm = 0; last = performance.now(); S.ticks.add(tick);
    if (!S.raf){ S.prev = last; S.raf = requestAnimationFrame(S.loop); }
  }

  const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
  const toPointer = e => { const r = canvas.getBoundingClientRect(); pointer.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); raycaster.setFromCamera(pointer, camera); };
  const pickCard = () => { cardGroup.updateMatrixWorld(); return raycaster.intersectObjects([bodyMesh, frontMesh, backMesh], false)[0] || null; };
  const setCursor = v => { if (canvas.style.cursor !== v) canvas.style.cursor = v; };
  const flip = point => {
    const body = sim.body, up = scratch.a.set(0, 1, 0).applyQuaternion(body.quaternion);
    let dir = sim.turn > 0 ? -1 : 1;
    if (sim.turn === 0){ const away = scratch.c.subVectors(point, camera.position).normalize(); dir = scratch.b.subVectors(point, body.position).cross(away).dot(up) < 0 ? -1 : 1; }
    sim.turn = sim.turn === 0 ? Math.PI * dir : 0;
    body.angular.addScaledVector(up, FLIP_SPIN * dir);
    s.onFlip && s.onFlip(sim.turn !== 0);
  };
  const onDown = e => {
    if (!s.interactive || e.button > 0) return;
    toPointer(e); const hit = pickCard(); if (!hit) return;
    sim.grab = {local:hit.point.clone().sub(sim.body.position).applyQuaternion(sim.body.quaternion.clone().invert()), rotation:sim.body.quaternion.clone(), reach:hit.distance, from:hit.point.clone(), target:hit.point.clone()};
    press = {x:e.clientX, y:e.clientY, time:performance.now(), point:hit.point.clone()};
    canvas.setPointerCapture?.(e.pointerId); setCursor('grabbing'); e.preventDefault(); start();
  };
  const onMove = e => {
    if (!s.interactive) return;
    toPointer(e);
    if (sim.grab){ if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6) press = null; raycaster.ray.at(sim.grab.reach, sim.grab.target); start(); return; }
    if (e.pointerType === 'touch') return;
    hovering = !!pickCard(); setCursor(hovering ? 'grab' : '');
  };
  const onUp = e => {
    if (!sim.grab) return;
    sim.grab = null;
    if (press && e.type === 'pointerup' && performance.now() - press.time < 450) flip(press.point);
    press = null; canvas.releasePointerCapture?.(e.pointerId);
    setCursor(hovering && e.pointerType !== 'touch' ? 'grab' : ''); start();
  };
  const onTouchStart = e => { if (!s.interactive || e.touches.length !== 1) return; toPointer(e.touches[0]); if (pickCard()) e.preventDefault(); };
  canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointercancel', onUp); canvas.addEventListener('lostpointercapture', onUp);
  canvas.addEventListener('touchstart', onTouchStart, {passive:false});

  const resize = () => {
    view.width = Math.max(1, container.clientWidth); view.height = Math.max(1, container.clientHeight);
    ratio = Math.min(devicePixelRatio || 1, 2);
    apply(); render();
  };
  const ro = new ResizeObserver(resize); ro.observe(container);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) start(); }); io.observe(container);
  const onVis = () => { if (!document.hidden) start(); };
  document.addEventListener('visibilitychange', onVis);
  resize();

  return {
    flip(){ flip(sim.body.position.clone().add(new THREE.Vector3(.3, 0, 0))); start(); },
    destroy(){
      alive = false; S.ticks.delete(tick); running = false; ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', onVis);
      [bodyMesh, frontMesh, backMesh, ring, clampMesh, eyelet, band].forEach(m => m.geometry?.dispose());
      [frontMaterial, backMaterial, edgeMaterial, metalMaterial, bandMaterial].forEach(m => m.dispose());
      [frontTexture, backTexture, strapTexture].forEach(t => t.dispose()); // the shared context, environment, grain and weave stay for the next card
      canvas.remove();
    }
  };
}
