'use client';

import { useState } from 'react';
import type { Data } from '@/lib/api';
import { dateTime } from '@/lib/ui';
import { ProjectLinks } from './HackathonTeams';

const PLACES: [number, string][] = [
  [1, '🥇 1ST PLACE'],
  [2, '🥈 2ND PLACE'],
  [3, '🥉 3RD PLACE'],
];

/** The three places. Teams and visitors see them, with every project link, only after ANNOUNCE. */
export function HackathonWinners({
  d,
  act,
}: {
  d: Data;
  act: (action: string, value: unknown, okText: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const submitted = (d.teams as Data[]).filter((t) => t.submitted).sort((a, b) => String(a.team_name).localeCompare(String(b.team_name)));
  const winners = d.winners as Data[];
  const live = !!d.winners_at;

  async function run(action: string, value: unknown, okText: string) {
    setBusy(true);
    await act(action, value, okText);
    setBusy(false);
  }

  function choose(place: number, label: string, teamId: string) {
    if (live && !confirm('The winners are announced: this change shows on the AstraHack site at once. Change ' + label + '?')) return;
    run('winner_' + place, teamId, '✓ ' + label + ' SAVED' + (live ? '. The AstraHack site follows within a minute.' : '. Not announced yet.'));
  }

  function announce() {
    const missing = PLACES.filter(([n]) => !winners.some((w) => w.place === n)).map(([, l]) => l);
    const warn = missing.length ? 'NOT CHOSEN YET: ' + missing.join(', ') + '. ' : '';
    if (!confirm(warn + 'Announce the winners? Everyone on the AstraHack site will see the teams and all their project links.')) return;
    run('announce', true, '✓ ANNOUNCED. The AstraHack site shows the winners within a minute.');
  }

  return (
    <div>
      <p className="hint">
        {live
          ? 'ANNOUNCED ' + dateTime(d.winners_at) + ': everyone on the AstraHack site can see the winners and their links.'
          : 'Choose the three teams, then press ANNOUNCE WINNERS. Until then the AstraHack site shows three empty places. ' +
            'The links come from what each team submitted.'}
      </p>
      {PLACES.map(([place, label]) => {
        const id = winners.find((w) => w.place === place)?.team_id || '';
        const t = submitted.find((x) => x.team_id === id);
        return (
          <div className="hk-place" key={place}>
            <label>
              {label}
              <select value={id} disabled={busy} onChange={(e) => choose(place, label, e.target.value)}>
                <option value="">— NOT CHOSEN —</option>
                {submitted.map((x) => (
                  <option key={x.team_id} value={x.team_id}>
                    {x.team_name} · {x.project_title}
                  </option>
                ))}
              </select>
            </label>
            {t && (
              <p className="hint hk-links">
                <ProjectLinks t={t} />
              </p>
            )}
          </div>
        );
      })}
      {!submitted.length && <p className="hint">No team has submitted yet, so there is nobody to choose.</p>}
      <div className="row">
        <button className={'pbtn' + (live ? '' : ' mint')} type="button" disabled={live || busy || !winners.length} onClick={announce}>
          {live ? '✓ WINNERS ANNOUNCED' : 'ANNOUNCE WINNERS'}
        </button>
        {live && (
          <button className="pbtn ghost" type="button" disabled={busy} onClick={() => run('announce', false, '✓ HIDDEN AGAIN')}>
            HIDE AGAIN
          </button>
        )}
      </div>
    </div>
  );
}
