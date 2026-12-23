/**
 * Arcade: the Astro Dodge mini game.
 * Anyone can play; the best score is kept on the device. A signed-in player who holds at least one
 * pass also gets the shared leaderboard (top 5): their best runs are sent to the backend. Everyone
 * else sees what to do to get on it (sign in, get a pass, or wait for their payment's approval).
 */
import { $ } from '../shared/dom';
import { getConfig } from '@/lib/config';

/** Leaderboard panel next to the cabinet. */
function createBoard(fmt){
  const rowsEl = $('#lbRows'), note = $('#lbNote'), title = $('#lbTitle');
  let registered = false, busy = false, auth = null;
  const NOTE_SIGNED_OUT = note.innerHTML; // the page's own text
  const NOTE_NO_PASS = 'You are signed in. <a href="/passes">Register and get any pass</a> to show your score on the leaderboard.';
  const NOTE_REVIEW = 'Your payment is being checked. Once the organisers approve your pass, your next runs count on the leaderboard.';
  const esc = t => String(t).replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'}[c]));
  async function call(path, body){
    const s = auth && (await auth.getClient()?.auth.getSession())?.data.session;
    if (!s) return null;
    const res = await fetch(getConfig().apiBase + path, {
      method: body ? 'POST' : 'GET',
      headers: Object.assign({ Authorization: 'Bearer ' + s.access_token }, body ? { 'Content-Type': 'application/json' } : {}),
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'request failed');
    return data;
  }
  function show(d){
    registered = !!(d && d.registered);
    rowsEl.hidden = !registered; note.hidden = registered;
    if (!registered) note.innerHTML = !d ? NOTE_SIGNED_OUT : d.review ? NOTE_REVIEW : NOTE_NO_PASS;
    if (!registered){ title.textContent = 'YOUR BEST'; return; }
    title.textContent = d.me ? `YOU · RANK #${d.me.rank} OF ${d.players}` : 'YOU · NOT RANKED YET';
    if (d.me) $('#lbYou').textContent = fmt(d.me.best);
    rowsEl.innerHTML = '<div class="lb-cap"><span>TOP 5 · PASS HOLDERS</span></div>' + (d.top.length
      ? d.top.map(r => `<div${d.me && d.me.rank === r.rank ? ' class="me"' : ''}><span>${r.rank}. ${esc(r.name)}</span><span>${fmt(r.score)}</span></div>`).join('')
      : '<div><span>NO SCORES YET. BE THE FIRST!</span><span></span></div>');
  }
  async function load(){
    try { show(await call('/api/arcade/leaderboard')); }
    catch(e){ show(null); }
  }
  async function send(score){
    if (!registered || busy) return;
    busy = true;
    try { show(await call('/api/arcade/score', { score: Math.floor(score) })); }
    catch(e){ /* the game goes on without the leaderboard */ }
    finally { busy = false; }
  }
  const signedOut = () => { registered = false; show(null); };
  // sign-in code loads after the page, so it never slows the first paint
  // live: other players' new best scores show on the board without a refresh (signed-in players only)
  let unlive = null;
  const live = on => {
    if (on && !unlive) import('@/lib/live').then(l => { if (!unlive) unlive = l.subscribe(m => { if (registered && (m.t.includes('arcade_scores') || m.t.includes('*'))) load(); }); }, () => {});
    if (!on && unlive) { unlive(); unlive = null; }
  };
  import('@/lib/auth').then(m => { auth = m; m.onUserChange(u => { live(!!u); return u ? load() : signedOut(); }); }, () => {});
  return { send, get registered(){ return registered; } };
}

/** @param {import('./types').HomeContext} ctx */
export function initArcade(ctx) {
  const { Cat, state } = ctx;
  (function game(){
    const cv = $('#game'), ctx = cv.getContext('2d'), W = 160, H = 200;
    const elScore = $('#gScore'), elBest = $('#gBest'), btn = $('#gStart'), cab = $('#cabinet');
    let best = 0; try { best = +localStorage.getItem('astra_best') || 0; } catch(e){}
    const fmt = n => String(Math.floor(n)).padStart(4, '0');
    elBest.textContent = fmt(best); if (best) $('#lbYou').textContent = fmt(best);
    const board = createBoard(fmt);
    const SHIP = ['....s....','....s....','...sss...','...sms...','..sssss..','.ssmsmss.','sssssssss','s.s...s.s','..m...m..'];
    const ROCK = ['.sss.','sssss','ssdss','sssss','.sss.'];
    let st, keys = {}, held = {l:false, r:false}, dragX = null, running = false, over = false, last = 0, flash = 0, gemCount = 0;
    const bg = Array.from({length:50}, () => ({x:Math.random() * W, y:Math.random() * H, s:Math.random() * .8 + .2}));
    function reset(){ st = {x:W / 2, score:0, speed:38, rocks:[], gems:[], parts:[], spawn:0, gspawn:1.5, lives:1}; gemCount = 0; }
    reset();
    function sprite(map, x, y, col){
      map.forEach((row, j) => [...row].forEach((c, i) => {
        if (c === '.') return;
        ctx.fillStyle = c === 'm' ? '#4ef0b4' : c === 'd' ? '#6b787d' : col || '#dfe5e8';
        ctx.fillRect(Math.round(x + i), Math.round(y + j), 1, 1);
      }));
    }
    function start(){
      reset(); running = true; over = false; btn.textContent = 'PAUSE'; cab.classList.add('playing'); last = performance.now(); requestAnimationFrame(loop);
      Cat.log('COIN INSERTED · ASTRO DODGE', {type:'game', bubble:'GO GO GO!', el:cab});
    }
    function toggle(){
      if (!running && !over && st.score > 0){ running = true; btn.textContent = 'PAUSE'; last = performance.now(); requestAnimationFrame(loop); Cat.say('BACK IN!'); return; }
      if (!running) return start();
      running = false; btn.textContent = 'RESUME'; draw(); text('PAUSED', 96); Cat.say('PAUSED. SNACK BREAK?');
    }
    function end(){
      running = false; over = true; btn.textContent = 'RETRY';
      for (let i = 0; i < 30; i++) st.parts.push({x:st.x, y:H - 16, vx:(Math.random() - .5) * 80, vy:(Math.random() - .9) * 80, l:1});
      if (board.registered) board.send(st.score); // the server keeps only the player's best
      if (st.score > best){
        best = Math.floor(st.score); try { localStorage.setItem('astra_best', best); } catch(e){}
        elBest.textContent = fmt(best); $('#lbYou').textContent = fmt(best);
        Cat.log(`NEW HIGH SCORE · ${fmt(best)} · ${gemCount} STARS`, {type:'game', react:'happy', bubble:`NEW BEST ${fmt(best)}!`});
      } else Cat.log(`GAME OVER · SCORE ${fmt(st.score)}`, {type:'game', react:'sad', bubble:'OUCH. AGAIN?'});
      let f = 0; (function boom(){ f++; update(1 / 60, true); draw(); text('GAME OVER', 86); text('SCORE ' + fmt(st.score), 100, '#4ef0b4'); if (f < 60) requestAnimationFrame(boom); })();
    }
    function text(t, y, c){
      ctx.font = '8px "Press Start 2P", monospace'; ctx.textAlign = 'center';
      ctx.fillStyle = '#000'; ctx.fillText(t, W / 2 + 1, y + 1); ctx.fillStyle = c || '#e4e9eb'; ctx.fillText(t, W / 2, y);
    }
    function update(dt, dead){
      bg.forEach(s => { s.y += s.s * (st.speed * .6) * dt; if (s.y > H){ s.y = 0; s.x = Math.random() * W; } });
      st.parts.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 60 * dt; p.l -= dt * 1.2; });
      st.parts = st.parts.filter(p => p.l > 0);
      if (dead) return;
      const sp = 90;
      if (keys.ArrowLeft || keys.a || held.l) st.x -= sp * dt;
      if (keys.ArrowRight || keys.d || held.r) st.x += sp * dt;
      if (dragX !== null) st.x += (dragX - st.x) * Math.min(1, dt * 12);
      st.x = Math.max(5, Math.min(W - 5, st.x));
      st.score += dt * 12; st.speed += dt * 1.4;
      st.spawn -= dt;
      if (st.spawn <= 0){ st.rocks.push({x:Math.random() * (W - 6) + 3, y:-6, v:st.speed * (.8 + Math.random() * .6)}); st.spawn = Math.max(.18, .8 - st.speed / 220); }
      st.gspawn -= dt;
      if (st.gspawn <= 0){ st.gems.push({x:Math.random() * (W - 10) + 5, y:-6, v:st.speed * .7}); st.gspawn = 1.6 + Math.random() * 1.5; }
      const sy = H - 16;
      st.rocks.forEach(r => r.y += r.v * dt);
      st.gems.forEach(g => g.y += g.v * dt);
      for (const r of st.rocks){ if (Math.abs(r.x - st.x) < 6 && Math.abs(r.y + 2 - (sy + 4)) < 6){ return end(); } }
      st.gems = st.gems.filter(g => {
        if (Math.abs(g.x - st.x) < 7 && Math.abs(g.y - (sy + 4)) < 7){
          st.score += 50; flash = .25; gemCount++;
          if (gemCount % 5 === 0) Cat.say(`${gemCount} STARS! +${gemCount * 50}`, 1300);
          for (let i = 0; i < 10; i++) st.parts.push({x:g.x, y:g.y, vx:(Math.random() - .5) * 60, vy:(Math.random() - .5) * 60, l:.6, m:1});
          return false;
        }
        return g.y < H + 6;
      });
      st.rocks = st.rocks.filter(r => r.y < H + 6);
      if (flash > 0) flash -= dt;
    }
    function draw(){
      ctx.fillStyle = flash > 0 ? '#06231a' : '#020405'; ctx.fillRect(0, 0, W, H);
      bg.forEach(s => { ctx.fillStyle = s.s > .7 ? '#dfe5e8' : '#3a4a4f'; ctx.fillRect(Math.round(s.x), Math.round(s.y), 1, s.s > .85 ? 2 : 1); });
      st.gems.forEach(g => {
        const blink = Math.floor(performance.now() / 150) % 2;
        ctx.fillStyle = '#4ef0b4'; ctx.fillRect(g.x - 1, g.y - 3, 2, 6); ctx.fillRect(g.x - 3, g.y - 1, 6, 2);
        if (blink){ ctx.fillStyle = '#c9ffe9'; ctx.fillRect(g.x - 1, g.y - 1, 2, 2); }
      });
      st.rocks.forEach(r => sprite(ROCK, r.x - 2.5, r.y - 2.5));
      if (!over) sprite(SHIP, st.x - 4.5, H - 16);
      st.parts.forEach(p => { ctx.globalAlpha = Math.max(0, p.l); ctx.fillStyle = p.m ? '#4ef0b4' : (Math.random() < .5 ? '#dfe5e8' : '#4ef0b4'); ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1); });
      ctx.globalAlpha = 1;
      if (running && !over){ ctx.fillStyle = '#4ef0b4'; ctx.fillRect(st.x - 1, H - 6, 2, 2 + (Math.floor(performance.now() / 60) % 2)); }
      elScore.textContent = fmt(st.score);
    }
    function loop(now){
      if (!running) return;
      const dt = Math.min(.05, (now - last) / 1000); last = now;
      update(dt); if (!running) return; draw();
      requestAnimationFrame(loop);
    }
    function attract(){
      draw();
      text('ASTRO DODGE', 70, '#4ef0b4');
      if (Math.floor(performance.now() / 500) % 2) text('INSERT COIN', 112);
      ctx.font = '6px "Press Start 2P", monospace'; ctx.fillStyle = '#5e6a6f'; ctx.textAlign = 'center'; ctx.fillText('AVOID ROCKS  GRAB STARS', W / 2, 150);
    }
    let cabOnScreen = true;
    new IntersectionObserver(([e]) => cabOnScreen = e.isIntersecting).observe(cab);
    (function idle(){ if (cabOnScreen && !document.hidden && !running && !over && st.score === 0){ update(1 / 60, true); attract(); } requestAnimationFrame(idle); })();

    btn.addEventListener('click', () => over ? start() : toggle());
    addEventListener('keydown', e => {
      const dlg = $('#evd'); if (dlg && dlg.classList.contains('open')) return; // event briefing open: keys are for the dialog
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const r = cab.getBoundingClientRect(), onScreen = r.top < innerHeight && r.bottom > 0;
      if (!onScreen || !state.started) return;
      if (['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(k)){ keys[k] = true; if (running) e.preventDefault(); }
      if (k === ' ' && document.activeElement === document.body || k === ' ' && running){ e.preventDefault(); over ? start() : toggle(); }
    });
    addEventListener('keyup', e => { keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = false; });
    const hold = (el, dir) => {
      const on = e => { e.preventDefault(); held[dir] = true; el.classList.add('down'); if (!running && !over) start(); };
      const off = () => { held[dir] = false; el.classList.remove('down'); };
      el.addEventListener('pointerdown', on); ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => el.addEventListener(t, off));
    };
    hold($('#gL'), 'l'); hold($('#gR'), 'r');
    const toX = e => { const r = cv.getBoundingClientRect(); return (e.clientX - r.left) / r.width * W; };
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); dragX = toX(e); if (!running) over ? start() : (st.score ? toggle() : start()); });
    cv.addEventListener('pointermove', e => { if (dragX !== null) dragX = toX(e); });
    ['pointerup', 'pointercancel'].forEach(t => cv.addEventListener(t, () => dragX = null));
  })();
}
