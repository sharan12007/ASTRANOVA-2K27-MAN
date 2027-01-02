/**
 * Sponsor holo cards: spring-driven tilt and light. Cards are rendered by React.
 * Ported from the original site's inline script; behaviour is unchanged.
 */
import { $$, $, reduce, clamp } from '../shared/dom';
import { SPONSORS } from '@/content/sponsors';

/** @param {import('./types').HomeContext} ctx */
export function initSponsors(ctx) {
  const { Cat, state } = ctx;
  (function sponsorCards(){
    const grid = $('#sponGrid'); if (!grid) return;

    $$('.pc', grid).forEach((root, n) => {
      // The CONTACT link itself opens the ready email (Gmail on computers, mail app on phones).
      root.querySelector('.pc__contact').addEventListener('click', () => {
        Cat.log(`SPONSOR CONTACT · ${SPONSORS[n].name.toUpperCase()}`, {bubble:'CHECK YOUR MAIL!'});
      });
      // spring-driven tilt / light, same maths as the original component
      const size = {width:root.offsetWidth, height:root.offsetHeight};
      const x = {p:0, v:0, target:0}, y = {p:0, v:0, target:0}, light = {p:0, target:0};
      const STR = 12, DEPTH = 8;
      let raf = 0, last = 0, slowUntil = 0, touchId = null;
      const write = () => {
        const angle = reduce ? 0 : STR, tilt = Math.min(1, Math.hypot(x.p, y.p)), st = root.style;
        st.setProperty('--pc-light-x', `${((x.p + 1) * .5 * size.width).toFixed(1)}px`);
        st.setProperty('--pc-light-y', `${((y.p + 1) * .5 * size.height).toFixed(1)}px`);
        st.setProperty('--pc-pointer-x', `${((x.p + 1) * 50).toFixed(2)}%`);
        st.setProperty('--pc-pointer-y', `${((y.p + 1) * 50).toFixed(2)}%`);
        st.setProperty('--pc-band-x', `${(50 + x.p * 15).toFixed(2)}%`);
        st.setProperty('--pc-band-y', `${(50 + y.p * 15).toFixed(2)}%`);
        st.setProperty('--pc-rotate-x', `${(y.p * angle).toFixed(3)}deg`);
        st.setProperty('--pc-rotate-y', `${(-x.p * angle).toFixed(3)}deg`);
        st.setProperty('--pc-shift-x', `${(x.p * (reduce ? 0 : DEPTH)).toFixed(2)}px`);
        st.setProperty('--pc-shift-y', `${(y.p * (reduce ? 0 : DEPTH)).toFixed(2)}px`);
        st.setProperty('--pc-reach', tilt.toFixed(4));
        st.setProperty('--pc-tilt', (tilt * light.p).toFixed(4));
        st.setProperty('--pc-active', light.p.toFixed(4));
      };
      const frame = now => {
        const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
        const slow = now < slowUntil, k = slow ? 24 : 120, d = slow ? 9 : 16;
        const steps = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / steps;
        for (let i = 0; i < steps; i++) for (const a of [x, y]){ a.v += (k * (a.target - a.p) - d * a.v) * h; a.p += a.v * h; }
        const tau = light.target > light.p ? .18 : slow ? .9 : .45;
        light.p += (light.target - light.p) * (1 - Math.exp(-dt / tau));
        write();
        const moving = Math.abs(x.target - x.p) > .0005 || Math.abs(y.target - y.p) > .0005 || Math.abs(x.v) > .0005 || Math.abs(y.v) > .0005 || Math.abs(light.target - light.p) > .002;
        if (moving) raf = requestAnimationFrame(frame);
        else { x.p = x.target; y.p = y.target; light.p = light.target; write(); raf = 0; }
      };
      const wakeUp = () => { if (raf) return; last = performance.now(); raf = requestAnimationFrame(frame); };
      const aim = (nx, ny, on = true) => { x.target = clamp(nx, -1, 1); y.target = clamp(ny, -1, 1); light.target = on ? 1 : 0; slowUntil = 0; wakeUp(); };
      const aimAt = e => { const r = root.getBoundingClientRect(); if (!r.width) return; aim((e.clientX - r.left) / r.width * 2 - 1, (e.clientY - r.top) / r.height * 2 - 1); };
      const release = () => aim(0, 0, false);
      root.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') aimAt(e); });
      root.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.pointerId === touchId) aimAt(e); });
      root.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') release(); });
      root.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; touchId = e.pointerId; aimAt(e); });
      const up = e => { if (e.pointerId !== touchId) return; touchId = null; release(); };
      root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
      new ResizeObserver(() => { size.width = root.offsetWidth; size.height = root.offsetHeight; write(); }).observe(root);
      write();
      // intro: each card catches the light once when it scrolls in
      if (!reduce) new IntersectionObserver((es, o) => es.forEach(e => {
        if (!e.isIntersecting) return; o.disconnect();
        setTimeout(() => { x.p = .62; y.p = -.55; light.p = 1; slowUntil = performance.now() + 1400; write(); wakeUp(); }, 200 + n * 120);
      }), {threshold:.4}).observe(root);
    });
  })();
}
