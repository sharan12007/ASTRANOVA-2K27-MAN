/**
 * Cosmo, the pixel cat that hops between elements on the page and comments on what you do.
 * Shared by the home page and the committee page. Ported verbatim from the original site.
 */
import { $, $$, clamp, reduce } from './dom';

/* ------------------------------------------------------------
   PIXEL CAT SPRITES (16 x 12, facing right)
   s = silver, d = shade, m = mint
   ------------------------------------------------------------ */
const SPR = {
  walkA:['................','..........s...s.','s.........ss.ss.','s.........sssss.','s.........smsms.','.s........ssdss.','..ssssssssmmsss.','..ssssssssssss..','..sdssssssssds..','..s..s....s..s..','.s....s..s....s.','................'],
  walkB:['................','s.........s...s.','s.........ss.ss.','.s........sssss.','.s........smsms.','..s.......ssdss.','..ssssssssmmsss.','..ssssssssssss..','..sdssssssssds..','...ss......ss...','...ss......ss...','................'],
  sitA: ['................','........s...s...','........ss.ss...','........sssss...','........smsms...','........ssdss...','.......ssmmsss..','......sssssss...','s.....ssssssss..','s....sssssssss..','.s..ssssssssss..','..sssssdsssdss..'],
  sitB: ['................','........s...s...','........ss.ss...','........sssss...','........smsms...','........ssdss...','.......ssmmsss..','s.....sssssss...','s.....ssssssss..','.s...sssssssss..','..s.ssssssssss..','...ssssdsssdss..'],
  sleep:['................','................','................','................','..........s..s..','..........ssss..','.........ssssss.','...sssssssdsdss.','..sssssssssmmss.','.sssssssssssss..','s.ssssssssssss..','.s..............'],
  jump: ['..............s.','...........s.ss.','s..........ssss.','s..........smsm.','.s.........ssds.','..sssssssssmmss.','..sssssssssssss.','.ssdssssssssd...','ss............ss','s..............s','................','................']
};
const PAL = {s:'#dfe5e8', d:'#7d8a8f', m:'#4ef0b4'};
function drawSprite(ctx, rows, x, y, s, blink){
  for (let j = 0; j < rows.length; j++){
    const r = rows[j];
    for (let i = 0; i < r.length; i++){
      let c = r[i]; if (c === '.') continue;
      if (blink && c === 'm' && j < 6) c = 'd';
      ctx.fillStyle = PAL[c]; ctx.fillRect(x + i * s, y + j * s, s, s);
    }
  }
}


/** Creates the cat; call once per page after the #cat markup is in the DOM. */
export function createCat() {
  const el = $('#cat'), cv = $('#catCv'), flip = $('#catFlip'), cx = cv.getContext('2d'), bub = $('#catSay'), fxL = $('#catFx');
  let live = false, sayTimer = 0, hopTimer = 0;
  const S = {x:0, y:0, face:-1, mode:'walk', perch:null, glued:null, jump:null, frameT:0, frame:0, idle:0, blinkT:2, blink:false,
             scrolling:false, scrollDir:1, userUntil:0, zT:0, px:-999, py:-999, purrT:0, fx:.8};
  // places the cat is allowed to sit
  const PERCH = '.kicker, .h2, .yr, .countdown, .cta, #evGrid .card:not(.hide), .stat, .ev-head .tabs, .days, .pass, .cabinet, .leader, .keys, .pc, .lan, .faq details, .day-panel:not([hidden]) .node.lit h4, .big';
  const TEXTY = '.kicker, .h2, .node h4';

  function say(t, ms = 1600){
    if (!live) return;
    bub.textContent = t; bub.classList.remove('show'); void bub.offsetWidth; bub.classList.add('show');
    clearTimeout(sayTimer); sayTimer = setTimeout(() => bub.classList.remove('show'), ms);
  }
  function particle(ch, cls, dx){
    if (!live) return;
    const s = document.createElement('span'); s.className = 'cfx ' + (cls || ''); s.textContent = ch;
    s.style.left = (16 + Math.random() * 16) + 'px';
    s.style.setProperty('--dx', (dx != null ? dx : (Math.random() * 36 - 18)) + 'px');
    fxL.appendChild(s); s.addEventListener('animationend', () => s.remove());
  }
  function hop(h){ if (S.jump || reduce) return; S.jump = {x0:S.x, y0:S.y, t:0, dur:.42, h:h || 28}; }
  function react(kind){
    if (kind === 'happy'){ hop(30); for (let i = 0; i < 6; i++) setTimeout(() => particle('♥', 'heart'), i * 110); }
    else if (kind === 'sad'){ particle('…', 'sad', 0); el.classList.remove('squash'); void el.offsetWidth; el.classList.add('squash'); }
    else if (kind === 'alert'){ particle('!', 'alert', 0); hop(18); }
    else if (kind === 'coin'){ for (let i = 0; i < 4; i++) setTimeout(() => particle('₹', 'coin'), i * 140); hop(22); }
  }
  // every useful action shows as a speech bubble above the cat's head
  let chatAt = 0;
  function log(msg, o = {}){
    if (o.react) react(o.react);
    if (o.say !== false) say(o.bubble || msg, o.ms || 2400);
    if (o.el) perch(o.el, true);
  }
  // small talk while moving around; throttled so it never spams
  function chat(t, ms){ const now = performance.now(); if (now - chatAt < 4500 || bub.classList.contains('show')) return; chatAt = now; say(t, ms || 1800); }
  const pick = a => a[(Math.random() * a.length) | 0];
  function remark(p){
    const txt = s => (p.querySelector(s) || {}).textContent || '';
    if (p.matches('#evGrid .card')){ const n = txt('h3').trim(); return pick([`${n} LOOKS FUN!`, `TRY ${n}?`, `${txt('.card-foot span')} · ${n}`]); }
    if (p.matches('.fact')) return `${txt('b')}!`;
    if (p.matches('.stat')) return `${txt('b')} ${txt('span')}!`.replace(/\s+/g, ' ');
    if (p.matches('.pass')) return pick(['GRAB A PASS!', 'FOUR PASSES, PICK YOURS']);
    if (p.matches('.cabinet')) return pick(['PLAY ME! ← →', 'BEAT MY SCORE?']);
    if (p.matches('.leader')) return 'MY NAME GOES HERE';
    if (p.matches('.pc')) return pick(['SO SHINY!', 'POWER-UP!', 'TILT IT!']);
    if (p.matches('.lan')) return pick(['MEET THE CREW!', 'TAP AN ID TO FLIP', 'SWING IT!']);
    if (p.matches('details')) return 'ASK AWAY!';
    if (p.matches('.countdown')) return 'TICK TOCK…';
    if (p.matches('.kicker')) return (p.dataset.full || p.textContent).trim() + '!';
    return pick(['HOP!', 'COMFY SPOT.', 'MRRP.', 'NICE VIEW!', 'THIS IS FINE.']);
  }
  function wake(){ S.idle = 0; if (S.mode === 'sleep') S.mode = 'sit'; }
  function perch(target, user, fx){
    if (target === S.perch) return;
    S.perch = target || null; S.glued = null;
    S.fx = fx != null ? fx : target && target.matches && target.matches(TEXTY) ? 1 : .82;
    if (user) S.userUntil = performance.now() + 6000;
  }
  function hold(target){ S.perch = target || null; S.glued = null; S.fx = .82; S.userUntil = target ? Infinity : 0; wake(); if (!target) roam(); }

  // the box the cat sits on: for headings use the first line of the actual words, not the empty block
  function box(p){
    if (p.matches(TEXTY)){
      const rg = document.createRange(); rg.selectNodeContents(p);
      const rs = [...rg.getClientRects()].filter(r => r.width > 2 && r.height > 2);
      if (rs.length){
        const top = Math.min(...rs.map(r => r.top)), line = rs.filter(r => r.top - top < 8);
        const left = Math.min(...line.map(r => r.left)), right = Math.max(...line.map(r => r.right));
        return {left, right, top, bottom:top + 20, width:right - left};
      }
    }
    return p.getBoundingClientRect();
  }
  function targetPt(){
    const p = S.perch;
    if (p && p.isConnected){
      const r = box(p);
      const fixedTop = !!p.closest('#nav, .reg');
      if (r.width > 0 && r.top < innerHeight - 30 && r.bottom > 0 && (fixedTop || r.top > 84)){
        const x = S.fx >= 1 ? r.right - 22 : r.left + r.width * S.fx;
        return {x:clamp(x, 28, innerWidth - 28), y:Math.max(Math.round(r.top), 40), el:p}; // 40: the whole cat (36px tall) stays on screen
      }
    }
    if (p){ S.perch = null; S.glued = null; }
    return {x:clamp(S.homeX != null ? S.homeX : 46, 28, innerWidth - 28), y:innerHeight - 4, el:null};
  }
  // pick a random neat spot inside the part of the page you're looking at
  function roam(){
    if (!live || S.scrolling || performance.now() < S.userUntil || S.mode === 'sleep' || S.jump) return;
    const spots = $$(PERCH).filter(p => {
      if (p === S.perch) return false;
      const r = box(p);
      return r.width > 40 && r.top > 110 && r.top < innerHeight - 70 && r.left > -10 && r.right < innerWidth + 10;
    });
    if (!spots.length){ S.perch = null; S.remark = Math.random() < .5 ? pick(['WAIT FOR ME!', 'HUP!']) : null; return; }
    // nearer spots are a little more likely, so the cat stays close to you
    const cy = S.py > -900 ? S.py : innerHeight / 2;
    const w = spots.map(p => 1 / (1 + Math.abs(box(p).top - cy) / 220));
    // Fix: this local used to be called `pick`, which shadowed the pick() helper and made the
    // "WAIT FOR ME!" line above throw a ReferenceError when no perch was in view.
    let k = Math.random() * w.reduce((a, b) => a + b, 0), spot = spots[0];
    for (let i = 0; i < spots.length; i++){ k -= w[i]; if (k <= 0){ spot = spots[i]; break; } }
    perch(spot); S.remark = Math.random() < .6 ? remark(spot) : null;
  }
  function scheduleHop(){ clearTimeout(hopTimer); hopTimer = setTimeout(() => { roam(); scheduleHop(); }, 6000 + Math.random() * 5000); }

  function update(dt){
    S.idle += dt;
    const T = targetPt();
    if (S.jump){
      const j = S.jump; j.t += dt / j.dur; const k = Math.min(1, j.t);
      S.x = j.x0 + (T.x - j.x0) * (1 - Math.pow(1 - k, 2));
      S.y = j.y0 + (T.y - j.y0) * k - Math.sin(Math.PI * k) * j.h;
      if (Math.abs(T.x - j.x0) > 4) S.face = T.x > j.x0 ? 1 : -1;
      S.mode = 'jump';
      if (k >= 1){
        S.jump = null; S.x = T.x; S.y = T.y; S.glued = T.el; S.mode = 'sit';
        if (S.remark){ chat(S.remark, 2000); S.remark = null; }
        particle('▪', 'dust', -14); particle('▪', 'dust', 14);
        el.classList.remove('squash'); void el.offsetWidth; el.classList.add('squash');
      }
      return;
    }
    if (T.el && S.glued === T.el){ S.x = T.x; S.y = T.y; settle(); return; }
    const dx = T.x - S.x, dy = T.y - S.y;
    if (Math.abs(dy) > 8 || (T.el && Math.abs(dx) > 120)){
      if (reduce){ S.x = T.x; S.y = T.y; S.glued = T.el; return; }
      S.y = clamp(S.y, -50, innerHeight + 50);
      const dist = Math.hypot(dx, T.y - S.y);
      S.jump = {x0:S.x, y0:S.y, t:0, dur:clamp(dist / 950, .4, .85), h:clamp(Math.abs(T.y - S.y) * .3 + (T.y < S.y ? 46 : 26), 32, 170)};
      return;
    }
    S.y = T.y;
    if (Math.abs(dx) > 3){
      if (reduce){ S.x = T.x; return; }
      const run = Math.abs(dx) > 200;
      S.x += Math.sign(dx) * Math.min(Math.abs(dx), (run ? 430 : 150) * dt);
      S.face = Math.sign(dx); S.mode = run ? 'run' : 'walk';
      return;
    }
    S.x = T.x; S.glued = T.el;
    settle();
  }
  function settle(){
    if (S.scrolling && !S.glued){ S.mode = 'run'; S.face = S.scrollDir; return; }
    if (S.mode !== 'sleep'){ S.mode = S.idle > 30 ? 'sleep' : 'sit'; if (S.mode === 'sleep') say('*YAWN* NAP TIME', 1800); }
    if (S.mode === 'sleep'){ S.zT -= 1/60; if (S.zT < 0){ particle('z', 'zz'); S.zT = 1.3; } }
    if (S.mode === 'sit' && S.px > -900){
      const d = Math.hypot(S.px - S.x, S.py - (S.y - 18));
      if (d < 200) S.face = S.px > S.x ? 1 : -1;
    }
  }
  function draw(dt){
    S.frameT += dt;
    if (S.frameT > (S.mode === 'run' ? 1/14 : 1/8)){ S.frameT = 0; S.frame++; }
    S.blinkT -= dt; if (S.blinkT < 0){ S.blink = !S.blink; S.blinkT = S.blink ? .12 : 2 + Math.random() * 3; }
    let rows;
    switch (S.mode){
      case 'walk': case 'run': rows = S.frame % 2 ? SPR.walkA : SPR.walkB; break;
      case 'jump': rows = SPR.jump; break;
      case 'sleep': rows = SPR.sleep; break;
      default: rows = (Math.floor(performance.now() / 650) % 7 === 0) ? SPR.sitB : SPR.sitA;
    }
    cx.clearRect(0, 0, 16, 12); drawSprite(cx, rows, 0, 0, 1, S.blink && S.mode !== 'sleep');
    el.style.transform = `translate3d(${Math.round(S.x - 24)}px,${Math.round(S.y - 36)}px,0)`;
    flip.style.transform = S.face < 0 ? 'scaleX(-1)' : '';
    if (el.dataset.mode !== S.mode) el.dataset.mode = S.mode;
    el.classList.toggle('l', S.x < 130); el.classList.toggle('r', S.x > innerWidth - 130); el.classList.toggle('b', S.y < 100);
  }
  let last = 0;
  function loop(now){
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    if (!document.hidden){ update(dt); draw(dt); }
    requestAnimationFrame(loop);
  }

  const PET = ['MEOW!', 'PRRRR…', '=^.^=', 'MRRP?', 'NYA~'];
  cv.addEventListener('click', e => { e.stopPropagation(); wake(); say(PET[(Math.random() * PET.length) | 0]); react('happy'); });

  addEventListener('pointermove', e => {
    S.px = e.clientX; S.py = e.clientY; S.idle = Math.min(S.idle, 5);
    if (Math.hypot(e.clientX - S.x, e.clientY - (S.y - 18)) < 50){
      if (S.mode === 'sleep'){ wake(); say('*YAWN* OH HI!'); }
      S.purrT += 1; if (S.purrT > 50){ S.purrT = 0; say('PRRRR…'); particle('♥', 'heart'); }
    }
  }, {passive:true});

  let scrollTimer = 0, lastY = scrollY;
  addEventListener('scroll', () => {
    if (!S.scrolling && Math.random() < .3) chat(pick(['WHEE!', 'WAIT UP!', 'ZOOM ZOOM', 'WHERE TO?']), 1200);
    S.scrolling = true; S.scrollDir = scrollY >= lastY ? 1 : -1; lastY = scrollY; wake();
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => { S.scrolling = false; S.homeX = S.x; roam(); scheduleHop(); }, 300);
  }, {passive:true});
  addEventListener('resize', () => { S.homeX = clamp(S.homeX || 46, 28, innerWidth - 28); });

  function start(){
    live = true; el.hidden = false;
    S.x = innerWidth + 40; S.y = innerHeight - 4; S.homeX = 46; S.face = -1; S.jump = null;
    requestAnimationFrame(t => { last = t; loop(t); });
    setTimeout(roam, 1600); scheduleHop();
    setTimeout(() => say("HI! I'M COSMO =^.^=", 2600), 900);
  }
  function setZone(){}

  return {log, say, perch, hold, react, start, setZone};
}

/** Exposes the documented window.astraCat hooks. */
export function exposeCat(Cat) {
  window.astraCat = {log:(m, o) => Cat.log(m, o), say:(t, ms) => Cat.say(t, ms), react:k => Cat.react(k), perch:el => Cat.perch(el, true)};
}
