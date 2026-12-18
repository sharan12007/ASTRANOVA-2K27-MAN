/**
 * Marquee ticker whose speed and direction follow your scroll. Items are rendered by React.
 * Ported from the original site's inline script; behaviour is unchanged.
 */
import { $, reduce } from '../shared/dom';

/** @param {import('./types').HomeContext} ctx */
export function initTicker(ctx) {
  
  const track = $('#ticker');
  if (!reduce){
    let tx = 0, vel = -50, lyT = scrollY, lt = performance.now();
    (function tick(now){
      const dt = Math.min(.05, (now - lt) / 1000) || .016; lt = now;
      const sv = scrollY - lyT; lyT = scrollY;
      const dir = sv > 0 ? -1 : sv < 0 ? 1 : Math.sign(vel) || -1;
      const target = dir * (50 + Math.min(900, Math.abs(sv) / dt * .3));
      vel += (target - vel) * Math.min(1, dt * 3.5);
      tx += vel * dt;
      const half = track.scrollWidth / 2;
      if (half){ while (tx <= -half) tx += half; while (tx > 0) tx -= half; }
      track.style.transform = `translate3d(${tx.toFixed(1)}px,0,0)`;
      requestAnimationFrame(tick);
    })(lt);
  }
}
