/**
 * Committee page engine: Cosmo the cat, nav, and the hanging 3D ID cards.
 * React renders the crew tree (names are in the static HTML for search engines);
 * this module mounts a WebGL lanyard into each `.lan` box as it scrolls into view.
 */
import { $, $$ } from '../shared/dom';
import { createCat, exposeCat } from '../shared/cat';
import { COMMITTEE } from '@/content/committee';
import { createLanyard } from './lanyard';
import { BG, PX, VT, back, front, loadPhoto, strap } from './id-cards';

let booted = false;

export function initCommittee(){
  if (booted) return; // React StrictMode runs effects twice in development
  booted = true;
  const Cat = createCat();
  exposeCat(Cat);
  initNav(Cat);
  initCrew();
}

function initNav(Cat){
  const nav = $('#nav'), xp = $('#xp'), burger = $('#burger');
  function onScroll(){
    const h = document.documentElement.scrollHeight - innerHeight;
    xp.style.width = (h > 0 ? scrollY / h * 100 : 0) + '%';
    nav.classList.toggle('solid', scrollY > 40);
  }
  addEventListener('scroll', onScroll, {passive:true}); onScroll();
  burger.addEventListener('click', () => {
    const open = document.body.classList.toggle('menu-open');
    burger.setAttribute('aria-expanded', open);
    if (open) Cat.perch(burger, true);
  });
  $$('#links a').forEach(a => a.addEventListener('click', () => {
    document.body.classList.remove('menu-open'); burger.setAttribute('aria-expanded', false);
    Cat.log(`WARP → ${a.textContent.trim()}`, {bubble:'FOLLOW ME!'});
  }));
  Cat.start();
  setTimeout(() => Cat.log('GUILD HALL · MEET THE CREW', {bubble:'MEET THE CREW!'}), 4200);
  // Cosmo explains the ID cards (instead of a hint line on the page)
  setTimeout(() => Cat.say('TAP AN ID TO FLIP IT!', 2600), 6400);
  setTimeout(() => Cat.say('DRAG IT TO SWING IT!', 2600), 9400);
}

async function initCrew(){
  const grid = document.getElementById('crewGrid'); if (!grid) return;
  await Promise.race([Promise.all([document.fonts.load(PX(40)), document.fonts.load(VT(40))]), new Promise(r => setTimeout(r, 2500))]).catch(() => {});
  const strapImg = strap();
  const boxes = []; grid.querySelectorAll('.lan').forEach(b => boxes[+b.dataset.i] = b);
  const faces = await Promise.all(COMMITTEE.map(async (m, i) => { const p = await loadPhoto(m.photo); return {front:front(m, i, p), back:back(m)}; }));
  const cat = () => window.astraCat;
  const mount = (box, i) => {
    const m = COMMITTEE[i];
    box._lan = createLanyard(box, {
      frontImage:faces[i].front, backImage:faces[i].back, strapImage:strapImg,
      cardColor:BG, finish:'glossy', cornerRadius:.18, size:.7, // glossy: no rainbow foil over the photo, so it keeps its real colours strapLength:.42, strapWidth:.7, metal:'silver',
      gravity:1.6, damping:.7, // settles quickly on every device
      breeze:.25, intro:!box._seen,
      onFlip:isBack => cat() && cat().log(`${isBack ? 'FLIPPED' : 'FRONT'} · ${m.role}`, {bubble:isBack ? `${m.role}'S DETAILS!` : 'BACK TO FRONT', ms:1600})
    });
    box._seen = true;
    if (!box._lan){ // no WebGL: show the flat card instead
      const img = faces[i].front; img.className = 'lan-fallback'; box.appendChild(img);
      box.addEventListener('click', () => { const f = box.querySelector('canvas'); f.replaceWith(f === faces[i].front ? faces[i].back : faces[i].front); (f === faces[i].front ? faces[i].back : faces[i].front).className = 'lan-fallback'; });
    }
  };
  // Cards near the screen are built one per frame (never several in one scroll frame), and a card is only
  // taken down once it is far away, so scrolling back and forth does not rebuild it again and again.
  const queue = []; let pumping = 0;
  const pump = () => {
    pumping = 0;
    const box = queue.shift(); if (!box) return;
    if (box._near && box._lan === undefined) mount(box, boxes.indexOf(box));
    if (queue.length) pumping = requestAnimationFrame(pump);
  };
  const near = new IntersectionObserver(es => es.forEach(e => {
    const box = e.target; box._near = e.isIntersecting;
    if (e.isIntersecting && box._lan === undefined && !queue.includes(box)){ queue.push(box); if (!pumping) pumping = requestAnimationFrame(pump); }
  }), {rootMargin:'600px 0px'}); // ready before it scrolls into view
  const far = new IntersectionObserver(es => es.forEach(e => {
    const box = e.target;
    if (!e.isIntersecting && box._lan){ box._lan.destroy(); box._lan = undefined; }
  }), {rootMargin:'1000px 0px'});
  boxes.forEach(b => {
    near.observe(b); far.observe(b);
    b.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && b._lan){ e.preventDefault(); b._lan.flip(); } });
  });
}
