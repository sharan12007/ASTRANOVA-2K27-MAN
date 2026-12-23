'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import { getClient, getUser, isReady, signIn } from '@/lib/auth';
import { call, type Data } from '@/lib/api';
import { useDraft, clearDraft } from '@/lib/draft';
import { andList, plain, type Msg, NO_MSG } from '@/lib/ui';
import { EVENTS } from '@/content/events';
import { StepBar, type StepKey } from './StepBar';
import { track, trackThen } from '@/lib/analytics';
import { typePhone, isPhone } from '@/lib/phone';

type View = 'loading' | 'broken' | 'signin' | 'profile' | 'choose';

/** What the visitor came for: ?go=<event id> (an event's REGISTER), ?pass=<pass id>, or an invite link. */
interface Want {
  go: string;
  pass: string;
  team: string;
  code: string;
}
const readWant = (): Want => {
  const q = new URLSearchParams(location.search);
  const ok = (v: string | null, re: RegExp) => (re.test(v || '') ? (v as string) : '');
  return {
    go: ok(q.get('go'), /^[a-z0-9-]{2,60}$/),
    pass: ok(q.get('pass'), /^[a-z0-9-]{2,40}$/),
    team: ok(q.get('team'), /^AN27TM-[A-Z2-9]{8}$/),
    code: ok(q.get('code'), /^[A-Za-z0-9_-]{16}$/),
  };
};
const wantQuery = (w: Want) => (w.go ? 'go=' + encodeURIComponent(w.go) : w.pass ? 'pass=' + encodeURIComponent(w.pass) : '');
const teamPage = (id: string, w: Want, step: string) =>
  '/team?team_id=' + encodeURIComponent(id) + '&step=' + step + (wantQuery(w) ? '&' + wantQuery(w) : '');

const PROFILE_CACHE = 'astra_profile';

interface PassInfo {
  id: string;
  title: string;
  amount: string;
  solo_ok: boolean;
  min_team?: number;
  on_sale: boolean;
  events: Data[];
}

/**
 * /register (and /join from an invite link): the start of the guided flow.
 *   1 PROFILE  sign in with Google, then name, college and phone (kept as a draft while typing)
 *   2 TEAM     "Play alone or with a team?" (or accept a friend's request, or join from their link)
 * Then the team page carries on with 2 TEAM · 3 PASS · 4 PAY · 5 EVENTS.
 */
export function RegisterApp({ joinPage = false }: { joinPage?: boolean }) {
  const [view, setView] = useState<View>('loading');
  // Analytics: which registration screen people reach (sign in → profile → alone or with a team).
  useEffect(() => {
    if (view === 'signin' || view === 'profile') track('register_step_view', { step: view, step_number: 1 });
    else if (view === 'choose') track('register_step_view', { step: 'team_choice', step_number: 2 });
  }, [view]);
  const [broken, setBroken] = useState('Please try again later.');
  const [user, setUser] = useState<User | null>(null);
  const [want, setWant] = useState<Want>({ go: '', pass: '', team: '', code: '' });
  const [msg, setMsg] = useState<Msg>(NO_MSG);
  const [joinMsg, setJoinMsg] = useState<Msg>(NO_MSG);
  const [busy, setBusy] = useState('');
  const [passes, setPasses] = useState<PassInfo[]>([]);
  const [invites, setInvites] = useState<Data[]>([]);
  const [mode, setMode] = useState<'' | 'solo' | 'team'>('');
  const [step, setStep] = useState<StepKey>('profile');
  const [myTeam, setMyTeam] = useState('');
  const uid = user?.id || '';
  const [prof, setProf, clearProf] = useDraft(uid ? 'profile:' + uid : '', { full_name: '', college: '', phone: '' });
  const [teamName, setTeamName, clearTeamName] = useDraft(uid ? 'newteam:' + uid : '', { name: '' });
  const nameRef = useRef<HTMLInputElement>(null);
  const started = useRef(false);

  /* ---------- what the chosen event needs ---------- */
  const ev = want.go ? passes.flatMap((p) => p.events).find((e) => e.id === want.go) || null : null;
  const evSite = want.go ? EVENTS.find((e) => e.id === want.go) || null : null;
  const evTitle = ev?.title || evSite?.t || '';
  const evPasses = want.go ? passes.filter((p) => p.on_sale !== false && p.events.some((e) => e.id === want.go)) : [];
  const passWanted = want.pass ? passes.find((p) => p.id === want.pass) || null : null;
  const minSize = Number(ev?.min_size || passWanted?.min_team || 1);
  const soloOk = minSize <= 1;

  function needsLine(): string {
    if (!evTitle) return passWanted ? (soloOk ? `You chose the ${passWanted.title}. Play alone or make your team, and it is ticked for you.` : `The ${passWanted.title} is for teams of ${minSize} to 4: you and ${minSize - 1} or more members. Make your team first, then pay.`) : '';
    const parts: string[] = [];
    if (view === 'signin') parts.push('to sign in');
    if (view === 'profile') parts.push('your profile');
    if (minSize > 1) parts.push(`a team of ${minSize}${ev && ev.max_size > minSize ? ' to ' + ev.max_size : ''} (you and ${minSize - 1} more member${minSize === 2 ? '' : 's'})`);
    if (evPasses.length) parts.push('the ' + evPasses.map((p) => p.title).join(' or the '));
    if (!parts.length) return '';
    return `To play ${evTitle} you need ${andList(parts)}.`;
  }

  /* ---------- boot ---------- */
  async function afterProfile(w: Want) {
    // From an invite link: the request is made and accepted at once.
    if (w.team && w.code) {
      setBusy('join');
      const r = await call('/api/join', { method: 'POST', body: { team_id: w.team, code: w.code } });
      setBusy('');
      if (r.ok) return trackThen('team_joined', { via: 'invite_link' }, () => location.replace(teamPage(w.team!, w, 'team')));
      setJoinMsg({
        text: r.data.invited
          ? plain(r.data.error) + ' Your request from this team is waiting in your inbox on the passes page.'
          : plain(r.data.error),
        kind: 'err',
      });
    }
    const t = await call('/api/me/teams');
    if (t.status === 401) return setView('signin');
    const team = t.ok && t.data.teams && t.data.teams[0];
    if (team && !(w.team && w.code)) return location.replace(teamPage(team.id, w, team.solo ? 'pass' : 'team'));
    if (team) {
      // already in a team and the link did not work: their own team stays one tap away
      setMyTeam(team.id);
      setStep('team');
      return setView('choose');
    }
    const i = await call('/api/me/invites');
    setInvites((i.ok && i.data.invites) || []);
    setStep('team');
    setView('choose');
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const w = readWant();
    setWant(w);
    (async () => {
      if (!isReady()) {
        setBroken('Sign-in is not set up on this site.');
        return setView('broken');
      }
      call('/api/passes', { auth: false }).then((r) => r.ok && Array.isArray(r.data.passes) && setPasses(r.data.passes));
      let u: User | null = null;
      try {
        u = await getUser();
      } catch {
        /* signed out */
      }
      if (!u) return setView('signin');
      setUser(u);
      const hello = await call('/api/me/hello', { method: 'POST' });
      if (hello.status === 401) return setView('signin');
      if (!hello.ok) {
        setBroken(plain(hello.data.error));
        return setView('broken');
      }
      if (!hello.data.profile_complete) {
        // what Supabase already has (e.g. the Google name), under any draft typed earlier
        const meta = (u.user_metadata || {}) as Record<string, string | undefined>;
        // (never waits more than 4 s: the form opens anyway)
        let row: Data = {};
        try {
          const q = getClient()!.from('profiles').select('full_name, college, phone').eq('id', u.id).maybeSingle();
          const r = await Promise.race([q, new Promise<null>((ok) => setTimeout(() => ok(null), 4000))]);
          row = ((r && (r as { data?: Data }).data) || {}) as Data;
        } catch {
          /* typed by hand instead */
        }
        setProf((d) => ({
          full_name: d.full_name || row.full_name || meta.full_name || meta.name || '',
          college: d.college || row.college || '',
          phone: typePhone(d.phone || row.phone || ''),
        }));
        setStep('profile');
        return setView('profile');
      }
      await afterProfile(w);
    })().catch(() => {
      setBroken('Something went wrong. Please reload the page.');
      setView('broken');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- actions ---------- */
  async function onSignIn() {
    setBusy('signin');
    track('login_start', { method: 'Google' });
    const page = joinPage ? 'join.html' : 'register.html';
    const q = want.team && want.code ? 'team=' + want.team + '&code=' + want.code : wantQuery(want);
    try {
      await signIn(page + (q ? '?' + q : ''));
    } catch (e) {
      setBusy('');
      setMsg({ text: plain('Could not start sign-in: ' + ((e as Error).message || e)), kind: 'err' });
    }
  }

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    const full_name = prof.full_name.trim();
    const college = prof.college.trim();
    const phone = typePhone(prof.phone);
    if (!full_name) return (setMsg({ text: 'Please type your full name.', kind: 'err' }), nameRef.current?.focus());
    if (!college) return setMsg({ text: 'Please type your college name.', kind: 'err' });
    if (!isPhone(phone)) return setMsg({ text: 'Phone number must be exactly 10 digits.', kind: 'err' });
    setBusy('profile');
    const { error } = await getClient()!.from('profiles').upsert({ id: user.id, email: user.email, full_name, college, phone });
    if (error) {
      setBusy('');
      return setMsg({ text: plain('Could not save your profile: ' + error.message), kind: 'err' });
    }
    try {
      localStorage.setItem(PROFILE_CACHE, JSON.stringify({ id: user.id, row: { full_name, college, phone } }));
    } catch {
      /* private mode */
    }
    clearProf();
    track('sign_up', { method: 'Google' });
    await call('/api/me/hello', { method: 'POST' });
    setMsg(NO_MSG);
    setBusy('');
    await afterProfile(want);
  }

  async function makeTeam(solo: boolean) {
    const name = teamName.name.trim();
    if (!solo && name.length === 1) return setMsg({ text: 'A team name needs at least 2 letters. You can also leave it empty for now.', kind: 'err' });
    setBusy(solo ? 'solo' : 'team');
    const r = await call('/api/teams', { method: 'POST', body: solo ? { solo: true } : { name } });
    if (!r.ok) {
      setBusy('');
      return setMsg({ text: plain(r.data.error), kind: 'err' });
    }
    clearTeamName();
    clearDraft('register-mode');
    trackThen('team_created', { mode: solo ? 'solo' : 'team' }, () => window.location.assign(teamPage(r.data.team_id, want, solo ? 'pass' : 'team')));
  }

  async function accept(teamId: string) {
    setBusy('acc' + teamId);
    const r = await call('/api/teams/' + encodeURIComponent(teamId) + '/accept', { method: 'POST' });
    if (!r.ok) {
      setBusy('');
      return setMsg({ text: plain(r.data.error), kind: 'err' });
    }
    trackThen('team_joined', { via: 'invite' }, () => window.location.assign(teamPage(teamId, want, 'team')));
  }

  /* ---------- views ---------- */
  const header = (
    <header className="top no-print">
      <a className="brand" href="/">
        ASTRA<em>NOVA</em>
      </a>
      <a className="back" href="/passes">
        ◀ PASSES &amp; PRICES
      </a>
    </header>
  );
  const need = needsLine();
  const stepState = { profile: view === 'choose' ? ('done' as const) : ('todo' as const) };
  const bar = <StepBar current={step} state={stepState} />;

  if (view === 'loading' || view === 'broken')
    return (
      <>
        {header}
        <main className="wide-main reg">
          {bar}
          <div className="box">
            {view === 'loading' ? (
              <p className="loading">{busy === 'join' ? 'JOINING THE TEAM…' : 'LOADING…'}</p>
            ) : (
              <>
                <p className="kicker">{'// ERROR'}</p>
                <h1>Registration unavailable</h1>
                <p className="lead">{broken}</p>
              </>
            )}
          </div>
        </main>
      </>
    );

  return (
    <>
      {header}
      <main className="wide-main reg">
        {bar}
        {need && <p className="needbar">{need}</p>}
        {joinPage && want.team && view === 'signin' && (
          <p className="okbar">You were invited to a team. Sign in with Google and you join it straight away.</p>
        )}
        <Line m={joinMsg} />

        {view === 'signin' && (
          <div className="box">
            <p className="kicker">{'// STEP 1 · PROFILE'}</p>
            <h1>Sign in to register</h1>
            <p className="lead">
              Use your Google account. Then you fill in your name, college and phone once, and choose to play alone or with
              a team. Everything you type is kept on this phone if you leave halfway.
            </p>
            <Line m={msg} />
            <div className="cta-bar">
              <button className="pbtn mint wide big" type="button" onClick={onSignIn} disabled={busy === 'signin'}>
                {busy === 'signin' ? 'OPENING GOOGLE…' : '▶ SIGN IN WITH GOOGLE'}
              </button>
            </div>
          </div>
        )}

        {view === 'profile' && (
          <form className="box" onSubmit={saveProfile} noValidate>
            <p className="kicker">{'// STEP 1 · PROFILE'}</p>
            <h1>About you</h1>
            <p className="hint">Signed in as {user?.email}. Your captain and the event desks see these details.</p>
            <label>
              FULL NAME
              <input
                ref={nameRef}
                autoComplete="name"
                maxLength={80}
                value={prof.full_name}
                onChange={(e) => setProf({ full_name: e.target.value })}
              />
            </label>
            <label>
              COLLEGE
              <input autoComplete="organization" maxLength={120} value={prof.college} onChange={(e) => setProf({ college: e.target.value })} />
            </label>
            <label>
              PHONE (WHATSAPP)
              <input
                type="tel"
                inputMode="numeric"
                pattern="[0-9]{10}"
                autoComplete="tel"
                placeholder="9876543210"
                value={prof.phone}
                onChange={(e) => setProf({ phone: typePhone(e.target.value) })}
              />
            </label>
            <Line m={msg} />
            <div className="cta-bar">
              <button className="pbtn mint wide big" type="submit" disabled={busy === 'profile'}>
                {busy === 'profile' ? 'SAVING…' : 'NEXT: TEAM ▶'}
              </button>
            </div>
          </form>
        )}

        {view === 'choose' && myTeam && (
          <div className="box">
            <p className="kicker">{'// YOUR TEAM'}</p>
            <p className="lead">You are already in a team. One team per person: leave it first if you want to join another.</p>
            <div className="cta-bar">
              <a className="pbtn mint wide big" href={teamPage(myTeam, want, 'team')}>
                ▶ OPEN MY TEAM
              </a>
            </div>
          </div>
        )}
        {view === 'choose' && !myTeam && (
          <>
            {invites.length > 0 && (
              <div className="box">
                <p className="kicker">{'// A FRIEND INVITED YOU'}</p>
                <div className="rows">
                  {invites.map((i) => (
                    <div className="inv" key={i.team_id}>
                      <p>
                        <b>{i.team_name || 'A TEAM'}</b>
                        {i.captain_name ? 'Captain ' + i.captain_name + (i.captain_college ? ', ' + i.captain_college : '') : ''}
                        {i.passes ? ' · ' + i.passes : ''}
                        {i.can_accept === false && (
                          <span className="why">
                            {i.extra_passes
                              ? ` You hold the ${i.extra_passes}, which this team does not have yet. Ask the captain to buy it for the team first.`
                              : i.missing_in_review
                                ? ` Your payment for the ${i.missing_passes} is under review. You can join once it is approved.`
                                : ` This team has the ${i.missing_passes}. You can join once you hold it too.`}
                          </span>
                        )}
                      </p>
                      <button
                        className="pbtn mint"
                        type="button"
                        disabled={!!busy || i.can_accept === false}
                        onClick={() => accept(i.team_id)}
                      >
                        {busy === 'acc' + i.team_id ? 'JOINING…' : 'JOIN THIS TEAM'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="box">
              <p className="kicker">{'// STEP 2 · TEAM'}</p>
              <h1>Play alone or with a team?</h1>
              <div className="choose" role="radiogroup" aria-label="Play alone or with a team">
                <button
                  type="button"
                  role="radio"
                  aria-checked={mode === 'solo'}
                  className={'opt' + (mode === 'solo' ? ' on' : '') + (!soloOk ? ' off' : '')}
                  disabled={!soloOk}
                  onClick={() => setMode('solo')}
                >
                  <b>▶ ALONE</b>
                  <span>
                    {soloOk
                      ? 'No team step. You pick your pass and pay for yourself. Events for one player only.'
                      : `${evTitle || 'The ' + passWanted?.title} needs ${minSize} or more players, so it cannot be played alone.`}
                  </span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={mode === 'team'}
                  className={'opt' + (mode === 'team' ? ' on' : '')}
                  onClick={() => setMode('team')}
                >
                  <b>▶ WITH A TEAM</b>
                  <span>You are the captain. Invite 1 to 3 friends by email or by a WhatsApp link, then pay once for everyone.</span>
                </button>
              </div>
              {mode === 'team' && (
                <label className="tname">
                  TEAM NAME (YOU CAN ADD IT LATER)
                  <input maxLength={40} value={teamName.name} placeholder="e.g. Byte Busters" onChange={(e) => setTeamName({ name: e.target.value })} />
                </label>
              )}
              <Line m={msg} />
              <div className="cta-bar">
                <button
                  className="pbtn mint wide big"
                  type="button"
                  disabled={!mode || !!busy}
                  onClick={() => makeTeam(mode === 'solo')}
                >
                  {busy === 'solo' || busy === 'team'
                    ? 'SETTING UP…'
                    : mode === 'solo'
                      ? 'NEXT: PASS ▶'
                      : mode === 'team'
                        ? 'NEXT: INVITE YOUR TEAM ▶'
                        : 'CHOOSE ONE ABOVE'}
                </button>
              </div>
            </div>
          </>
        )}
      </main>
    </>
  );
}

function Line({ m }: { m: Msg }) {
  if (!m.text) return null;
  return (
    <p className={('msg ' + (m.kind || '')).trim()} role="status">
      {m.text}
    </p>
  );
}
