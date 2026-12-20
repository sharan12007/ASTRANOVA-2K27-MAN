'use client';

import { useCallback, useEffect, useState } from 'react';
import { getConfig } from '@/lib/config';
import { getClient, onUserChange } from '@/lib/auth';
import { EVENTS } from '@/content/events';
import { PASSES, passForEvent } from '@/content/passes';
import { WhatsAppGroups } from './WhatsAppGroups';

/**
 * Pass desk, signed-in part:
 *  - INBOX: team requests sent to me (accept one: the others are cancelled; one team per person);
 *  - MY TEAM: my team with its passes and payment status, or MAKE A TEAM (I become the captain);
 *  - older Google Form registrations, if any (waiting / rejected).
 * The team forms on the website first; the captain then chooses passes and pays on the team page.
 */
interface Reg {
  id: string;
  pass_id: string;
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
  pass_ids: string[];
  approved: boolean;
  paid: boolean;
  waiting: number;
}
interface Invite {
  team_id: string;
  team_name: string;
  captain_name: string | null;
  captain_college: string | null;
  passes: string;
  /** passes the team already has: joining means these are left to pay (price per person) */
  passes_due?: number;
  due_amount?: string;
}
interface State {
  regs: Reg[];
  teams: Team[];
  invites: Invite[];
  profileOk: boolean;
}

const when = (ts: string) =>
  new Date(ts).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });

async function call(path: string, method = 'GET', body?: unknown) {
  const s = (await getClient()?.auth.getSession())?.data.session;
  if (!s) return null;
  const res = await fetch(getConfig().apiBase + path, {
    method,
    headers: { Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'request failed');
  return data;
}

/**
 * ?go=<event id> (an event's REGISTER) or ?pass=<pass id> (a pass card): the team page opens with that
 * pass ticked. Kept through sign-in, MAKE TEAM and ACCEPT.
 */
function goQuery(): string {
  if (typeof location === 'undefined') return '';
  const q = new URLSearchParams(location.search);
  const go = q.get('go') || '';
  const pass = q.get('pass') || '';
  if (/^[a-z0-9-]{2,60}$/.test(go)) return 'go=' + encodeURIComponent(go);
  if (/^[a-z0-9-]{2,40}$/.test(pass)) return 'pass=' + encodeURIComponent(pass);
  return '';
}
/** What the visitor came for, in words: "COMPETITIVE PROGRAMMING (TECH PASS)". */
function goLabel(): string {
  if (typeof location === 'undefined') return '';
  const q = new URLSearchParams(location.search);
  const ev = EVENTS.find((e) => e.id === q.get('go'));
  if (ev) {
    const p = passForEvent(ev.id);
    return ev.t + (p ? ' (' + p.title + ')' : '');
  }
  const p = PASSES.find((x) => x.id === q.get('pass'));
  return p ? p.title : '';
}
const teamUrl = (id: string) => {
  const g = goQuery();
  return '/team?team_id=' + encodeURIComponent(id) + (g ? '&' + g : '');
};

export function MyStatus() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [st, setSt] = useState<State | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [name, setName] = useState('');
  const [want, setWant] = useState(''); // the event or pass the visitor came for

  const load = useCallback(async () => {
    try {
      const hello = await call('/api/me/hello', 'POST'); // lets captains send me requests
      const [r, t, i] = await Promise.all([
        call('/api/me/registrations'),
        call('/api/me/teams'),
        call('/api/me/invites'),
      ]);
      setSt({
        regs: r?.registrations || [],
        teams: t?.teams || [],
        invites: i?.invites || [],
        profileOk: !!hello?.profile_complete,
      });
      setErr('');
    } catch (e) {
      setErr(String((e as Error).message || e).toUpperCase());
    }
  }, []);

  useEffect(
    () =>
      onUserChange((u) => {
        setSignedIn(!!u);
        setWant(goLabel()); // read once the browser is known (static page)
        if (u) load();
        else setSt(null);
      }),
    [load],
  );

  async function answer(teamId: string, verb: 'accept' | 'decline') {
    setBusy(teamId);
    try {
      await call(`/api/teams/${encodeURIComponent(teamId)}/${verb}`, 'POST');
      if (verb === 'accept') {
        window.location.assign(teamUrl(teamId));
        return;
      }
      await load();
    } catch (e) {
      setErr(String((e as Error).message || e).toUpperCase());
    }
    setBusy('');
  }

  async function makeTeam(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length === 1) return setErr('A TEAM NAME NEEDS AT LEAST 2 LETTERS, OR LEAVE IT EMPTY FOR NOW');
    setBusy('make');
    try {
      const r = await call('/api/teams', 'POST', { name: name.trim() });
      window.location.assign(teamUrl(r.team_id));
      return;
    } catch (e2) {
      setErr(String((e2 as Error).message || e2).toUpperCase());
    }
    setBusy('');
  }

  if (signedIn === null) return null;
  if (!signedIn) {
    return (
      <div className="box mine" id="inbox">
        <b>MY TEAM</b>
        <p>Sign in with Google to make your team, see requests from your friends, choose passes and pay.</p>
        {want && <p className="msg ok">YOU CHOSE {want}. SIGN IN, MAKE YOUR TEAM, AND THE PASS IS TICKED FOR YOU.</p>}
        <a
          className="pbtn"
          href={'/profile?next=' + encodeURIComponent('passes.html' + (goQuery() ? '?' + goQuery() : ''))}
        >
          ▶ SIGN IN
        </a>
      </div>
    );
  }
  const team = st?.teams[0];
  const waitingRegs = st ? st.regs.filter((r) => r.status !== 'approved') : [];
  return (
    <div className="box mine" id="inbox">
      <b>
        INBOX
        {st && st.invites.length ? ' · ' + st.invites.length + ' REQUEST' + (st.invites.length === 1 ? '' : 'S') : ''}
      </b>
      {err && <p className="msg err">{err}</p>}
      {!st && !err && <p>LOADING…</p>}
      {st && !st.invites.length && <p>No team requests for this Google account.</p>}
      {st?.invites.map((i) => (
        <div className="row-item" key={'i' + i.team_id}>
          <div>
            <span className="tag wait">TEAM REQUEST</span>
            <strong>{i.team_name}</strong>
            <small>
              {i.captain_name ? 'Captain ' + i.captain_name + (i.captain_college ? ', ' + i.captain_college : '') : ''}
              {i.passes ? ' · ' + i.passes : ''}
              {i.passes_due
                ? ` · You will have ${i.passes_due} pass${i.passes_due === 1 ? '' : 'es'} left to pay (₹${Number(i.due_amount || 0).toLocaleString('en-IN')}): you can play only after it is paid and approved.`
                : ''}
              {team
                ? ' · You are already in a team: leave it first to join this one.'
                : ' · Accepting one request cancels your other requests.'}
            </small>
          </div>
          <div className="acts">
            <button
              className="pbtn mint"
              type="button"
              disabled={busy === i.team_id || !!team}
              onClick={() => answer(i.team_id, 'accept')}
            >
              ACCEPT
            </button>
            <button
              className="pbtn ghost"
              type="button"
              disabled={busy === i.team_id}
              onClick={() => answer(i.team_id, 'decline')}
            >
              DECLINE
            </button>
          </div>
        </div>
      ))}

      <b style={{ marginTop: 22 }}>MY TEAM</b>
      {st && team && (
        <div className="row-item">
          <div>
            <span className={team.approved ? 'tag ok' : team.pass_ids.length ? 'tag wait' : 'tag'}>
              {team.approved
                ? '✓ PAYMENT APPROVED'
                : team.pass_ids.length
                  ? '⏳ PAYMENT UNDER REVIEW'
                  : 'NO PASSES YET'}
            </span>
            <strong>
              {team.name} {team.role === 'captain' ? '★ CAPTAIN' : ''}
            </strong>
            <small>
              {team.passes ||
                (team.role === 'captain'
                  ? 'Next: add your members, then choose passes and pay on the team page.'
                  : 'Your captain chooses the passes and pays.')}
              {team.waiting ? ' · ' + team.waiting + ' request' + (team.waiting === 1 ? '' : 's') + ' waiting' : ''}
              {team.pass_ids.length && !team.paid ? ' · You have not paid yet: ask your captain to pay for you.' : ''}
            </small>
            {team.pass_ids.length > 0 && <WhatsAppGroups passIds={team.pass_ids} />}
          </div>
          <div className="acts">
            <a className="pbtn mint" href={teamUrl(team.id)}>
              ▶ OPEN TEAM PAGE
            </a>
          </div>
        </div>
      )}
      {st && !team && !st.profileOk && (
        <p>
          Save your profile (name, college, phone) first:{' '}
          <a href={'/profile?next=' + encodeURIComponent('passes.html' + (goQuery() ? '?' + goQuery() : ''))}>
            open my profile
          </a>
          .
        </p>
      )}
      {st && !team && want && (
        <p className="msg ok">
          YOU CHOSE {want}. MAKE YOUR TEAM BELOW (A TEAM OF 1 IS FINE) OR ACCEPT A REQUEST: YOUR TEAM PAGE THEN OPENS
          WITH THE PASS TICKED, READY TO PAY.
        </p>
      )}
      {st && !team && st.profileOk && (
        <form className="row-item" onSubmit={makeTeam}>
          <div>
            <strong>Make a team and be its captain</strong>
            <small>
              Or wait for a friend&apos;s request above. A team is 1 to 4 people; you can play alone too. The team name
              can wait: you need it before registering for events.
            </small>
          </div>
          <div className="acts">
            <input
              className="team-name"
              value={name}
              maxLength={40}
              placeholder="team name (optional)"
              aria-label="Team name"
              onChange={(e) => setName(e.target.value)}
            />
            <button className="pbtn mint" type="submit" disabled={busy === 'make'}>
              MAKE TEAM
            </button>
          </div>
        </form>
      )}

      {waitingRegs.length > 0 && <b style={{ marginTop: 22 }}>EARLIER FORM REGISTRATIONS</b>}
      {waitingRegs.map((r) => (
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
              {r.status === 'rejected' && r.reason ? ' · Reason: ' + r.reason : ''}
            </small>
          </div>
        </div>
      ))}
    </div>
  );
}
