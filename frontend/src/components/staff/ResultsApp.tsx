'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getUser } from '@/lib/auth';
import { call, type Data } from '@/lib/api';
import { useLive } from '@/lib/live';
import { dateTime, isHttp, NO_MSG, storeGet, storeSet, time, upper, type Msg } from '@/lib/ui';
import { Pager, usePager } from './Pager';
import { MsgLine, SignedAs } from './StaffHeader';

const LABEL: Record<string, string> = {
  qualified: '🏆 QUALIFIED',
  not_qualified: 'NOT QUALIFIED',
  disqualified: '⛔ DISQUALIFIED',
};

/** Results for coordinators: mark each entry of a round, then publish to the teams. Updates live. */
export function ResultsApp() {
  const [view, setView] = useState<'loading' | 'no' | 'main'>('loading');
  const [noMsg, setNoMsg] = useState('Sign in with the Google account the admin made coordinator for your event.');
  const [me, setMe] = useState('');
  const [opts, setOpts] = useState<[string, string][]>([]);
  const [pick, setPick] = useState('');
  const [d, setD] = useState<Data | null>(null);
  const [m, setM] = useState<Msg>(NO_MSG);
  const [busy, setBusy] = useState('');
  const [q, setQ] = useState('');
  const pickRef = useRef('');

  const path = (p: string) => {
    const [e, r] = p.split('|');
    return '/api/results/' + encodeURIComponent(e) + '/' + r;
  };

  const load = useCallback(async () => {
    const p = pickRef.current;
    if (!p) return;
    storeSet('astra_results_pick', p);
    const r = await call(path(p));
    if (pickRef.current !== p) return; // another round was chosen meanwhile
    if (!r.ok) return setM({ text: upper(r.data.error), kind: 'err' });
    setD(r.data);
  }, []);

  useEffect(() => {
    (async () => {
      let user = null;
      try {
        user = await getUser();
      } catch {
        /* signed out */
      }
      if (!user) return setView('no');
      const r = await call('/api/staff/me');
      if (!r.ok) {
        setNoMsg(upper(r.data.error));
        return setView('no');
      }
      const events = (r.data.events as Data[]).filter((e) => e.can_judge);
      if (!events.length) {
        setNoMsg(
          r.data.role === 'coordinator'
            ? 'You are a coordinator, but no event is ticked for you. Ask the admin to tick your event on the admin page.'
            : 'Your account is a ' + String(r.data.role).toUpperCase() + '. Only coordinators approve results. Ask the admin to change your role to COORDINATOR.',
        );
        return setView('no');
      }
      setMe(r.data.email);
      const o = events.flatMap((e) =>
        (e.rounds as Data[]).map((rd) => [e.id + '|' + rd.round_no, e.title + ' · ' + rd.name] as [string, string]),
      );
      setOpts(o);
      const wanted = new URLSearchParams(location.search).get('pick');
      const has = (v: string | null) => !!v && o.some((x) => x[0] === v);
      const saved = has(wanted) ? wanted : storeGet('astra_results_pick');
      const p = has(saved) ? (saved as string) : o[0][0];
      pickRef.current = p;
      setPick(p);
      setView('main');
      await load();
    })().catch(() => setView('no'));
  }, [load]);

  // A check-in on the scanner, another coordinator's mark, a publish: shown at once.
  useLive(['entry_rounds', 'entries', 'entry_members', 'event_rounds', 'hackathon_submissions', 'teams', 'team_people'], load, undefined, view === 'main');

  async function setResult(entryId: string, result: string) {
    const p = pick;
    setBusy(entryId + result);
    const r = await call(path(p), { method: 'POST', body: { entry_id: entryId, result: result || null } });
    setBusy('');
    if (pickRef.current !== p) return; // another round was chosen meanwhile: keep that round on screen
    if (!r.ok) return setM({ text: upper(r.data.error), kind: 'err' });
    setM({ text: '✓ SAVED', kind: 'ok' });
    setD(r.data);
  }

  async function publish() {
    const on = !(d && d.round.published_at);
    if (on && !confirm('Publish this round? Teams will see their result in the app.')) return;
    const r = await call(path(pick) + '/publish', { method: 'POST', body: { published: on } });
    if (!r.ok) return setM({ text: upper(r.data.error), kind: 'err' });
    setM({ text: on ? '✓ PUBLISHED' : 'UNPUBLISHED', kind: 'ok' });
    setD(r.data);
  }

  // Search and pages only change what is shown: every mark is saved at once, and the count and the limit cover all entries.
  const s = q.trim().toLowerCase();
  const entries = (d?.entries as Data[]) || [];
  const shown = entries.filter(
    (e) =>
      !s ||
      [e.team_name, e.team_id, e.submission?.project_title, ...(e.members as string[])].some((v) =>
        String(v ?? '').toLowerCase().includes(s),
      ),
  );
  const pager = usePager(shown, pick + '|' + s);

  if (view === 'loading')
    return (
      <div className="box">
        <p className="loading">LOADING…</p>
      </div>
    );
  if (view === 'no')
    return (
      <div className="box">
        <p className="kicker">{'// NO ACCESS'}</p>
        <h1>Results are for coordinators</h1>
        <p className="lead">{noMsg}</p>
        <a className="pbtn mint" href="/profile?next=results.html">
          ▶ SIGN IN WITH GOOGLE
        </a>
        <SignedAs page="results" />
      </div>
    );

  const rd = d?.round;
  return (
    <div>
      <div className="box">
        <p className="kicker">
          {'// RESULTS · '}
          <span>{me}</span>
        </p>
        <label>
          EVENT AND ROUND{' '}
          <select
            value={pick}
            onChange={(e) => {
              pickRef.current = e.target.value;
              setPick(e.target.value);
              setD(null);
              setQ('');
              load();
            }}
          >
            {opts.map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <p className="hint">
          {rd
            ? (rd.online ? 'ONLINE ROUND: every entry of the event is listed. ' : 'Entries checked in on the scanner. ') +
              'Qualified: ' + d.qualified + (rd.max_qualifiers ? ' / ' + rd.max_qualifiers : '') +
              (rd.max_qualifiers ? '' : ' (last round: mark winners as qualified, or leave blank)') +
              (rd.published_at ? ' · PUBLISHED ' + dateTime(rd.published_at) : ' · NOT PUBLISHED')
            : ''}
        </p>
        <div className="row">
          <button className="pbtn mint" type="button" onClick={publish}>
            {rd && rd.published_at ? 'UNPUBLISH' : 'PUBLISH TO TEAMS'}
          </button>
          <button className="pbtn ghost" type="button" onClick={load}>
            REFRESH
          </button>
        </div>
        <MsgLine m={m} />
      </div>
      <div className="box">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search teams"
          placeholder="Search team, Team ID, player or project"
          style={{ margin: '0 0 14px' }}
        />
        <table className="list">
          <thead>
            <tr>
              <th>TEAM</th>
              <th>PLAYERS</th>
              <th>PLAYED</th>
              <th>RESULT</th>
            </tr>
          </thead>
          <tbody>
            {pager.rows.map((e) => (
              <tr key={e.id}>
                <td>
                  {e.team_name}
                  <br />
                  <span className="hint">
                    {e.team_id}
                    {e.label !== 'A' ? ' · ENTRY ' + e.label : ''}
                  </span>
                </td>
                <td>
                  {(e.members as string[]).map((n, i) => (
                    <span key={i}>
                      {i > 0 && <br />}
                      {n}
                    </span>
                  ))}
                  {e.submission ? (
                    <>
                      <br />
                      <span className="hint">
                        {e.submission.project_title} ·{' '}
                        {(
                          [
                            ['LIVE', e.submission.live_url],
                            ['GITHUB', e.submission.repo_url],
                            ['PPT', e.submission.ppt_url],
                          ] as [string, string][]
                        )
                          .filter((x) => isHttp(x[1]))
                          .map((x, i) => (
                            <span key={x[0]}>
                              {i > 0 && ' · '}
                              <a href={x[1]} target="_blank" rel="noopener noreferrer">
                                {x[0]}
                              </a>
                            </span>
                          ))}
                      </span>
                    </>
                  ) : e.submission === null ? (
                    <>
                      <br />
                      <span className="tag wait">NOT SUBMITTED</span>
                    </>
                  ) : null}
                </td>
                <td>{e.checked_in_at ? time(e.checked_in_at) : '—'}</td>
                <td>
                  <div className="rbtns">
                    {['qualified', 'not_qualified', 'disqualified'].map((k) => (
                      <button
                        key={k}
                        className={'small-btn' + (e.result === k ? ' on' + (k !== 'qualified' ? ' x' : '') : '')}
                        type="button"
                        disabled={busy === e.id + k}
                        onClick={() => setResult(e.id, k)}
                      >
                        {LABEL[k]}
                      </button>
                    ))}
                    {e.result && (
                      <button className="small-btn" type="button" disabled={busy === e.id} onClick={() => setResult(e.id, '')}>
                        CLEAR
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Pager p={pager} label="Teams" />
        {entries.length > 0 && !shown.length && <p className="hint">NO TEAM MATCHES.</p>}
        {d && !d.entries.length && (
          <p className="hint">No entries yet. For a desk round, entries appear here after they are checked in on the scanner.</p>
        )}
      </div>
    </div>
  );
}
