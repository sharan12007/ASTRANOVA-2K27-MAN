/**
 * CRT Warp: the green TV-static WebGL background behind the "Player briefing" section.
 * (React Bits "CRTWarp", ported to plain JavaScript.) Click the background to change the channel.
 */
import { $ } from '../shared/dom';

export function createCRTWarp(container, opts = {}){
  const o = Object.assign({
    color:'#c755f7', backgroundColor:'#120f17', lightMode:false, speed:.5, variation:0, waveAmplitude:.3, waveFrequency:2.5,
    levels:3, columns:80, persistence:.4, curvature:.25, corners:0, scanlineStrength:.6, scanlineFrequency:200, mask:'aperture',
    maskStrength:.3, bloom:1.5, bloomRadius:1, rgbShift:.003, noise:.1, flicker:.15, interference:.2, vignette:.3, brightness:1,
    intro:true, mouseReact:true, mouseStrength:.5, changeOnClick:true, dpr:2, fps:60, paused:false, ignore:null, onChannel:null
  }, opts);
  const MASKS = {none:0, aperture:1, shadow:2, slot:3}, CELL_ASPECT = .56, INTRO_SECONDS = 1.6, FLIP_SECONDS = .8, TAU = Math.PI * 2;
  const VERTEX = `#version 300 es
in vec2 aPosition;
void main(){ gl_Position = vec4(aPosition, 0.0, 1.0); }`;
  const CONTENT = `#version 300 es
precision highp float;
uniform vec2 uGrid; uniform float uTime; uniform float uAmplitude; uniform float uFrequency; uniform float uLevels;
uniform float uDecay; uniform float uReveal; uniform float uRise; uniform vec4 uSeed; uniform sampler2D uPrevious;
out vec4 outColor;
float field(vec2 uv, float t) {
  uv = (uv - 0.5) * uFrequency + 0.5;
  float f = 0.0;
  f += 0.7 * sin(0.5 * uv.x + t / 5.0 + uSeed.x);
  f += 3.0 * sin(1.6 * uv.y + t / 5.0 + uSeed.y);
  f += sin(10.0 * (uv.y * sin(t / 2.0 + uSeed.z) + uv.x * cos(t / 5.0)) + t / 2.0);
  float cx = uv.x + 0.5 * sin(t / 2.0 + uSeed.w);
  float cy = uv.y + 0.5 * cos(t / 4.0 + uSeed.x * 0.7);
  f += 0.4 * sin(sqrt(100.0 * cx * cx + 100.0 * cy * cy + 1.0) + t);
  f += 0.9 * sin(sqrt(75.0 * cx * cx + 25.0 * cy * cy + 1.0) + t);
  f -= 1.4 * sin(sqrt(256.0 * cx * cx + 25.0 * cy * cy + 1.0) + t);
  f += 0.3 * sin(0.5 * uv.y + uv.x + sin(t));
  return f;
}
void main() {
  vec2 cell = floor(gl_FragCoord.xy);
  vec2 uv = (cell + 0.5) / uGrid;
  float s = (0.5 + 0.499 * sin(field(uv, uTime) * uAmplitude)) * mix(1.0 / uLevels, 1.0, uReveal);
  float level = floor(s * uLevels) / max(uLevels - 1.0, 1.0);
  float previous = texelFetch(uPrevious, ivec2(cell), 0).r;
  float lifted = min(level, previous + uRise);
  outColor = vec4(max(lifted, previous * uDecay - 0.004), level, 0.0, 1.0);
}`;
  const GLOW = `#version 300 es
precision highp float;
uniform sampler2D uContent; uniform vec2 uSize; out vec4 outColor;
void main() { float v = texture(uContent, gl_FragCoord.xy / uSize).r; outColor = vec4(v * v, 0.0, 0.0, 1.0); }`;
  const BLUR = `#version 300 es
precision highp float;
uniform sampler2D uSource; uniform vec2 uSize; uniform vec2 uDirection; uniform float uSigma; out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  float stride = max(uSigma * 0.55, 0.5);
  float total = 0.0; float sum = 0.0;
  for (int i = -7; i <= 7; i++) {
    float x = float(i) * stride;
    float w = exp(-0.5 * x * x / (uSigma * uSigma));
    sum += texture(uSource, uv + uDirection * x / uSize).r * w;
    total += w;
  }
  outColor = vec4(sum / total, 0.0, 0.0, 1.0);
}`;
  const DISPLAY = `#version 300 es
precision highp float;
uniform sampler2D uContent; uniform sampler2D uGlow; uniform vec2 uGrid; uniform vec2 uResolution; uniform float uPixel;
uniform float uTime; uniform vec3 uColor; uniform vec3 uBackground; uniform float uOpaque; uniform float uLight; uniform float uLines;
uniform float uScanline; uniform float uCurve; uniform float uCorners; uniform int uMaskType; uniform float uMask; uniform float uBloom;
uniform float uBrightness; uniform float uNoise; uniform float uFlicker; uniform float uInterference; uniform float uVignette;
uniform float uShift; uniform float uWarm; uniform float uFocus; uniform float uStatic; uniform float uRoll; uniform float uTear;
uniform float uGain; uniform vec4 uMagnet; uniform float uPurity;
out vec4 outColor;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 curve(vec2 uv) {
  if (uCurve <= 0.0) return uv;
  vec2 p = (uv - 0.5) * 2.0;
  float corner = uCurve / sqrt(max(uCurve * uCurve - 2.0, 0.001));
  p = uCurve * p / sqrt(max(uCurve * uCurve - dot(p, p), 0.001));
  p /= corner;
  return p * 0.5 + 0.5;
}
float lineValue(float x, float y) {
  if (x < 0.0 || x > 1.0 || y < 0.0 || y > 1.0) return 0.0;
  float cx = x * uGrid.x - 0.5;
  float c0 = floor(cx);
  int row = int(clamp(floor(y * uGrid.y), 0.0, uGrid.y - 1.0));
  float a = texelFetch(uContent, ivec2(int(clamp(c0, 0.0, uGrid.x - 1.0)), row), 0).r;
  float b = texelFetch(uContent, ivec2(int(clamp(c0 + 1.0, 0.0, uGrid.x - 1.0)), row), 0).r;
  float soft = mix(0.5, 0.14, uFocus);
  return pow(mix(a, b, smoothstep(0.5 - soft, 0.5 + soft, cx - c0)), 1.25);
}
float beam(vec2 uv) {
  float ly = uv.y * uLines - 0.5;
  float r0 = floor(ly);
  float f = ly - r0;
  float a = lineValue(uv.x, (r0 + 0.5) / uLines);
  float b = lineValue(uv.x, (r0 + 1.5) / uLines);
  float nearest = f < 0.5 ? a : b;
  float sa = mix(0.16, 0.34, sqrt(a));
  float sb = mix(0.16, 0.34, sqrt(b));
  float lit = a * exp(-0.5 * f * f / (sa * sa)) + b * exp(-0.5 * (1.0 - f) * (1.0 - f) / (sb * sb));
  return mix(nearest, lit * 1.18, uScanline * mix(0.3, 1.0, uFocus));
}
vec3 maskAt(vec2 px) {
  if (uMaskType == 0 || uMask <= 0.0) return vec3(1.0);
  float size = max(1.0, floor(uPixel + 0.5));
  vec2 q = floor(px / size);
  float low = 1.0 - uMask;
  vec3 m = vec3(low);
  float column = q.x;
  if (uMaskType == 2) column += mod(floor(q.y / 2.0), 2.0) * 1.5;
  int stripe = int(mod(floor(column), 3.0));
  if (stripe == 0) m.r = 1.0; else if (stripe == 1) m.g = 1.0; else m.b = 1.0;
  if (uMaskType == 2 && mod(q.y, 2.0) > 0.5) m *= mix(1.0, 0.72, uMask);
  if (uMaskType == 3) { float slot = mod(q.y + mod(floor(q.x / 3.0), 2.0) * 2.0, 4.0); if (slot < 1.0) m *= mix(1.0, 0.45, uMask); }
  return m / sqrt((1.0 + 2.0 * low) / 3.0);
}
vec3 phosphor(vec3 cov) {
  float peak = max(max(uColor.r, uColor.g), max(uColor.b, 0.001));
  vec3 weight = 1.0 - uColor / peak;
  return uColor * cov * pow(max(cov, vec3(0.0001)), 0.7 * weight);
}
void main() {
  vec2 frag = gl_FragCoord.xy / uResolution;
  float aspect = uResolution.x / uResolution.y;
  vec2 uv = curve(frag);
  float shape = 1.0;
  if (uCorners > 0.0) {
    float margin = uCorners * 0.035;
    float radius = uCorners * 0.1;
    vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
    vec2 box = (0.5 - margin) * vec2(aspect, 1.0);
    vec2 q = abs(p) - box + radius;
    float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
    float aa = max(fwidth(sd), 0.0005);
    shape = (1.0 - smoothstep(-aa, aa, sd)) * mix(1.0, smoothstep(0.0, 0.06, -sd), 0.35);
    uv = (uv - 0.5) / (1.0 - 2.0 * margin) + 0.5;
  }
  float rolling = step(0.0001, abs(uRoll));
  uv.y += uRoll;
  float wrapped = fract(uv.y);
  uv.y = mix(uv.y, wrapped, rolling);
  float offset = fract(uRoll);
  float reach = smoothstep(0.0, 0.08, min(offset, 1.0 - offset));
  float blank = mix(1.0, smoothstep(0.0, 0.05, wrapped) * smoothstep(1.0, 0.95, wrapped), rolling * reach);
  float line = floor(uv.y * uLines);
  float tick = floor(uTime * 30.0);
  uv.x += uTear * (sin(uv.y * 21.0 + uTime * 37.0) * 0.6 + hash(vec2(line, tick)) - 0.5) * 0.05;
  uv.x += uInterference * 0.003 * (hash(vec2(line * 0.37, floor(uTime * 24.0))) - 0.5);
  vec2 dp = (frag - uMagnet.xy) * vec2(aspect, 1.0);
  float fall = exp(-dot(dp, dp) / max(uMagnet.w * uMagnet.w, 0.0001));
  vec2 swirl = vec2(-dp.y, dp.x) / vec2(aspect, 1.0) * fall * uMagnet.z * 0.5;
  vec3 spread = mix(vec3(0.85), vec3(1.0, 0.6, 0.2), uPurity);
  vec3 level = vec3(
    beam(uv + swirl * spread.r + vec2(uShift, 0.0)),
    beam(uv + swirl * spread.g),
    beam(uv + swirl * spread.b - vec2(uShift, 0.0))
  );
  float turn = uTime * 0.35;
  vec2 axis = vec2(cos(turn), sin(turn));
  float lobe = dot(dp, axis) / max(uMagnet.w, 0.0001);
  float side = dot(dp, vec2(-axis.y, axis.x)) / max(uMagnet.w, 0.0001);
  vec3 purity = vec3(lobe, -0.35 * lobe + 0.6 * side, -lobe);
  level *= 1.0 + uPurity * fall * uMagnet.z * 0.9 * purity;
  float glow = texture(uGlow, uv).r * uBloom;
  float hum = 1.0 - uInterference * 0.24 * smoothstep(0.2, 1.0, 0.5 + 0.5 * sin((frag.y - uTime * 0.09) * 6.2831853));
  float flick = 1.0 + uFlicker * 0.1 * (hash(vec2(floor(uTime * 60.0), 7.3)) - 0.5);
  float grain = hash(gl_FragCoord.xy + fract(uTime) * 173.0) - 0.5;
  vec2 v = frag - 0.5;
  float vignette = mix(1.0, smoothstep(0.0, 1.0, clamp(1.0 - dot(v, v) * 2.0, 0.0, 1.0)), uVignette);
  float gain = uBrightness * hum * flick * vignette * blank * uGain * uWarm;
  float noise = hash(floor(gl_FragCoord.xy / (uPixel * 1.5)) + fract(uTime * 13.7) * 91.0);
  level = mix(level, vec3(noise * noise * 1.15), uStatic);
  level *= gain * (1.0 + grain * uNoise * 2.0);
  level *= maskAt(gl_FragCoord.xy);
  glow *= gain * shape * (1.0 + 0.6 * (1.0 - uFocus));
  level *= shape;
  vec3 color; float alpha;
  if (uLight < 0.5) {
    vec3 cov = clamp(level, 0.0, 1.0);
    vec3 light = phosphor(cov) + uColor * glow * 0.5 * (1.0 - cov);
    vec3 excess = max(level - 1.1, 0.0);
    light += (1.0 - light) * (1.0 - exp(-excess * 0.6));
    light = clamp(light, 0.0, 1.0);
    color = uBackground + light * (1.0 - uBackground);
    alpha = max(max(light.r, light.g), light.b);
    if (uOpaque < 0.5) color = light;
  } else {
    vec3 cov = clamp(level * 0.86, 0.0, 0.88);
    cov += clamp(glow * 0.12, 0.0, 0.2) * (1.0 - cov);
    color = mix(uBackground, uColor, cov);
    alpha = max(max(cov.r, cov.g), cov.b);
    if (uOpaque < 0.5) color = uColor * cov;
  }
  outColor = uOpaque > 0.5 ? vec4(color, 1.0) : vec4(color, alpha);
}`;
  const clampN = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = t => t * t * (3 - 2 * t);
  const easeInOut = t => (t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  const probe = document.createElement('canvas').getContext('2d');
  const parseColor = (value, fallback) => {
    if (value === 'transparent') return null;
    if (!probe) return fallback;
    probe.fillStyle = '#000000'; probe.fillStyle = value;
    const text = probe.fillStyle;
    if (text.startsWith('#')){ const hex = parseInt(text.slice(1), 16); return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255]; }
    const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/.exec(text);
    if (!m) return fallback;
    if (m[4] !== undefined && Number(m[4]) === 0) return null;
    return [m[1] / 255, m[2] / 255, m[3] / 255];
  };
  const seedFor = ch => {
    const f = v => (v - Math.floor(v)) * TAU;
    return ch === 0 ? [0, 0, 0, 0] : [f(Math.sin(ch * 12.9898 + 1.7) * 43758.5453), f(Math.sin(ch * 78.233 + 4.1) * 24634.6345), f(Math.sin(ch * 37.719 + 2.9) * 17431.7731), f(Math.sin(ch * 91.113 + .3) * 31337.1337)];
  };
  const introAt = t => {
    if (t >= INTRO_SECONDS) return [1, 1, 1];
    return [smooth(clampN(t / INTRO_SECONDS, 0, 1)), smooth(clampN(t / .6, 0, 1)), smooth(clampN((t - .15) / (INTRO_SECONDS - .15), 0, 1))];
  };
  const prefersReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const s = {
    ink:parseColor(o.color, [.78, .33, .97]) || [.78, .33, .97], paper:parseColor(o.backgroundColor, [.07, .06, .09]),
    lightMode:o.lightMode, speed:o.speed, variation:o.variation,
    amplitude:Math.max(0, o.waveAmplitude) / .28, frequency:Math.max(.01, o.waveFrequency) / 2.2,
    levels:clampN(Math.round(o.levels), 2, 12), columns:clampN(Math.round(o.columns), 8, 400), persistence:clampN(o.persistence, 0, .98),
    curve:o.curvature > .001 ? 1.1 + .42 / o.curvature : 0, corners:clampN(o.corners, 0, 1), scanline:clampN(o.scanlineStrength, 0, 1),
    lines:clampN(o.scanlineFrequency, 20, 1200), mask:MASKS[o.mask] ?? 0, maskStrength:clampN(o.maskStrength, 0, 1),
    bloom:Math.max(0, o.bloom), bloomRadius:Math.max(.05, o.bloomRadius), rgbShift:o.rgbShift, noise:Math.max(0, o.noise),
    flicker:Math.max(0, o.flicker), interference:Math.max(0, o.interference), vignette:clampN(o.vignette, 0, 1), brightness:Math.max(0, o.brightness),
    intro:o.intro, mouseReact:o.mouseReact, mouseStrength:Math.max(0, o.mouseStrength), changeOnClick:o.changeOnClick,
    dpr:Math.max(.5, o.dpr), fps:Math.max(1, o.fps), paused:o.paused
  };

  const canvas = document.createElement('canvas'); canvas.className = 'crt-warp-canvas'; container.appendChild(canvas);
  const gl = canvas.getContext('webgl2', {alpha:true, antialias:false, depth:false, stencil:false, premultipliedAlpha:true, powerPreference:'high-performance'});
  if (!gl){ canvas.remove(); return null; }
  const compile = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)){ gl.deleteShader(sh); return null; } return sh; };
  const program = (frag, names) => {
    const v = compile(gl.VERTEX_SHADER, VERTEX), f = compile(gl.FRAGMENT_SHADER, frag);
    if (!v || !f) return null;
    const p = gl.createProgram(); gl.attachShader(p, v); gl.attachShader(p, f); gl.bindAttribLocation(p, 0, 'aPosition'); gl.linkProgram(p);
    gl.deleteShader(v); gl.deleteShader(f);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)){ gl.deleteProgram(p); return null; }
    const uniforms = {}; names.forEach(n => uniforms[n] = gl.getUniformLocation(p, n));
    return {program:p, uniforms};
  };
  const target = (w, h) => {
    const texture = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const framebuffer = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    return {texture, framebuffer, width:w, height:h};
  };
  const drop = t => { if (t){ gl.deleteTexture(t.texture); gl.deleteFramebuffer(t.framebuffer); } };

  const content = program(CONTENT, ['uGrid','uTime','uAmplitude','uFrequency','uLevels','uDecay','uReveal','uRise','uSeed','uPrevious']);
  const glowSrc = program(GLOW, ['uContent','uSize']);
  const blur = program(BLUR, ['uSource','uSize','uDirection','uSigma']);
  const display = program(DISPLAY, ['uContent','uGlow','uGrid','uResolution','uPixel','uTime','uColor','uBackground','uOpaque','uLight','uLines','uScanline','uCurve','uCorners','uMaskType','uMask','uBloom','uBrightness','uNoise','uFlicker','uInterference','uVignette','uShift','uWarm','uFocus','uStatic','uRoll','uTear','uGain','uMagnet','uPurity']);
  if (!content || !glowSrc || !blur || !display){ canvas.remove(); return null; }

  gl.bindVertexArray(gl.createVertexArray());
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const st = {width:1, height:1, pixel:1, grid:[0, 0], cells:[null, null], glows:[null, null], flip:0, time:0, clock:0, last:0, raf:0,
    visible:false, introAt:-1, flipAt:-1, flipped:true, channel:0, pointer:[.5, .5], magnet:[.5, .5, 0, 0, 0], magnetGoal:0, lost:false, quiet:0};

  const ensureTargets = () => {
    const cols = s.columns, rows = clampN(Math.round(cols * CELL_ASPECT * st.height / Math.max(st.width, 1)), 4, 300);
    if (cols !== st.grid[0] || rows !== st.grid[1]){ st.cells.forEach(drop); st.cells = [target(cols, rows), target(cols, rows)]; st.grid = [cols, rows]; }
    const gw = Math.max(1, Math.round(st.width / 4)), gh = Math.max(1, Math.round(st.height / 4)), g0 = st.glows[0];
    if (!g0 || g0.width !== gw || g0.height !== gh){ st.glows.forEach(drop); st.glows = [target(gw, gh), target(gw, gh)]; }
  };
  const resize = () => {
    const ratio = Math.min(devicePixelRatio || 1, s.dpr);
    const w = Math.max(1, Math.round(container.clientWidth * ratio)), h = Math.max(1, Math.round(container.clientHeight * ratio));
    st.pixel = ratio;
    if (w === st.width && h === st.height) return;
    st.quiet = 0; st.width = w; st.height = h; canvas.width = w; canvas.height = h;
  };
  const draw = (t, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.framebuffer : null); gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const bindTex = (unit, tex, loc) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(loc, unit); };

  const render = (dt, reduced) => {
    ensureTargets();
    const [cols, rows] = st.grid, seed = seedFor(s.variation + st.channel);
    const ic = st.introAt < 0 ? 0 : st.clock - st.introAt;
    const [reveal, warm, focus] = s.intro && !reduced ? introAt(ic) : [1, 1, 1];
    const prev = st.cells[st.flip], next = st.cells[1 - st.flip], [gA, gB] = st.glows;
    gl.useProgram(content.program); const cu = content.uniforms;
    gl.uniform2f(cu.uGrid, cols, rows); gl.uniform1f(cu.uTime, st.time); gl.uniform1f(cu.uAmplitude, s.amplitude);
    gl.uniform1f(cu.uFrequency, s.frequency); gl.uniform1f(cu.uLevels, s.levels);
    gl.uniform1f(cu.uDecay, reduced ? 0 : s.persistence ** (dt * 60)); gl.uniform1f(cu.uReveal, reveal);
    gl.uniform1f(cu.uRise, reveal < 1 ? dt / .22 : 1); gl.uniform4f(cu.uSeed, seed[0], seed[1], seed[2], seed[3]);
    bindTex(0, prev.texture, cu.uPrevious); draw(next, cols, rows); st.flip = 1 - st.flip;

    gl.useProgram(glowSrc.program); gl.uniform2f(glowSrc.uniforms.uSize, gA.width, gA.height);
    bindTex(0, next.texture, glowSrc.uniforms.uContent); draw(gA, gA.width, gA.height);
    gl.useProgram(blur.program);
    gl.uniform2f(blur.uniforms.uSize, gA.width, gA.height); gl.uniform1f(blur.uniforms.uSigma, Math.max(.6, gA.height / 48 * s.bloomRadius));
    gl.uniform2f(blur.uniforms.uDirection, 1, 0); bindTex(0, gA.texture, blur.uniforms.uSource); draw(gB, gB.width, gB.height);
    gl.uniform2f(blur.uniforms.uDirection, 0, 1); bindTex(0, gB.texture, blur.uniforms.uSource); draw(gA, gA.width, gA.height);

    let roll = 0, tear = 0, stat = 0, gain = 1;
    if (st.flipAt >= 0){
      const t = st.clock - st.flipAt;
      if (!st.flipped && t >= .22){ st.flipped = true; st.channel += 1; o.onChannel && o.onChannel(st.channel); }
      if (t >= FLIP_SECONDS) st.flipAt = -1;
      else {
        const p = t / FLIP_SECONDS;
        roll = easeInOut(p); tear = Math.sin(Math.PI * clampN(t / .5, 0, 1)) * .6;
        stat = Math.sin(Math.PI * clampN(t / .55, 0, 1)) * .75; gain = 1 - .3 * Math.sin(Math.PI * p);
      }
    }
    gl.useProgram(display.program); const u = display.uniforms;
    bindTex(0, next.texture, u.uContent); bindTex(1, gA.texture, u.uGlow);
    gl.uniform2f(u.uGrid, cols, rows); gl.uniform2f(u.uResolution, st.width, st.height); gl.uniform1f(u.uPixel, st.pixel);
    gl.uniform1f(u.uTime, reduced ? 0 : st.clock); gl.uniform3f(u.uColor, s.ink[0], s.ink[1], s.ink[2]);
    const pc = s.paper || [0, 0, 0]; gl.uniform3f(u.uBackground, pc[0], pc[1], pc[2]);
    gl.uniform1f(u.uOpaque, s.paper ? 1 : 0); gl.uniform1f(u.uLight, s.lightMode ? 1 : 0); gl.uniform1f(u.uLines, s.lines);
    gl.uniform1f(u.uScanline, s.scanline); gl.uniform1f(u.uCurve, s.curve); gl.uniform1f(u.uCorners, s.corners);
    gl.uniform1i(u.uMaskType, s.mask); gl.uniform1f(u.uMask, s.maskStrength); gl.uniform1f(u.uBloom, s.bloom);
    gl.uniform1f(u.uBrightness, s.brightness); gl.uniform1f(u.uNoise, s.noise); gl.uniform1f(u.uFlicker, reduced ? 0 : s.flicker);
    gl.uniform1f(u.uInterference, s.interference); gl.uniform1f(u.uVignette, s.vignette); gl.uniform1f(u.uShift, s.rgbShift);
    gl.uniform1f(u.uWarm, warm); gl.uniform1f(u.uFocus, focus); gl.uniform1f(u.uStatic, stat); gl.uniform1f(u.uRoll, roll);
    gl.uniform1f(u.uTear, tear); gl.uniform1f(u.uGain, gain);
    gl.uniform4f(u.uMagnet, st.magnet[0], 1 - st.magnet[1], st.magnet[4] * s.mouseStrength * 2, .24);
    gl.uniform1f(u.uPurity, s.mask > 0 ? 1 : 0);
    draw(null, st.width, st.height);
  };

  const tick = now => {
    st.raf = requestAnimationFrame(tick);
    if (!st.visible || document.hidden || st.lost){ st.last = now; return; }
    if (st.last && now - st.last < 1000 / s.fps - 1) return;
    const dt = st.last ? Math.min((now - st.last) / 1000, .1) : 1 / 60;
    st.last = now;
    const reduced = prefersReduced();
    st.clock += dt;
    if (st.introAt < 0) st.introAt = st.clock;
    if (!s.paused && !reduced) st.time += dt * s.speed;
    const m = st.magnet, omega = TAU / .3;
    for (let i = 0; i < 2; i++){ const acc = -omega * omega * (m[i] - st.pointer[i]) - 2 * omega * m[2 + i]; m[2 + i] += acc * dt; m[i] += m[2 + i] * dt; }
    const goal = s.mouseReact && !reduced ? st.magnetGoal : 0;
    m[4] += (goal - m[4]) * (1 - Math.exp(-dt / .18));
    const still = s.paused || reduced;
    const settling = Math.abs(m[4] - goal) > .002 || (m[4] > .002 && (Math.abs(m[2]) + Math.abs(m[3]) > .0005 || Math.abs(m[0] - st.pointer[0]) > .0005));
    const transient = st.flipAt >= 0 || (s.intro && !reduced && st.clock - st.introAt < INTRO_SECONDS) || settling;
    if (transient || !still) st.quiet = 0; else st.quiet += 1;
    if (st.quiet > 90) return;
    resize(); render(dt, reduced);
  };
  const local = e => {
    const r = container.getBoundingClientRect();
    return {x:(e.clientX - r.left) / Math.max(r.width, 1), y:(e.clientY - r.top) / Math.max(r.height, 1),
      inside:e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom};
  };
  const onMove = e => {
    const p = local(e);
    if (p.inside){
      if (st.magnetGoal === 0 && st.magnet[4] < .02){ st.magnet[0] = p.x; st.magnet[1] = p.y; st.magnet[2] = 0; st.magnet[3] = 0; }
      st.pointer = [p.x, p.y];
    }
    st.magnetGoal = p.inside ? 1 : 0;
  };
  addEventListener('pointermove', onMove, {passive:true});
  const onLeave = () => st.magnetGoal = 0;
  document.documentElement.addEventListener('pointerleave', onLeave);
  const onDown = e => {
    if (!s.changeOnClick || e.button !== 0) return;
    if (e.target instanceof Element && e.target.closest('a, button, input, textarea, select, label, [role="button"]' + (o.ignore ? ', ' + o.ignore : ''))) return;
    if (!local(e).inside) return;
    if (prefersReduced()){ st.channel += 1; return; }
    if (st.flipAt >= 0) return;
    st.flipAt = st.clock; st.flipped = false;
  };
  addEventListener('pointerdown', onDown);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); st.lost = true; });
  const visIO = new IntersectionObserver(es => st.visible = es.some(x => x.isIntersecting)); visIO.observe(container);
  const sizeRO = new ResizeObserver(() => st.quiet = 0); sizeRO.observe(container);
  resize();
  st.raf = requestAnimationFrame(tick);
  // Added for React: undo everything above when the component unmounts.
  st.destroy = () => {
    cancelAnimationFrame(st.raf);
    removeEventListener('pointermove', onMove);
    removeEventListener('pointerdown', onDown);
    document.documentElement.removeEventListener('pointerleave', onLeave);
    visIO.disconnect(); sizeRO.disconnect();
    const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
    canvas.remove();
  };
  return st;
}

/** @param {import('./types').HomeContext} ctx */
export function initAboutCrt(ctx) {
  const box = $('#aboutCrt');
  if (!box) return;
  const isMobile = matchMedia('(max-width: 820px)').matches || matchMedia('(pointer: coarse)').matches;
  createCRTWarp(box, {
    color: '#4ef0b4', backgroundColor: 'transparent', mask: 'aperture', curvature: .25, persistence: .4,
    columns: isMobile ? 56 : 80, brightness: .42, bloom: 1.1, dpr: isMobile ? 1.5 : 2,
    ignore: '#cat, .stat',
    onChannel: ch => ctx.Cat.log(`CHANNEL ${String(ch).padStart(2, '0')} · TUNED IN`, { type: 'nav' }),
  });
}
