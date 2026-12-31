'use client';

import { useState } from 'react';
import type { Data } from '@/lib/api';
import { dateTime, isHttp } from '@/lib/ui';
import { Pager, usePager } from './Pager';
import { ShowTabs } from './ShowTabs';

export const ProjectLinks = ({ t }: { t: Data }) =>
  [
    ['LIVE', t.live_url],
    ['GITHUB', t.repo_url],
    ['PPT', t.ppt_url],
  ]
    .filter(([, u]) => isHttp(u))
    .map(([label, u], i) => (
      <span key={label}>
        {i > 0 && ' · '}
        <a href={u} target="_blank" rel="noopener noreferrer">
          {label}
        </a>
      </span>
    ));

const SHOW: [string, string, (t: Data) => boolean][] = [
  ['all', 'ALL TEAMS', () => true],
  ['approved', 'APPROVED', (t) => t.status === 'approved'],
  ['reg', 'REGISTERED', (t) => t.registered],
  ['sub', 'SUBMITTED', (t) => t.submitted],
  ['not', 'NOT SUBMITTED', (t) => t.status === 'approved' && !t.submitted],
];

/** Every team with a Hackathon Pass (approved or under review) and the project it sent. */
export function HackathonTeams({ teams }: { teams: Data[] }) {
  const [show, setShow] = useState('all');
  const [q, setQ] = useState('');
  const s = q.trim().toLowerCase();
  const pick = SHOW.find(([v]) => v === show)![2];
  const list = teams.filter(
    (t) =>
      pick(t) &&
      (!s ||
        [t.team_name, t.team_id, t.form_team_id, t.captain, t.captain_phone, t.captain_email, t.project_title].some((v) =>
          String(v ?? '').toLowerCase().includes(s),
        )),
  );
  const pager = usePager(list, show + '|' + s);

  return (
    <div>
      <ShowTabs
        label="Show hackathon teams"
        value={show}
        set={setShow}
        items={SHOW.map(([v, text, f]) => [v, text, teams.filter(f).length])}
      />
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Search hackathon teams"
        placeholder="Search team, Team ID, captain, mobile or project"
        style={{ margin: '0 0 12px' }}
      />
      <div className="scroll">
        <table className="list">
          <thead>
            <tr>
              <th>#</th>
              <th>TEAM</th>
              <th>CAPTAIN</th>
              <th>PASS</th>
              <th>PROJECT</th>
              <th>LINKS</th>
            </tr>
          </thead>
          <tbody>
            {list.length ? (
              pager.rows.map((t, i) => (
                <tr key={t.team_id}>
                  <td>{pager.from + i + 1}</td>
                  <td>
                    <b>{t.team_name || '(no name yet)'}</b>
                    <br />
                    <span className="hint">
                      {t.team_id} · {t.members} MEMBER{t.members === 1 ? '' : 'S'}
                    </span>
                  </td>
                  <td>
                    {t.captain || '—'}
                    <br />
                    <span className="hint">
                      {t.captain_phone || ''}
                      <br />
                      {t.captain_email}
                    </span>
                  </td>
                  <td>
                    {t.status === 'approved' ? (
                      <span className="tag ok">✓ APPROVED</span>
                    ) : (
                      <span className="tag wait">⏳ UNDER REVIEW</span>
                    )}
                    {t.registered && (
                      <>
                        <br />
                        <span className="tag ok">REGISTERED</span>
                      </>
                    )}
                  </td>
                  <td>
                    {t.submitted ? (
                      <>
                        {t.project_title}
                        <br />
                        <span className="hint">
                          {t.statement_id} · {t.statement_title}
                          <br />
                          {dateTime(t.updated_at)}
                        </span>
                      </>
                    ) : (
                      <span className="tag">NOT SUBMITTED</span>
                    )}
                  </td>
                  <td className="hk-links">
                    {t.submitted && (
                      <>
                        <ProjectLinks t={t} />
                        <br />
                        {t.in_sheet ? <span className="tag ok">IN SHEET</span> : <span className="tag wait">SHEET PENDING</span>}
                      </>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={6} className="hint">
                  NO TEAMS HERE.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager p={pager} label="Hackathon teams" />
    </div>
  );
}
