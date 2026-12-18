/**
 * Event clock: counts down to the start (8 Jan 2027, 8:30 AM IST), then to the end
 * (9 Jan 2027, 7:00 PM IST), then shows "Mission complete".
 * Crossing the start or the end plays a full-screen arcade animation. A visitor who
 * arrives after the start (or after the end) sees that animation once per browser.
 *
 * Preview without waiting: add ?demo=start or ?demo=end to the URL, or call
 * window.astraEventDemo('start' | 'end'). The clock jumps to 6 seconds before
 * that moment and the animation plays when it reaches zero.
 */
import { $, reduce } from '../shared/dom';
import { SITE } from '@/content/site';

const START = new Date(SITE.startDate).getTime();
const END = new Date(SITE.endDate).getTime();
const LABEL = {
  pre: 'LAUNCH IN · 08 JAN · 8:30 AM IST',
  live: 'LIVE NOW · ENDS 09 JAN · 7:00 PM IST',
  over: 'EVENT ENDED · 09 JAN 2027',
};
const SEEN = { live: 'astra-fx-start', over: 'astra-fx-end' };

/** @param {import('./types').HomeContext} ctx */
export function initCountdown(ctx) {
  const cd = { d: $('#cdD'), h: $('#cdH'), m: $('#cdM'), s: $('#cdS') }, sBox = $('#cdSBox');
  const box = $('#countdown'), done = $('#cdDone'), label = $('#cdLabelText'), hero = $('#home');
  let offset = 0, phase = '', demo = false;
  const now = () => Date.now() + offset;
  const phaseAt = t => (t < START ? 'pre' : t < END ? 'live' : 'over');

  function setNum(b, str){
    if (b.dataset.v === str) return;
    const first = !b.dataset.v; b.dataset.v = str;
    if (first || b.children.length !== str.length){ b.innerHTML = [...str].map(c => `<span class="dg">${c}</span>`).join(''); return; }
    [...str].forEach((c, i) => {
      const s = b.children[i];
      if (s.textContent !== c){ const n = document.createElement('span'); n.className = 'dg roll'; n.textContent = c; s.replaceWith(n); }
    });
  }

  function apply(p){
    phase = p;
    label.textContent = LABEL[p];
    hero.classList.toggle('cd-live', p === 'live');
    box.hidden = p === 'over';
    done.hidden = p !== 'over';
    box.setAttribute('aria-label', p === 'pre' ? 'Countdown to the start of the event' : 'Time left until the event ends');
  }

  function tick(){
    const t = now(), p = phaseAt(t);
    if (p !== phase){
      const was = phase;
      apply(p);
      if (was && p !== 'pre') play(p);            // crossed the start or end while on the page
    }
    if (p === 'over') return;
    let s = Math.max(0, Math.floor(((p === 'pre' ? START : END) - t) / 1000));
    const d = Math.floor(s / 86400); s %= 86400;
    const h = Math.floor(s / 3600); s %= 3600;
    const m = Math.floor(s / 60); s %= 60;
    setNum(cd.d, String(d).padStart(2, '0')); setNum(cd.h, String(h).padStart(2, '0'));
    setNum(cd.m, String(m).padStart(2, '0')); setNum(cd.s, String(s).padStart(2, '0'));
    sBox.classList.remove('tick'); void sBox.offsetWidth; sBox.classList.add('tick');
  }

  function play(p){
    if (!demo){
      try { if (localStorage.getItem(SEEN[p])) return; localStorage.setItem(SEEN[p], '1'); } catch (e) { /* private mode */ }
    }
    afterIntro(() => missionFx(p === 'live' ? 'start' : 'end'));
  }
  function afterIntro(fn){
    if (ctx.state.started) fn();
    else addEventListener('astra:start', () => setTimeout(fn, 1600), { once: true });
  }

  function startDemo(which){
    demo = true;
    const target = which === 'end' ? END : START;
    offset = target - 6000 - Date.now();
    cd.d.dataset.v = cd.h.dataset.v = cd.m.dataset.v = cd.s.dataset.v = '';
    apply(which === 'end' ? 'live' : 'pre');
    tick();
  }
  window.astraEventDemo = startDemo;

  const q = new URLSearchParams(location.search).get('demo');
  if (q === 'start' || q === 'end'){
    apply(q === 'end' ? 'live' : 'pre');
    afterIntro(() => startDemo(q));
  } else {
    apply(phaseAt(now()));
    if (phase !== 'pre') play(phase);           // arrived after the start or end: show it once
  }
  tick(); setInterval(tick, 1000);
}

/** Full-screen "Mission start" / "Mission complete" moment. Click or Esc skips it. */
function missionFx(kind){
  document.querySelector('.mfx')?.remove();
  const start = kind === 'start';
  const title = start ? 'MISSION START' : 'MISSION COMPLETE';
  const sub = start ? 'ASTRANOVA 2K27 IS LIVE' : 'THANK YOU FOR PLAYING';
  const el = document.createElement('div');
  el.className = `mfx ${start ? 'start flash' : 'end'}`;
  el.setAttribute('role', 'status');
  el.innerHTML = `<canvas aria-hidden="true"></canvas><div class="mfx-box"><h2 aria-label="${title}">${
    [...title].map((c, i) => `<span style="--i:${i}" aria-hidden="true">${c === ' ' ? '&nbsp;' : c}</span>`).join('')
  }</h2><p>${sub}</p><small>TAP TO CONTINUE</small></div>`;
  document.body.appendChild(el);

  let raf = 0, closed = false;
  const close = () => {
    if (closed) return; closed = true;
    removeEventListener('keydown', onKey);
    el.classList.add(start ? 'out' : 'crt-off');
    setTimeout(() => { cancelAnimationFrame(raf); el.remove(); }, start ? 500 : 950);
  };
  const onKey = e => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') close(); };
  el.addEventListener('click', close);
  addEventListener('keydown', onKey);
  setTimeout(close, start ? 4200 : 4800);
  if (reduce) return;

  // pixel particles: start = burst from the centre, end = stars raining down
  const cv = el.querySelector('canvas'), g = cv.getContext('2d');
  const S = 4, W = (cv.width = Math.ceil(innerWidth / S)), H = (cv.height = Math.ceil(innerHeight / S));
  const COLS = ['#4ef0b4', '#22c08a', '#e4e9eb', '#a8b3b8', '#ffffff'];
  const parts = [];
  const add = n => {
    for (let i = 0; i < n; i++){
      const a = Math.random() * Math.PI * 2, v = 1 + Math.random() * 4.2;
      parts.push(start
        ? { x: W / 2, y: H / 2, vx: Math.cos(a) * v * 1.4, vy: Math.sin(a) * v, life: 60 + Math.random() * 70, c: COLS[i % 5], s: Math.random() < 0.25 ? 2 : 1 }
        : { x: Math.random() * W, y: -Math.random() * H * 0.6, vx: 0, vy: 0.4 + Math.random() * 1.2, life: 400, c: COLS[i % 5], s: Math.random() < 0.2 ? 2 : 1 });
    }
  };
  add(start ? 420 : 260);
  let f = 0;
  const loop = () => {
    f++;
    g.clearRect(0, 0, W, H);
    if (start && (f === 22 || f === 44)) add(220);
    if (start && f < 50){                         // two expanding pixel shock rings
      for (const k of [0, 14]){
        const r = Math.max(0, f - k) * Math.max(W, H) / 40;
        if (r <= 0) continue;
        g.globalAlpha = Math.max(0, 1 - (f - k) / 36);
        g.fillStyle = k ? '#e4e9eb' : '#4ef0b4';
        for (let a = 0; a < 6.283; a += 0.035) g.fillRect((W / 2 + Math.cos(a) * r) | 0, (H / 2 + Math.sin(a) * r * 0.62) | 0, 2, 2);
      }
      g.globalAlpha = 1;
    }
    for (let i = parts.length - 1; i >= 0; i--){
      const p = parts[i];
      p.x += p.vx; p.y += p.vy; p.life--;
      if (start){ p.vx *= 0.985; p.vy = p.vy * 0.985 + 0.02; }
      if (p.life <= 0 || p.y > H + 4){ parts.splice(i, 1); continue; }
      g.globalAlpha = start ? Math.min(1, p.life / 40) : 1;
      g.fillStyle = p.c; g.fillRect(p.x | 0, p.y | 0, p.s, p.s);
    }
    g.globalAlpha = 1;
    if (el.isConnected) raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
}
