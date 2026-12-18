/**
 * Splits headings into words for the reveal animation.
 * Ported from the original site's inline script; behaviour is unchanged.
 */
import { $$, $ } from '../shared/dom';

/** @param {import('./types').HomeContext} ctx */
export function initSplitWords(ctx) {
  
  function splitWords(el){
    let wi = 0;
    const walk = node => [...node.childNodes].forEach(n => {
      if (n.nodeType === 3){
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(part => {
          if (!part) return;
          if (/^\s+$/.test(part)){ frag.appendChild(document.createTextNode(' ')); return; }
          const w = document.createElement('span'); w.className = 'w';
          const i = document.createElement('span'); i.textContent = part; i.style.setProperty('--i', wi++);
          w.appendChild(i); frag.appendChild(w);
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1 && n.tagName !== 'BR') walk(n);
    });
    walk(el);
  }
  $$('[data-fx="words"]').forEach(splitWords);
}
