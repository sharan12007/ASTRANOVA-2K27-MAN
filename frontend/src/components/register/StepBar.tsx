'use client';

/** The five registration steps, shown at the top of the register and team pages. */
export type StepKey = 'profile' | 'team' | 'pass' | 'pay' | 'events';
export type StepState = 'done' | 'todo' | 'skip';

export const STEPS: { key: StepKey; label: string }[] = [
  { key: 'profile', label: 'PROFILE' },
  { key: 'team', label: 'TEAM' },
  { key: 'pass', label: 'PASS' },
  { key: 'pay', label: 'PAY' },
  { key: 'events', label: 'EVENTS' },
];

interface Props {
  current: StepKey;
  state: Partial<Record<StepKey, StepState>>;
  /** a step can be opened (go back, or forward to a step that is ready); unset = not clickable */
  onGo?: (k: StepKey) => void;
  canGo?: (k: StepKey) => boolean;
}

/**
 * "1 PROFILE · 2 TEAM · 3 PASS · 4 PAY · 5 EVENTS": the current step is lit, done steps have a tick,
 * a skipped step (TEAM when playing alone) says SOLO. Pressing a step opens it; nothing typed is lost.
 */
export function StepBar({ current, state, onGo, canGo }: Props) {
  const at = STEPS.findIndex((s) => s.key === current);
  return (
    <nav className="stepbar no-print" aria-label="Registration steps">
      <ol>
        {STEPS.map((s, i) => {
          const st = state[s.key] || 'todo';
          const now = s.key === current;
          const open = !!onGo && !now && (canGo ? canGo(s.key) : true);
          const cls = ['st', now ? 'now' : '', st, i < at ? 'past' : ''].filter(Boolean).join(' ');
          const mark = st === 'done' ? '✓' : st === 'skip' ? '–' : String(i + 1);
          const body = (
            <>
              <i aria-hidden="true">{mark}</i>
              <span>{st === 'skip' && s.key === 'team' ? 'SOLO' : s.label}</span>
            </>
          );
          return (
            <li key={s.key} className={cls} aria-current={now ? 'step' : undefined}>
              {open ? (
                <button type="button" onClick={() => onGo!(s.key)} aria-label={`Step ${i + 1}: ${s.label}${st === 'done' ? ' (done)' : ''}`}>
                  {body}
                </button>
              ) : (
                <span className="b" aria-label={`Step ${i + 1}: ${s.label}${now ? ' (now)' : st === 'done' ? ' (done)' : ''}`}>
                  {body}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
