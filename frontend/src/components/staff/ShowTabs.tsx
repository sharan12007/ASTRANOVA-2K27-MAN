'use client';

/** Buttons that choose which teams a list shows, each with its count. */
export function ShowTabs({
  label,
  value,
  set,
  items,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  items: [string, string, number][];
}) {
  return (
    <div className="seg no-print" role="group" aria-label={label} style={{ margin: '0 0 12px' }}>
      {items.map(([v, text, n]) => (
        <button key={v} type="button" className={value === v ? 'on' : undefined} aria-pressed={value === v} onClick={() => set(v)}>
          {text} · {n}
        </button>
      ))}
    </div>
  );
}
