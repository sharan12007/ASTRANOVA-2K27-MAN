'use client';

import { useState, type MouseEvent } from 'react';
import '@/styles/pager.css';

/** Rows shown on one page of a staff list. */
export const PAGE_SIZE = 10;

/**
 * One page of a list that is already loaded, searched and filtered in full.
 * `view` names what is shown (tab, filter, search text): another view starts at page 1. A live update
 * keeps the page, or shows the last one if the list became shorter.
 */
export function usePager<T>(items: T[], view = '') {
  const [at, setAt] = useState({ view, page: 1 });
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const page = Math.min(at.view === view ? at.page : 1, pages);
  const from = (page - 1) * PAGE_SIZE;
  return {
    /** the rows of this page */
    rows: items.slice(from, from + PAGE_SIZE),
    /** rows before this page (for the # column) */
    from,
    page,
    pages,
    total: items.length,
    go: (n: number) => setAt({ view, page: n }),
  };
}

/** 1 … 4 [5] 6 … 12; 0 stands for the gap. */
function numbers(page: number, pages: number): number[] {
  const keep = [1, page - 1, page, page + 1, pages].filter((n) => n >= 1 && n <= pages);
  const out: number[] = [];
  [...new Set(keep)].forEach((n) => {
    const last = out[out.length - 1];
    if (last && n - last === 2) out.push(n - 1);
    else if (last && n - last > 2) out.push(0);
    out.push(n);
  });
  return out;
}

/** Page buttons. Put it right after the list: changing the page goes back to the top of that list. */
export function Pager({ p, label }: { p: Omit<ReturnType<typeof usePager>, 'rows'>; label: string }) {
  if (p.pages < 2) return null;
  const go = (n: number) => (e: MouseEvent<HTMLButtonElement>) => {
    const list = e.currentTarget.closest('nav')?.previousElementSibling;
    p.go(n);
    if (list && list.getBoundingClientRect().top < 0) list.scrollIntoView({ block: 'start' });
  };
  return (
    <nav className="pager no-print" aria-label={label + ' pages'}>
      <button type="button" disabled={p.page === 1} onClick={go(p.page - 1)}>
        ◀ PREV
      </button>
      {numbers(p.page, p.pages).map((n, i) =>
        n ? (
          <button
            key={n}
            type="button"
            className={n === p.page ? 'on' : undefined}
            aria-label={'Page ' + n}
            aria-current={n === p.page ? 'page' : undefined}
            onClick={go(n)}
          >
            {n}
          </button>
        ) : (
          <span key={'gap' + i}>…</span>
        ),
      )}
      <button type="button" disabled={p.page === p.pages} onClick={go(p.page + 1)}>
        NEXT ▶
      </button>
      <p className="hint" aria-live="polite">
        {p.from + 1}–{Math.min(p.from + PAGE_SIZE, p.total)} OF {p.total}
      </p>
    </nav>
  );
}
