'use client';

import { useCallback, useEffect, useState } from 'react';
import { getConfig } from '@/lib/config';
import { getClient, onUserChange } from '@/lib/auth';

/**
 * Pass desk, signed-in part: my form registrations (waiting / approved / rejected),
 * team requests to accept, and my teams (link to the team QR page).
 * The team and its QR exist only after an admin approves the payment.
 */
interface Reg {
  id: string;
  pass_title: string;
  team_name: string;
  status: 'pending' | 'approved' | 'rejected';
  reason: string | null;
  submitted_at: string;
  team_id: string | null;
  utr: string;
}
interface Team {
  id: string;
  name: string;
  role: string;
  passes: string;
}
interface Invite {
  team_id: string;
  team_name: string;
  captain_name: string | null;
  passes: string;
}
interface State {
  regs: Reg[];
  teams: Team[];
  invites: Invite[];
}

const when = (ts: string) =>
  new Date(ts).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

async function call(path: string, method = 'GET') {
  const s = (await getClient()?.auth.getSession())?.data.session;
  if (!s) return null;
  const res = await fetch(getConfig().apiBase + path, { method, headers: { Authorization: 'Bearer ' + s.access_token } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'request failed');
  return data;
}

export function MyStatus() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [st, setSt] = useState<State | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try {
      const [r, t, i] = await Promise.all([call('/api/me/registrations'), call('/api/me/teams'), call('/api/me/invites')]);
      setSt({ regs: r?.registrations || [], teams: t?.teams || [], invites: i?.invites || [] });
      setErr('');
    } catch (e) {
      setErr(String((e as Error).message || e).toUpperCase());
    }
  }, []);

  useEffect(
    () =>
      onUserChange((u) => {
        setSignedIn(!!u);
        if (u) load();
        else setSt(null);
      }),
    [load],
  );

  async function answer(teamId: string, verb: 'accept' | 'decline') {
    setBusy(teamId);
    try {
      await call(`/api/teams/${encodeURIComponent(teamId)}/${verb}`, 'POST');
      await load();
    } catch (e) {
      setErr(String((e as Error).message || e).toUpperCase());
    }
    setBusy('');
  }

  if (signedIn === null) return null;
  if (!signedIn) {
    return (
      <div className="box mine">
        <b>ALREADY REGISTERED?</b>
        <p>Sign in with the Google account (email) you gave in the form to see your payment status and, once approved, your team QR.</p>
        <a className="pbtn" href="/profile.html?next=passes.html">
          ▶ SIGN IN
        </a>
      </div>
    );
  }
  const empty = st && !st.regs.length && !st.teams.length && !st.invites.length;
  return (
    <div className="box mine">
      <b>MY REGISTRATIONS</b>
      {err && <p className="msg err">{err}</p>}
      {!st && !err && <p>LOADING…</p>}
      {empty && <p>Nothing yet for this Google account. Fill a pass form with this same email, and it shows up here.</p>}
      {st?.invites.map((i) => (
        <div className="row-item" key={'i' + i.team_id}>
          <div>
            <span className="tag wait">TEAM REQUEST</span>
            <strong>{i.team_name}</strong>
            <small>
              {i.captain_name ? 'Captain ' + i.captain_name + ' · ' : ''}
              {i.passes}
            </small>
          </div>
          <div className="acts">
            <button className="pbtn mint" type="button" disabled={busy === i.team_id} onClick={() => answer(i.team_id, 'accept')}>
              ACCEPT
            </button>
            <button className="pbtn ghost" type="button" disabled={busy === i.team_id} onClick={() => answer(i.team_id, 'decline')}>
              DECLINE
            </button>
          </div>
        </div>
      ))}
      {st?.teams.map((t) => (
        <div className="row-item" key={'t' + t.id}>
          <div>
            <span className="tag ok">✓ TEAM {t.role === 'captain' ? '· CAPTAIN' : ''}</span>
            <strong>{t.name}</strong>
            <small>{t.passes || 'No pass yet'}</small>
          </div>
          <div className="acts">
            <a className="pbtn mint" href={'/team.html?team_id=' + encodeURIComponent(t.id)}>
              ▶ TEAM QR
            </a>
          </div>
        </div>
      ))}
      {st?.regs
        .filter((r) => r.status !== 'approved')
        .map((r) => (
          <div className="row-item" key={r.id}>
            <div>
              <span className={r.status === 'pending' ? 'tag wait' : 'tag bad'}>
                {r.status === 'pending' ? '⏳ PAYMENT UNDER REVIEW' : '✕ REJECTED'}
              </span>
              <strong>
                {r.pass_title} · {r.team_name}
              </strong>
              <small>
                Sent {when(r.submitted_at)} · UTR {r.utr}
                {r.status === 'pending' ? ' · Your QR appears here once an admin approves the payment.' : ''}
                {r.status === 'rejected' && r.reason ? ' · Reason: ' + r.reason : ''}
              </small>
            </div>
          </div>
        ))}
    </div>
  );
}
