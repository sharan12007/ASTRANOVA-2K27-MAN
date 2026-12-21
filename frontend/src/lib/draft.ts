'use client';
/**
 * Drafts: half-filled registration forms are kept in this browser (localStorage), so a refresh or a
 * closed tab loses nothing. One draft per key (e.g. per team); cleared when the step is done.
 *
 *   const [d, setD] = useDraft('team:AN27TM-…', { invite: '' });
 */
import { useCallback, useEffect, useRef, useState } from 'react';

const PREFIX = 'astra_draft:';
const MAX_AGE = 14 * 24 * 3600 * 1000; // older drafts are dropped

export function readDraft<T>(key: string): Partial<T> | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (!d || typeof d !== 'object' || Date.now() - Number(d.at || 0) > MAX_AGE) return null;
    return (d.v || null) as Partial<T> | null;
  } catch {
    return null;
  }
}

export function writeDraft(key: string, v: unknown) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify({ at: Date.now(), v }));
  } catch {
    /* private mode or full: the draft is simply not kept */
  }
}

export function clearDraft(key: string) {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    /* private mode */
  }
}

/**
 * State that is also saved as a draft. `key` may be '' until it is known (nothing is saved then);
 * when it becomes known, the saved draft is loaded over `initial`.
 */
export function useDraft<T extends object>(key: string, initial: T): [T, (patch: Partial<T> | ((d: T) => Partial<T>)) => void, () => void] {
  const [v, setV] = useState<T>(initial);
  const loaded = useRef('');
  const init = useRef(initial);

  useEffect(() => {
    if (!key || loaded.current === key) return;
    loaded.current = key;
    const d = readDraft<T>(key);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the draft is read once the browser (and the key) is known
    if (d) setV((cur) => ({ ...cur, ...d }));
  }, [key]);

  const set = useCallback(
    (patch: Partial<T> | ((d: T) => Partial<T>)) =>
      setV((cur) => {
        const next = { ...cur, ...(typeof patch === 'function' ? patch(cur) : patch) };
        if (key) writeDraft(key, next);
        return next;
      }),
    [key],
  );
  const clear = useCallback(() => {
    if (key) clearDraft(key);
    setV(init.current);
  }, [key]);
  return [v, set, clear];
}
