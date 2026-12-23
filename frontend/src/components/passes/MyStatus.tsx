'use client';

import { useCallback, useEffect, useState } from 'react';
import { getConfig } from '@/lib/config';
import { getClient, onUserChange } from '@/lib/auth';
import { useLive } from '@/lib/live';
import { EVENTS } from '@/content/events';
import { PASSES, passForEvent } from '@/content/passes';
import { WhatsAppGroups } from './WhatsAppGroups';
import { WhatsAppPopup } from './WhatsAppPopup';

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
  solo: boolean;
  members: number;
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
  /** passes of the team that this person does not hold yet: ACCEPT stays locked until they do */
  missing_passes?: string;
  missing_in_review?: boolean;
  /** passes this person holds that the team does not have: the captain buys them first */
  extra_passes?: string;
  can_accept?: boolean;
  pay_after?: boolean;
  closed_pass?: string | null;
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

  // Live: a request arrives, a friend accepts, the payment is approved… shown without a refresh.
  useLive(['teams', 'team_people', 'orders', 'payments', 'registrations', 'team_pass_qr', 'pass_types', 'app_settings'], load, undefined, signedIn === true);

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

  // PLAY ALONE (solo) or PLAY WITH A TEAM
  async function makeTeam(e: React.FormEvent | null, solo = false) {
    e?.preventDefault();
    if (!solo && name.trim().length === 1) return setErr('A TEAM NAME NEEDS AT LEAST 2 LETTERS, OR LEAVE IT EMPTY FOR NOW');
    setBusy(solo ? 'solo' : 'make');
    try {
      const r = await call('/api/teams', 'POST', solo ? { solo: true } : { name: name.trim() });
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
        {want && <p className="msg ok">YOU CHOSE {want}. SIGN IN, PLAY ALONE OR MAKE YOUR TEAM, AND THE PASS IS TICKED FOR YOU.</p>}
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
      <WhatsAppPopup passIds={team?.pass_ids || []} />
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
              {team && !team.solo
                ? ' · You are already in a team: leave it first to join this one.'
                : team?.solo
                  ? ' · Accepting ends your play-alone entry and you join this team. Your other requests are cancelled.'
                  : ' · Accepting one request cancels your other requests.'}
            </small>
            {i.can_accept === false && i.extra_passes && (
              <p className="msg err">
                YOU HOLD {i.extra_passes.toUpperCase()}, WHICH THIS TEAM DOES NOT HAVE. BOTH SIDES MUST HOLD THE SAME
                PASSES: ASK THE CAPTAIN TO BUY {i.extra_passes.includes(' + ') ? 'THEM' : 'IT'} FOR THE TEAM, THEN
                ACCEPT OPENS.
              </p>
            )}
            {i.can_accept === false && i.missing_passes && i.missing_in_review && (
              <p className="msg">
                YOUR PAYMENT FOR {String(i.missing_passes || '').toUpperCase()} IS UNDER REVIEW. YOU HAVE ALREADY BOUGHT{' '}
                {i.missing_passes?.includes(' + ') ? 'THESE PASSES' : 'THIS PASS'}, SO ACCEPT OPENS ONCE THE ORGANISERS
                APPROVE IT.
              </p>
            )}
            {i.pay_after && (
              <p className="msg">
                THIS TEAM HAS {String(i.missing_passes || '').toUpperCase()}. ACCEPT TO JOIN: YOUR CAPTAIN THEN PAYS FOR YOU
                ON THE TEAM PAGE. YOU CAN PLAY ONCE THAT PAYMENT IS APPROVED.
              </p>
            )}
            {i.can_accept === false && i.missing_passes && i.closed_pass && !i.missing_in_review && (
              <p className="msg err">{i.closed_pass} REGISTRATION IS CLOSED, SO YOU CANNOT JOIN THIS TEAM NOW.</p>
            )}
            {i.can_accept === false && i.missing_passes && !i.closed_pass && !i.missing_in_review && (
              <p className="msg err">
                PAY FOR {String(i.missing_passes || '').toUpperCase()} TO ACCEPT. THIS TEAM HAS{' '}
                {i.missing_passes?.includes(' + ') ? 'THESE PASSES' : 'THIS PASS'}, SO{' '}
                {team?.solo ? 'OPEN YOUR PAGE' : 'CHOOSE PLAY ALONE BELOW'}, PAY FOR{' '}
                {i.missing_passes?.includes(' + ') ? 'THEM' : 'IT'} YOURSELF, AND ACCEPT OPENS ONCE THE ORGANISERS
                APPROVE YOUR PAYMENT.
              </p>
            )}
          </div>
          <div className="acts">
            <button
              className="pbtn mint"
              type="button"
              disabled={busy === i.team_id || (!!team && !team.solo) || i.can_accept === false}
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
              {team.solo ? 'PLAYING ALONE · ' + team.name : team.name + (team.role === 'captain' ? ' ★ CAPTAIN' : '')}
            </strong>
            <small>
              {team.passes ||
                (team.solo
                  ? 'Next: choose your pass and pay on your page.'
                  : team.role === 'captain'
                    ? 'Next: add your members, then choose passes and pay on the team page.'
                    : 'Your captain chooses the passes and pays.')}
              {team.waiting ? ' · ' + team.waiting + ' request' + (team.waiting === 1 ? '' : 's') + ' waiting' : ''}
              {team.pass_ids.length && !team.paid ? ' · You have not paid yet: ask your captain to pay for you.' : ''}
            </small>
            {team.pass_ids.length > 0 && <WhatsAppGroups passIds={team.pass_ids} />}
          </div>
          <div className="acts">
            <a className="pbtn mint" href={teamUrl(team.id)}>
              {team.solo ? '▶ OPEN MY PAGE' : '▶ OPEN TEAM PAGE'}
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
          YOU CHOSE {want}. PLAY ALONE OR MAKE A TEAM BELOW (OR ACCEPT A REQUEST): YOUR PAGE THEN OPENS WITH THE PASS
          TICKED, READY TO PAY.
        </p>
      )}
      {st && !team && st.profileOk && (
        <>
          <div className="row-item">
            <div>
              <strong>▶ PLAY ALONE</strong>
              <small>
                No team needed: choose your pass and pay for yourself. Alone you can buy only passes with an event one
                person can play (Tech, Non-Tech, Tech + Non-Tech, Workshop). Hackathon and Flagship need a team of 3
                or 4.
              </small>
            </div>
            <div className="acts">
              <button className="pbtn mint" type="button" disabled={!!busy} onClick={() => makeTeam(null, true)}>
                PLAY ALONE
              </button>
            </div>
          </div>
          <form className="row-item" onSubmit={(e) => makeTeam(e)}>
            <div>
              <strong>▶ PLAY WITH A TEAM</strong>
              <small>
                Make a team and be its captain, or wait for a friend&apos;s request above. 3 or 4 people open every pass.
                Add everyone before you pay. The team name can wait: you need it before registering for events.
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
              <button className="pbtn mint" type="submit" disabled={!!busy}>
                MAKE TEAM
              </button>
            </div>
          </form>
        </>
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
