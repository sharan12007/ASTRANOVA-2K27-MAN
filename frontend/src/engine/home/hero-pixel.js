/**
 * Hero pixel space: parallax stars, voxel planet, aurora river, and the particle title assembly.
 * Ported from the original site's inline script; behaviour is unchanged.
 */
import { $, isMobile, reduce, clamp, wait, decode } from '../shared/dom';

/** @param {import('./types').HomeContext} ctx */
export function initHeroPixel(ctx) {
  const { state, hero: { spans: htSpans, text: HT } } = ctx;
  function initPixelHero(){
    const hero = $('#home'), cv = $('#heroPx'), ctx = cv.getContext('2d');
    const glowCv = $('#heroGlow'), gctx = glowCv && !isMobile ? glowCv.getContext('2d') : null;
    if (glowCv && !gctx) glowCv.remove();
    const title = $('#heroTitle');
    const PX = isMobile ? 3 : 4;                       // screen pixels per art pixel
    const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const SIL = ['#0b1316', '#18252a', '#2b3b40', '#46585d', '#6f8085', '#9eacb0', '#cdd6d9', '#f2f6f7'].map(hex);
    const MINT = ['#07291f', '#0e5e46', '#22c08a', '#4ef0b4', '#c9ffe9'].map(hex);
    const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16 - .5);
    const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

    let W = 0, H = 0, img, buf, stars = [], rocks = [];
    const mouse = {x:0, y:0, tx:0, ty:0};
    addEventListener('pointermove', e => { if (e.pointerType === 'mouse'){ mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = e.clientY / innerHeight * 2 - 1; } }, {passive:true});

    /* ---- pixel writer (non-premultiplied "over" blend) ---- */
    function put(x, y, c, a = 1){
      x |= 0; y |= 0;
      if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
      const i = (y * W + x) * 4, da = buf[i + 3] / 255;
      if (a >= 1 || da === 0){ buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = Math.min(255, a * 255 + da * 255 * (1 - a)); return; }
      const oa = a + da * (1 - a), k = da * (1 - a);
      buf[i] = (c[0] * a + buf[i] * k) / oa; buf[i + 1] = (c[1] * a + buf[i + 1] * k) / oa; buf[i + 2] = (c[2] * a + buf[i + 2] * k) / oa;
      buf[i + 3] = oa * 255;
    }

    /* ---- scene setup ---- */
    function makeRock(near){
      const s = near ? 7 + (Math.random() * 5 | 0) : 4 + (Math.random() * 3 | 0), cells = [];
      const r0 = s / 2, ph = Math.random() * 6;
      for (let y = 0; y < s; y++) for (let x = 0; x < s; x++){
        const dx = x + .5 - r0, dy = y + .5 - r0, a = Math.atan2(dy, dx);
        const rr = r0 * (.78 + .22 * Math.sin(a * 3 + ph));
        if (dx * dx + dy * dy <= rr * rr) cells.push([x, y, dx / r0, dy / r0, hash(x + ph, y) < .12]);
      }
      return {cells, s, near, x:Math.random() * W, y:H * (.08 + Math.random() * .6), v:(near ? 9 : 3.5) + Math.random() * 3, ph:Math.random() * 6};
    }
    function resize(){
      const nw = Math.max(40, Math.ceil(hero.clientWidth / PX)), nh = Math.max(40, Math.ceil(hero.clientHeight / PX));
      if (nw === W && nh === H) return;
      W = cv.width = nw; H = cv.height = nh;
      if (gctx){ glowCv.width = W >> 1; glowCv.height = H >> 1; }
      img = ctx.createImageData(W, H); buf = img.data;
      const n = Math.round(W * H / (isMobile ? 260 : 330));
      stars = Array.from({length:n}, () => {
        const z = Math.random() < .55 ? .25 : Math.random() < .7 ? .55 : 1;
        return {x:Math.random() * W, y:Math.random() * H, z, m:Math.random() < .14, f:1 + Math.random() * 3, p:Math.random() * 6};
      });
      rocks = [0, 0, 0, 1, 1].slice(0, isMobile ? 3 : 5).map(n => makeRock(!!n));
      seedParticles();
      if (logo && !logo.done) buildTargets();
    }

    /* ---- the planet + ring, one pass over its bounding box ---- */
    function planet(t, cx, cy, R){
      const tilt = -.36, ct = Math.cos(tilt), st = Math.sin(tilt), flat = .27, rot = t * .12;
      const L = [-.58, -.48, .66];
      const x0 = Math.floor(cx - 2.15 * R), x1 = Math.ceil(cx + 2.15 * R), y0 = Math.floor(cy - 1.35 * R), y1 = Math.ceil(cy + 1.35 * R);
      for (let py = Math.max(0, y0); py <= Math.min(H - 1, y1); py++){
        for (let px = Math.max(0, x0); px <= Math.min(W - 1, x1); px++){
          const dx = (px + .5 - cx) / R, dy = (py + .5 - cy) / R, d2 = dx * dx + dy * dy;
          const bay = BAYER[(py & 3) * 4 + (px & 3)];
          // ring coordinates
          const rx = dx * ct + dy * st, ry = (-dx * st + dy * ct) / flat, rr = Math.sqrt(rx * rx + ry * ry);
          const onRing = rr > 1.38 && rr < 2.08 && !(rr > 1.66 && rr < 1.72);
          const front = ry > 0;
          if (onRing && (front || d2 > 1)){
            const phi = Math.atan2(ry, rx) + t * .35;
            let s = .42 + .22 * Math.sin(rr * 26) + (front ? .18 : -.08) + .5 * bay * .5;
            if (Math.sin(phi * 2) > .93) s += .3;                       // travelling glint
            const mintBand = rr > 1.86 && rr < 1.93;
            if (!front && d2 <= 1.3 && rx < .2){ s -= .25; }           // planet shadow side
            put(px, py, mintBand ? MINT[front ? 3 : 2] : SIL[clamp(s * 7.99 | 0, 1, 7)], front ? 1 : .9);
            continue;
          }
          if (d2 <= 1){
            const nz = Math.sqrt(1 - d2);
            const lon = Math.atan2(dx, nz) + rot, lat = Math.asin(clamp(dy, -1, 1));
            const tile = hash(Math.floor(lon * 4.8), Math.floor(lat * 5.2));      // voxel tiles
            const bands = Math.sin(lat * 7 + Math.sin(lon * 2 + lat * 3) * 1.3);
            const tone = .62 + .2 * bands + .22 * (tile - .5);
            const diff = Math.max(0, dx * L[0] + dy * L[1] + nz * L[2]);
            let s = .06 + .94 * diff * tone + bay * .14;
            const rim = Math.pow(1 - nz, 2) * Math.max(0, dx * .9 - dy * .25);   // mint rim on the dark side
            if (rim > .2){ put(px, py, MINT[clamp(1 + (rim - .2) * 9 | 0, 1, 4)]); continue; }
            put(px, py, SIL[clamp(s * 7.99 | 0, 0, 7)]);
            continue;
          }
          if (d2 < 1.2 && dx > -.2){                                     // thin mint atmosphere
            const a = (1.2 - d2) / .2 * .35 * (dx + .2);
            if (a + bay * .3 > .12) put(px, py, MINT[3], clamp(a, 0, .45));
          }
        }
      }
    }

    /* ---- particles: a flowing aurora river + orbital dust + click bursts ---- */
    let flow = [], dust = [], burst = [];
    const NT = 6;                                                       // trail length (art pixels)
    const ptr = {x:-9999, y:-9999};
    addEventListener('pointermove', e => { ptr.x = e.clientX; ptr.y = e.clientY; }, {passive:true});
    addEventListener('pointerleave', () => { ptr.x = ptr.y = -9999; });
    hero.addEventListener('pointerdown', e => {                         // tap/click empty space: a burst of sparks
      if (e.target.closest('a,button,input,select,textarea,#cat')) return;
      const r = hero.getBoundingClientRect(), x = (e.clientX - r.left) / PX, y = (e.clientY - r.top) / PX;
      for (let i = 0; i < 42; i++){
        const a = Math.random() * Math.PI * 2, v = 14 + Math.random() * 46;
        burst.push({x, y, vx:Math.cos(a) * v, vy:Math.sin(a) * v, l:1, m:Math.random() < .7});
      }
      if (burst.length > 420) burst.splice(0, burst.length - 420);
    });

    function riverY(x, t, o){                                           // centre line of the river, per lane
      const base = H * (isMobile ? .925 : .84);
      return base + Math.sin(x * .018 + t * .35) * H * .045 + Math.sin(x * .041 - t * .22) * H * .02
           + o * H * (isMobile ? .045 : .095) + Math.sin(x * .06 + o * 4 + t * .9) * 2.5;
    }
    function seedFlow(p, anywhere){
      p.x = anywhere ? Math.random() * W : W + Math.random() * 30;
      const o = Math.random() * 2 - 1; p.o = Math.sign(o) * Math.pow(Math.abs(o), 1.4);   // denser in the middle
      p.y = riverY(p.x, T, p.o);
      p.vx = 0; p.vy = 0; p.s = .6 + Math.random() * .9; p.life = 0; p.max = 6 + Math.random() * 10;
      p.m = Math.random() < .78; p.tw = Math.random() * 6.28;
      p.hx = new Float32Array(NT).fill(p.x); p.hy = new Float32Array(NT).fill(p.y); p.h = 0;
    }
    function seedParticles(){
      const n = isMobile ? 260 : Math.min(900, Math.round(W * H / 150));
      flow = Array.from({length:n}, () => { const p = {}; seedFlow(p, true); p.life = Math.random() * p.max; return p; });
      dust = Array.from({length:isMobile ? 70 : 160}, () => ({r:2.2 + Math.random() * .95, a:Math.random() * 6.28, z:(Math.random() - .5) * .12, m:Math.random() < .5, tw:Math.random() * 6.28}));
    }

    function updateFlow(dt, t, mx, my){
      for (const p of flow){
        // a smooth, slowly changing flow field
        const a = Math.sin(p.x * .021 + t * .17) * 1.6 + Math.cos(p.y * .034 - t * .13) * 1.3 + Math.sin((p.x + p.y) * .011 + t * .07) * 2.1;
        let ax = Math.cos(a) * 10 - 9 * p.s, ay = Math.sin(a) * 6 + (riverY(p.x, t, p.o) - p.y) * 2.2;
        const dx = p.x - mx, dy = p.y - my, d2 = dx * dx + dy * dy;
        if (d2 < 420){                                                   // the cursor stirs the river
          const d = Math.sqrt(d2) || 1, f = (420 - d2) / 420 * 170;
          ax += dx / d * f - dy / d * f * .7; ay += dy / d * f + dx / d * f * .7;
        }
        const k = Math.min(1, dt * 3);
        p.vx += (ax - p.vx) * k; p.vy += (ay - p.vy) * k;
        p.x += p.vx * dt; p.y += p.vy * dt; p.life += dt;
        if (Math.abs(p.x - p.hx[p.h]) + Math.abs(p.y - p.hy[p.h]) >= 1){ p.h = (p.h + 1) % NT; p.hx[p.h] = p.x; p.hy[p.h] = p.y; }
        if (p.x < -8 || p.x > W + 40 || p.life > p.max) seedFlow(p, p.life > p.max);
      }
    }
    function drawFlow(t){
      for (const p of flow){
        const a = Math.min(1, p.life) * Math.min(1, p.max - p.life) * (.6 + .4 * Math.sin(t * 3 + p.tw));
        if (a <= 0) continue;
        for (let k = NT - 1; k >= 1; k--){
          const j = (p.h - k + NT) % NT;
          put(p.hx[j], p.hy[j], k < 3 ? (p.m ? MINT[3] : SIL[5]) : MINT[2], a * (1 - k / NT) * .75);
        }
        put(p.x, p.y, p.m ? MINT[4] : SIL[7], a);
      }
    }
    function drawDust(t, dt, cx, cy, R, wantFront){                    // dust orbiting in the ring plane
      const tilt = -.36, ct = Math.cos(tilt), st = Math.sin(tilt), flat = .27;
      for (const d of dust){
        if (wantFront) d.a += dt * .9 / Math.pow(d.r, 1.5);
        const rx = Math.cos(d.a) * d.r, ry = Math.sin(d.a) * d.r, front = ry > 0;
        if (front !== wantFront) continue;
        const fy = ry * flat + d.z, x = rx * ct - fy * st, y = rx * st + fy * ct;
        if (!front && x * x + y * y < 1) continue;                      // hidden behind the planet
        put(cx + x * R, cy + y * R, d.m ? MINT[3] : SIL[6], .5 + .45 * Math.sin(t * 4 + d.tw));
      }
    }
    function drawBursts(dt){
      for (let i = burst.length - 1; i >= 0; i--){
        const b = burst[i];
        b.vx *= 1 - dt * 2.2; b.vy = b.vy * (1 - dt * 2.2) + 10 * dt;
        b.x += b.vx * dt; b.y += b.vy * dt; b.l -= dt * 1.1;
        if (b.l <= 0){ burst.splice(i, 1); continue; }
        put(b.x, b.y, b.m ? MINT[4] : SIL[7], b.l);
        put(b.x - b.vx * .03, b.y - b.vy * .03, MINT[2], b.l * .5);
      }
    }

    function drawRock(r, t){
      const bob = Math.sin(t * .8 + r.ph) * 1.5;
      r.cells.forEach(([x, y, nx, ny, fleck]) => {
        const l = -(nx * .7 + ny * .7);
        const c = fleck ? MINT[2] : SIL[clamp(3 + l * 2.6 | 0, 1, 6)];
        put(r.x + x, r.y + y + bob, c);
      });
    }

    /* ---- title assembly ---- */
    let logo = null;
    function buildTargets(){
      const hr = hero.getBoundingClientRect(), spans = [...title.children], fs = parseFloat(getComputedStyle(title).fontSize) / PX;
      const off = document.createElement('canvas'); off.width = W; off.height = H;
      const o = off.getContext('2d');
      o.fillStyle = '#fff'; o.textBaseline = 'middle'; o.textAlign = 'center';
      o.font = `${fs}px "Press Start 2P"`;
      spans.forEach((s, i) => {
        const r = s.getBoundingClientRect();
        o.fillText(HT[i] || s.textContent, (r.left + r.width / 2 - hr.left) / PX, (r.top + r.height / 2 - hr.top) / PX);
      });
      const d = o.getImageData(0, 0, W, H).data, pts = [], on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && d[(y * W + x) * 4 + 3] > 110;
      let minX = W, maxX = 0, minY = H, maxY = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (on(x, y)){
        pts.push({tx:x, ty:y, edge:!on(x + 1, y) || !on(x, y + 1) || !on(x - 1, y) || !on(x, y - 1)});
        minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
      const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, far = Math.max(W, H) * .8;
      pts.forEach(p => {
        const a = Math.random() * Math.PI * 2, r = far * (.5 + Math.random() * .7);
        p.ox = Math.cos(a) * r; p.oy = Math.sin(a) * r;                 // start offset from target
        p.d = Math.random() * .55 + (p.tx - minX) / Math.max(1, maxX - minX) * .35;
        p.mint = Math.random() < .35;
      });
      if (logo){ logo.pts = pts; logo.cx = cx; logo.cy = cy; }
      return {pts, cx, cy};
    }
    const FLY = 1.25, LAND = .55 + .35 + FLY;                            // last particle lands at LAND s
    const easeInOut = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    function reveal(){
      if (!logo || logo.revealed) return;
      logo.revealed = true;
      title.classList.remove('px-wait');
      if (!reduce) setTimeout(() => decode(htSpans, HT, 35, 3), 120);
    }
    function drawLogo(){
      const t = logo.t;
      const fade = clamp((t - LAND - .55) / .5, 0, 1);                   // particles hand over to the real title
      if (fade >= 1){ logo.done = true; logo.pts = null; reveal(); return; }
      logo.pts.forEach(p => {
        const k = clamp((t - p.d) / FLY, 0, 1);
        if (k <= 0 && Math.random() < .5) return;
        const e = easeInOut(k), th = (1 - e) * 2.9, s = 1 - e, c = Math.cos(th), sn = Math.sin(th);
        const x = p.tx + (p.ox * c - p.oy * sn) * s, y = p.ty + (p.ox * sn + p.oy * c) * s;
        const landed = k >= 1, a = 1 - fade;
        if (landed){
          put(p.tx, p.ty + 1, SIL[1], a);                                // drop shadow like the CSS title
          put(x, y, p.edge ? MINT[3] : SIL[7 - ((p.ty * 3 + p.tx) % 2)], a);
        } else {
          put(x, y, p.mint ? MINT[3] : SIL[6], .55 + .45 * e);
          if (e < .85) put(x - (p.ox * s * .03), y - (p.oy * s * .03), MINT[2], .35);  // short trail
        }
      });
      if (t >= LAND + .15) reveal();
    }
    function shockwave(t){
      const k = (t - LAND) / 1.3;
      if (k < 0 || k > 1) return;
      const r = 3 + k * Math.max(W, H) * .75, a = (1 - k) * .9, n = Math.ceil(r * 7);
      for (let i = 0; i < n; i++){
        const th = i / n * Math.PI * 2, x = logo.cx + Math.cos(th) * r, y = logo.cy + Math.sin(th) * r * .82;
        put(x, y, MINT[3], a); put(x + Math.cos(th), y + Math.sin(th), MINT[2], a * .5);
      }
      if (k < .12) for (let y = 0; y < H; y += 1) for (let x = (y & 1); x < W; x += 2) put(x, y, MINT[4], (.12 - k) * 1.2 * .25);   // flash
    }

    /* ---- frame ---- */
    let last = performance.now(), T = 0, visible = true;
    new IntersectionObserver(([e]) => visible = e.isIntersecting).observe(hero);
    function frame(now){
      const dt = Math.min((now - last) / 1000, .05); last = now;
      if (!visible || document.hidden){ requestAnimationFrame(frame); return; }
      T += reduce ? 0 : dt;
      if (W !== Math.max(40, Math.ceil(hero.clientWidth / PX)) || H !== Math.max(40, Math.ceil(hero.clientHeight / PX))) resize();
      const step = reduce ? 0 : dt;
      mouse.x += (mouse.tx - mouse.x) * .05; mouse.y += (mouse.ty - mouse.y) * .05;
      if (isMobile){ mouse.x = Math.sin(T * .3) * .4; mouse.y = Math.cos(T * .23) * .2; }
      buf.fill(0);

      stars.forEach(s => {                                               // parallax flight
        s.x -= s.z * (isMobile ? 4 : 6) * step;
        if (s.x < -4){ s.x += W + 8; s.y = Math.random() * H; }
        const x = s.x - mouse.x * s.z * 8, y = s.y - mouse.y * s.z * 5;
        const tw = .55 + .45 * Math.sin(T * s.f + s.p), c = s.m ? MINT[3] : SIL[s.z === 1 ? 7 : s.z > .3 ? 6 : 4];
        put(x, y, c, tw * (s.z === .25 ? .6 : 1));
        if (s.z === 1){ put(x + 1, y, c, tw); put(x, y + 1, c, tw * .7); put(x + 1, y + 1, c, tw * .5); }
      });
      rocks.forEach(r => { r.x -= r.v * step; if (r.x < -r.s - 2){ Object.assign(r, makeRock(r.near), {x:W + 2}); } });
      rocks.filter(r => !r.near).forEach(r => drawRock(r, T));

      const sp = Math.min(1, scrollY / Math.max(1, hero.offsetHeight));
      const R = isMobile ? W * .22 : Math.min(H * .24, W * .115);
      const pcx = (isMobile ? W * .66 : W * .775) - mouse.x * 4, pcy = (isMobile ? H * .2 + 14 : H * .44) - mouse.y * 3 - sp * H * .25;
      drawDust(T, step, pcx, pcy, R, false);
      planet(T, pcx, pcy, R);
      drawDust(T, step, pcx, pcy, R, true);
      const hr = hero.getBoundingClientRect();
      updateFlow(step, T, (ptr.x - hr.left) / PX, (ptr.y - hr.top) / PX);
      drawFlow(T);
      drawBursts(step);
      rocks.filter(r => r.near).forEach(r => drawRock(r, T));

      if (logo && !logo.done && logo.pts){
        logo.t += reduce ? 99 : dt;
        shockwave(logo.t);
        drawLogo();
      }
      ctx.putImageData(img, 0, 0);
      if (gctx){ gctx.clearRect(0, 0, glowCv.width, glowCv.height); gctx.drawImage(cv, 0, 0, glowCv.width, glowCv.height); }
      if (reduce && logo && logo.done){ return; }                       // reduced motion: one still frame
      requestAnimationFrame(frame);
    }

    function start(){
      if (logo) return;
      logo = {t:0, done:false, revealed:false, pts:null};
      const go = () => { Object.assign(logo, buildTargets()); };
      (document.fonts && document.fonts.load ? document.fonts.load('20px "Press Start 2P"').catch(() => {}) : Promise.resolve()).then(go);
      setTimeout(() => { if (!logo.revealed){ logo.done = true; reveal(); } }, 7000);   // never leave the title hidden
    }
    title.classList.add('px-wait');
    resize();
    requestAnimationFrame(frame);
    if (state.started) start(); else addEventListener('astra:start', start);
  }
  try { initPixelHero(); } catch (e) { const t = $('#heroTitle'); if (t) t.classList.remove('px-wait'); }
  try { initPixelHero(); } catch (e) { const t = $('#heroTitle'); if (t) t.classList.remove('px-wait'); }
}
