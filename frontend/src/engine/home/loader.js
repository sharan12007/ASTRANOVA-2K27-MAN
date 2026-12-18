/**
 * Boot loader: stardust assembles the emblem, progress bar, PRESS START, star-portal reveal.
 * Ported from the original site's inline script; behaviour is unchanged.
 */
import { $$, $, isMobile, reduce } from '../shared/dom';

/** @param {import('./types').HomeContext} ctx */
export function initLoader(ctx) {
  const { fireStart } = ctx;
  const loader = $('#loader');
  // The loader is skipped only when arriving from another page of this site (see the (home) layout).
  const booted = document.documentElement.classList.contains('booted');
  // After the loader the page always starts at the top (the hero), never at a restored scroll position.
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  addEventListener('astra:start', () => {
    const target = booted && location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    // 'instant': the page has scroll-behavior:smooth, which would glide through the whole page
    requestAnimationFrame(() => target ? target.scrollIntoView({ behavior: 'instant' }) : scrollTo({ top: 0, behavior: 'instant' }));
  }, { once: true });
  scrollTo({ top: 0, behavior: 'instant' });
  if (reduce || booted){
    loader.remove(); requestAnimationFrame(fireStart);
  } else (function runLoader(){
    const lc = $('#ldCanvas'), lx = lc.getContext('2d');
    const bar = $('#ldBar'), pct = $('#ldPct'), msg = $('#ldMsg'), ui = $('#ldUi'), bootEl = $('#ldBoot'), press = $('#ldPress');
    for (let i = 0; i < 20; i++) bar.appendChild(document.createElement('i'));
    const cells = $$('i', bar);
    $('#ldTitle').innerHTML = [...'ASTRANOVA 2K27'].map((ch,i) => `<i class="${ch === ' ' ? 'sp' : i > 9 ? 'm' : ''}" style="--i:${i}">${ch === ' ' ? '' : ch}</i>`).join('');
    const msgs = ['BOOTING STARSHIP','CALIBRATING ORBIT','FORGING SILVER HULL','IGNITING STAR CORE','LOADING LEVELS','PLAYER 1 READY'];
    const BOOT = [['ASTRANOVA SYSTEMS  (C) 2K27',''],['NOVA-CORE 64 BIOS  v2.027',''],['MEMORY CHECK ........ ','65536K OK'],
                  ['LOADING STAR MAP .... ','OK'],['CALIBRATING ORBIT ... ','OK'],['PILOT DETECTED ...... ','PLAYER 1']];
    const BOOT_TOTAL = BOOT.reduce((n,[a,b]) => n + a.length + b.length + 1, 0);
    const MIN_TIME = reduce ? 400 : 4300, BOOT_AT = 520, ASM_AT = 950;
    const t0 = performance.now();
    let pageLoaded = document.readyState === 'complete', progress = 0, lastP = -1, done = false;
    addEventListener('load', () => pageLoaded = true);

    /* --- symbol → pixel particles --- */
    const G = isMobile ? 56 : 72;
    const SYM = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="${G}" height="${G}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#c7d0d4"/><stop offset="1" stop-color="#77848a"/></linearGradient></defs><path d="M92 15.4 A85 85 0 0 0 92 184.6" fill="none" stroke="url(#g)" stroke-width="9"/><path d="M108 15.4 A85 85 0 0 1 108 184.6" fill="none" stroke="#4ef0b4" stroke-width="9"/><path d="M100 18 L162 172 L141 160 L100 64 L59 160 L38 172 Z" fill="url(#g)"/><ellipse cx="100" cy="124" rx="62" ry="13" transform="rotate(-14 100 124)" fill="none" stroke="#4ef0b4" stroke-width="5"/><path d="M100 96 L104 119 L126 123 L104 127 L100 166 L96 127 L74 123 L96 119 Z" fill="#d8fff0"/></svg>`;
    let parts = [], symImg = null, sampled = false;
    let W = 0, H = 0, size = 0, cell = 4, ox = 0, oy = 0, starX = 0, starY = 0;
    function layoutLoader(){
      W = innerWidth; H = innerHeight;
      const dpr = Math.min(devicePixelRatio || 1, 2);
      lc.width = Math.round(W * dpr); lc.height = Math.round(H * dpr); lx.setTransform(dpr,0,0,dpr,0,0);
      size = Math.min(W * .64, H * .44, 340); cell = size / G;
      ox = (W - size) / 2; oy = Math.max(H * .4 - size / 2, 64);
      starX = ox + size * .5; starY = oy + size * .615;
      ui.style.top = (oy + size + 24) + 'px';
      parts.forEach(p => { p.tx = ox + p.gx * cell; p.ty = oy + p.gy * cell; });
      ['#mR1','#mR2'].forEach(s => { $(s).setAttribute('width', W); $(s).setAttribute('height', H); });
    }
    layoutLoader(); addEventListener('resize', () => { if (!done) layoutLoader(); });
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = c.height = G;
        const x = c.getContext('2d'); x.drawImage(img, 0, 0, G, G);
        const d = x.getImageData(0, 0, G, G).data;
        for (let y = 0; y < G; y++) for (let X = 0; X < G; X++){
          const i = (y * G + X) * 4; if (d[i+3] < 110) continue;
          const r = d[i], g = d[i+1], b = d[i+2], a = Math.random() * Math.PI * 2, rad = Math.max(W, H) * (.2 + Math.random() * .6);
          parts.push({gx:X, gy:y, col:`rgb(${r},${g},${b})`, star: r > 150 && g - r > 25,
            sx: W/2 + Math.cos(a) * rad, sy: H/2 + Math.sin(a) * rad, d: (y / G) * 650 + Math.random() * 380, tw: Math.random() * 6.28, x:0, y:0, vx:0, vy:0});
        }
      } catch(e){ parts = []; }
      symImg = img; layoutLoader(); sampled = true;
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(SYM);

    function renderBoot(n){
      let out = '', left = n;
      for (const [a,b] of BOOT){
        if (left <= 0) break;
        const A = a.slice(0, left); left -= A.length; out += A;
        if (left > 0 && b){ const B = b.slice(0, left); left -= B.length; out += '<b>' + B + '</b>'; }
        if (left > 0){ out += '\n'; left--; }
      }
      bootEl.innerHTML = out;
    }

    /* --- star-shaped portal for the reveal (unit star, centre = symbol star centre) --- */
    const STAR = [[0,-1],[.148,-.148],[.963,0],[.148,.148],[0,1.59],[-.148,.148],[-.963,0],[-.148,-.148]];
    const starPath = (cx, cy, s, rot) => {
      const c = Math.cos(rot), si = Math.sin(rot);
      return STAR.map(([x,y],i) => `${i ? 'L' : 'M'}${(cx + (x*c - y*si) * s).toFixed(1)} ${(cy + (x*si + y*c) * s).toFixed(1)}`).join('') + 'Z';
    };
    const mStar = $('#mStar'), mRim = $('#mRim');
    const easeOutBack = k => 1 + 2.4 * Math.pow(k - 1, 3) + 1.4 * Math.pow(k - 1, 2);

    let exitT = 0, asmOffset = 0, exploded = false, lastNow = t0, lastShift = 0, shifts = [];
    let uiShown = false, readyAt = 0;
    function startExit(){
      if (exitT || done) return;
      const now = performance.now();
      asmOffset = Math.max(asmOffset, 2200 - (now - t0 - ASM_AT));
      progress = 100; press.classList.add('show'); ui.classList.add('show');
      exitT = now;
      if (reduce){ fireStart(); loader.style.transition = 'opacity .4s'; loader.style.opacity = 0; setTimeout(endLoader, 420); }
    }
    function endLoader(){ done = true; fireStart(); loader.remove(); }

    function frame(now){
      if (done) return;
      const t = now - t0, dt = Math.min(.05, (now - lastNow) / 1000); lastNow = now;
      if (t > 60) $('#ldCrt').classList.add('on');
      if (t > ASM_AT && !exitT){
        const cap = (pageLoaded && t > MIN_TIME) ? 100 : Math.min(94, (t - ASM_AT) / (MIN_TIME - ASM_AT) * 94);
        progress += (cap - progress) * .08 + .05; if (progress > cap) progress = cap;
      }
      const p = Math.floor(progress);
      if (p !== lastP){
        lastP = p; pct.textContent = String(p).padStart(3,'0') + '%';
        cells.forEach((c,i) => c.classList.toggle('on', i < Math.round(p / 5)));
      }
      if (!uiShown && t > ASM_AT + 1250){ uiShown = true; ui.classList.add('show'); }
      if (p >= 100 && !readyAt){ readyAt = t; press.classList.add('show'); }
      if (readyAt && !exitT && t - readyAt > 1100) startExit();
      drawLoader(t, now, dt);
      requestAnimationFrame(frame);
    }

    function drawLoader(t, now, dt){
      lx.clearRect(0, 0, W, H);
      if (!sampled) return;
      const at = t - ASM_AT + asmOffset;
      const ek = exitT ? now - exitT : -1;
      const glitch = ek >= 0 && ek < 420, burst = ek >= 420;
      const sz = cell > 3.2 ? cell - 1 : cell * .82;

      if (glitch && now - lastShift > 55){
        lastShift = now; shifts = Array.from({length: G / 3 + 1}, () => Math.random() < .35 ? (Math.random() - .5) * cell * 14 : 0);
      }
      if (burst && !exploded){
        exploded = true; loader.classList.add('reveal');
        parts.forEach(q => { const k = 2.2 + Math.random() * 2.5; q.vx = (q.x - starX) * k + (Math.random() - .5) * 60; q.vy = (q.y - starY) * k + (Math.random() - .5) * 60; });
      }
      if (!parts.length && symImg && !burst){ lx.globalAlpha = Math.min(1, Math.max(0, at / 800)); lx.drawImage(symImg, ox, oy, size, size); lx.globalAlpha = 1; }

      const sweep = ((t / 1800) % 1.5 - .25) * G;
      for (const q of parts){
        let x, y, col = q.col, alpha = 1, s = sz;
        if (!burst){
          const k = (at - q.d) / 760;
          if (k <= 0){
            // stardust drifting before it is pulled into the symbol
            x = q.sx + Math.sin(t / 900 + q.tw) * 8; y = q.sy + Math.cos(t / 1100 + q.tw) * 8;
            alpha = (.2 + .25 * (1 + Math.sin(t / 180 + q.tw))) * Math.min(1, t / 700);
            col = q.star ? '#c9ffe9' : '#4ef0b4'; s = Math.max(1.5, sz * .45);
          } else {
            const e = k >= 1 ? 1 : easeOutBack(k);
            x = q.sx + (q.tx - q.sx) * e; y = q.sy + (q.ty - q.sy) * e;
            if (k < 1 && k > .8) col = '#ffffff';
            else if (k >= 1 && Math.abs(q.gy - sweep) < 1.3) col = '#ffffff';
            if (q.star && k >= 1 && Math.sin(t / 110 + q.gx * .7) > .7) col = '#ffffff';
            if (glitch){ const sh = shifts[(q.gy / 3) | 0] || 0; if (sh){ x += sh; col = (q.gy & 1) ? '#4ef0b4' : '#ffffff'; } }
          }
          q.x = x; q.y = y;
        } else {
          q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 1 + dt * 2; q.vy *= 1 + dt * 2;
          x = q.x; y = q.y; alpha = Math.max(0, 1 - (ek - 420) / 800);
        }
        lx.globalAlpha = alpha; lx.fillStyle = col; lx.fillRect(x, y, s, s);
      }
      lx.globalAlpha = 1;

      // star core glow (it becomes the portal)
      if (at > 1150){
        const pulse = .5 + .5 * Math.sin(t / 240);
        const R = cell * (15 + 7 * pulse) * (burst ? 1 + (ek - 420) / 90 : glitch ? 1.4 : 1);
        const gr = lx.createRadialGradient(starX, starY, 0, starX, starY, R);
        gr.addColorStop(0, 'rgba(225,255,243,.95)'); gr.addColorStop(.28, 'rgba(78,240,180,.4)'); gr.addColorStop(1, 'rgba(78,240,180,0)');
        lx.globalCompositeOperation = 'lighter';
        lx.globalAlpha = Math.min(1, (at - 1150) / 450) * (burst ? Math.max(0, 1 - (ek - 420) / 700) : 1);
        lx.fillStyle = gr; lx.fillRect(starX - R, starY - R, R * 2, R * 2);
        lx.globalAlpha = 1; lx.globalCompositeOperation = 'source-over';
      }

      if (burst){
        // zoom through the star: the hole starts as the logo's star and swallows the screen
        const mk = Math.min(1, (ek - 420) / 1250);
        const s0 = size * 27 / 200;
        const far = Math.max(...[[0,0],[W,0],[0,H],[W,H]].map(([cx,cy]) => Math.hypot(cx - starX, cy - starY)));
        const sEnd = far / .16 * 1.08;
        const e = Math.pow(mk, 2.3);
        const d = starPath(starX, starY, s0 * Math.pow(sEnd / s0, e), e * .7);
        mStar.setAttribute('d', d); mRim.setAttribute('d', d);
        mRim.style.opacity = Math.max(0, 1 - mk * 1.4);
        if (mk > .12) fireStart();
        if (mk >= 1) endLoader();
      }
    }
    requestAnimationFrame(frame);
    loader.addEventListener('click', () => { if (performance.now() - t0 > 300) startExit(); });
    addEventListener('keydown', e => { if (!done && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); startExit(); } });
    setTimeout(startExit, 11000); // safety net if the load event never fires
  })();
}
