/**
 * Event cards: detail dialog (mission briefing), 3D tilt, and filter tabs. Cards are rendered by React.
 * Ported from the original site's inline script; behaviour is unchanged.
 */
import { $$, $, reduce } from '../shared/dom';
import { EVENTS, LABEL } from '@/content/events';
import { iconSVG } from '@/content/icons';
import { passForEvent } from '@/content/passes';
import { getOffer, passPrice } from '@/lib/offer';

/** @param {import('./types').HomeContext} ctx */
export function initEvents(ctx) {
  const { Cat, state } = ctx;
  const cards = $$('#evGrid .card');

  /* EVENT DETAIL — ENTER on a card (or a schedule checkpoint) opens the full briefing.
     Its REGISTER button hands over to the registration dialog (that listener runs later). */
  (function eventDetails(){
    const m = $('#evd'), box = $('#evdBox'), body = $('#evdBody');
    const byId = id => EVENTS.find(e => e.id === id);
    const sec = (h, html) => `<section class="evd-sec"><h5>${h}</h5>${html}</section>`;
    const list = a => `<ul class="evd-list">${a.map(x => Array.isArray(x) ? `<li><b>${x[0]}:</b> ${x[1]}</li>` : `<li>${x}</li>`).join('')}</ul>`;
    // Which pass the event needs (the REGISTER button opens the pass desk at that pass).
    const passLine = e => {
      const p = passForEvent(e.id);
      if (!p) return '';
      const { offer } = getOffer(), price = passPrice(p.id);
      const tag = offer && price.was ? `<span class="eb-tag">${offer.label}</span><br>` : '';
      const was = price.was ? `<s class="was"><span class="sr-off">Original price </span>${price.was}</s>` : '';
      return `<p class="evd-pass">${tag}NEEDS THE <b>${p.title}</b> · ${was}<b>${price.now}</b> PER PERSON · REGISTER OPENS THE PASS DESK</p>`;
    };
    let lastFocus = null;
    function render(e){
      const card = $(`#evGrid .card[data-evd="${e.id}"] .lvl`); // same level number the card shows right now
      const lvl = card ? card.textContent : 'LV.' + String(EVENTS.indexOf(e) + 1).padStart(2, '0');
      const inr = n => '₹' + n.toLocaleString('en-IN');
      const meta = [['WHEN', e.when], ['TEAM', e.team], ['FORMAT', e.format], ['PLATFORM', e.platform],
        ['PRIZES', e.prize && `1ST ${inr(e.prize[0])} | 2ND ${inr(e.prize[1])}` + (e.prize[2] ? ` | 3RD ${inr(e.prize[2])}` : '')]].filter(r => r[1]);
      return `
        <div class="evd-head${e.feat ? ' feat-' + e.feat : ''}">${iconSVG(e.i)}<div>
          <div class="card-top"><span class="lvl">${lvl}</span><span class="chip ${e.c}">${LABEL[e.c]}</span></div>
          <h3 id="evdName">${e.t}</h3>${e.tag ? `<p class="evd-tag">“${e.tag}”</p>` : ''}</div></div>
        ${e.note ? `<p class="reg-msg evd-note">${e.note}</p>` : ''}
        ${meta.length ? `<div class="sum">${meta.map(([k, v]) => `<div><span>${k}</span><b>${v.split(' | ').join('<br>')}</b></div>`).join('')}</div>` : ''}
        ${sec('BRIEFING', e.about.map(p => `<p>${p}</p>`).join(''))}
        ${e.domains ? sec('TRACKS & DOMAINS', list(e.domains)) : ''}
        ${e.rounds ? sec('ROUNDS', `<div class="evd-rounds">${e.rounds.map(r => `<div class="evd-round"><time>${r.when}</time><h6>${r.n}</h6>${r.p ? `<p>${r.p}</p>` : ''}</div>`).join('')}</div>`) : ''}
        ${e.rules ? sec(e.rulesTitle || 'HOW IT WORKS', list(e.rules)) : ''}
        ${e.example ? sec('EXAMPLE', `<p class="evd-team"><b>HOST:</b> ${e.example[0]}<br><b>PLAYER:</b> ${e.example[1]}</p>`) : ''}
        ${e.judge ? sec('JUDGING', `<p>${e.judge}</p>`) : ''}
        ${e.tests ? sec('WHAT IT TESTS', `<p>${e.tests}</p>`) : ''}
        ${e.split ? sec('TEAM SIZE', `<p class="evd-team">${e.split}</p>`) : ''}
        ${passLine(e)}
        <div class="evd-cta"><button class="pbtn mint" type="button" data-reg="${e.t}" data-ev="${e.id}">${passForEvent(e.id) ? '▶ REGISTER' : '▶ SEE PASSES'}</button><button class="pbtn ghost" type="button" data-evd-close>◀ BACK</button></div>`;
    }
    function open(id){
      const e = byId(id); if (!e || m.classList.contains('open')) return;
      lastFocus = document.activeElement;
      body.innerHTML = render(e); box.scrollTop = 0;
      m.hidden = false; m.classList.remove('closing'); void m.offsetWidth; m.classList.add('open');
      document.body.classList.add('locked');
      setTimeout(() => { const x = $('.reg-x', m); x && x.focus({preventScroll:true}); }, 360);
      setTimeout(() => Cat.hold(box), 250);
      Cat.log(`MISSION BRIEFING · ${e.t}`, {type:'info', bubble:'READ THE RULES!'});
    }
    function close(){
      if (!m.classList.contains('open')) return;
      m.classList.add('closing'); m.classList.remove('open');
      document.body.classList.remove('locked');
      Cat.hold(null);
      setTimeout(() => { m.hidden = true; m.classList.remove('closing'); }, reduce ? 0 : 320);
      lastFocus && lastFocus.focus && lastFocus.focus({preventScroll:true});
    }
    document.addEventListener('click', e => {
      if (!m.contains(e.target) && e.target.closest('[data-reg]')) return; // a card's own REGISTER: not the briefing
      const t = e.target.closest('[data-evd]');
      if (t){ e.preventDefault(); open(t.dataset.evd); return; }
      if (!m.contains(e.target)) return;
      if (e.target.closest('[data-evd-close]') || e.target.closest('[data-reg]')) close(); // REGISTER: close, then the registration dialog opens
    });
    document.addEventListener('keydown', e => {
      const t = e.target.closest && e.target.closest('[data-evd]');
      if (t && e.target.closest('[data-reg]')) return; // Enter on a card's REGISTER presses it
      if (t && t.tagName !== 'A' && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); open(t.dataset.evd); }
    });
    m.addEventListener('keydown', e => {
      if (e.key === 'Escape'){ e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return;
      const f = $$('button', m).filter(x => !x.disabled);
      const first = f[0], lastEl = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first){ e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && document.activeElement === lastEl){ e.preventDefault(); first.focus(); }
    });
  })();
  // 3D halo tilt
  if (!reduce) cards.forEach(card => {
    let raf = 0;
    card.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      const r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        card.classList.add('tilt');
        card.style.setProperty('--ry', ((x - .5) * 22).toFixed(2) + 'deg');
        card.style.setProperty('--rx', ((.5 - y) * 18).toFixed(2) + 'deg');
        card.style.setProperty('--lift', '30px');
        card.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
        card.style.setProperty('--my', (y * 100).toFixed(1) + '%');
      });
    });
    card.addEventListener('pointerleave', () => {
      cancelAnimationFrame(raf);
      card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg'); card.style.setProperty('--lift', '0px');
      card.style.transition = 'transform .5s cubic-bezier(.2,.9,.2,1.2),border-color .2s,box-shadow .3s';
      setTimeout(() => { card.classList.remove('tilt'); card.style.transition = ''; }, 500);
    });
  });
  $$('#events .tab').forEach(tab => tab.addEventListener('click', () => {
    if (tab.getAttribute('aria-selected') === 'true') return;
    $$('#events .tab').forEach(t => t.setAttribute('aria-selected', t === tab));
    const f = tab.dataset.f, show = c => f === 'all' || c.dataset.c === f;
    cards.forEach(c => { if (!show(c) && !c.classList.contains('hide')) c.classList.add('out'); });
    setTimeout(() => {
      let k = 0, lv = 0;
      cards.forEach(c => {
        c.classList.remove('out');
        if (!show(c)){ c.classList.add('hide'); return; }
        if (c.dataset.c !== 'test') $('.lvl', c).textContent = 'LV.' + String(++lv).padStart(2, '0'); // levels count from 01 in every filter
        c.classList.remove('hide', 'in'); void c.offsetWidth;
        c.style.setProperty('--d', (k++ * 70) + 'ms'); c.classList.add('in');
      });
      $('#evEmpty').hidden = k > 0; // NON-TECH has no published events yet
      Cat.log(`FILTER → ${tab.textContent.trim()} · ${k} LEVELS`, {type:'info', bubble:`${k} LEVELS FOUND`, el:tab});
    }, reduce ? 0 : 240);
  }));

}
