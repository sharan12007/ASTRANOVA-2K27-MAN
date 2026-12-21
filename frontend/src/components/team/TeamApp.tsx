'use client';

import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { getUser, isReady } from '@/lib/auth';
import { call, type CallOpts, type Data } from '@/lib/api';
import { HACKATHON_URL } from '@/lib/config';
import { useLive } from '@/lib/live';
import { dateTime, day, NO_MSG, rupees, time, upper, type Msg } from '@/lib/ui';

type View = 'loading' | 'signedOut' | 'team' | 'broken';
/** The REGISTER / pass hint shown at the top of an event or of the payment area (from ?go= or ?pass=). */
type Go = { where: 'ev' | 'pay'; ev?: string; text: string } | null;

/** A copy of `o` without `k`. */
const omit = <V,>(o: Record<string, V>, k: string) => {
  const n = { ...o };
  delete n[k];
  return n;
};

const TEAM_RE = /^AN27TM-[A-Z2-9]{8}$/;

function Line({ m, className = '' }: { m: Msg; className?: string }) {
  if (!m.text) return null;
  return (
    <p className={('msg ' + (m.kind || '') + ' ' + className).trim()} role="status">
      {m.text}
    </p>
  );
}

const sizeText = (ev: Data) => (ev.min_size === ev.max_size ? String(ev.min_size) : ev.min_size + ' TO ' + ev.max_size);
function pickText(ev: Data, n: number, dropped?: string) {
  const need = ev.min_size,
    max = ev.max_size;
  const pl = (k: number) => k + ' PLAYER' + (k === 1 ? '' : 'S');
  if (dropped) return 'ONLY ' + pl(max) + ' CAN PLAY ' + ev.title + ': ' + dropped + ' WAS UNTICKED. ' + n + ' OF ' + max + ' TICKED.';
  if (n === 0) return 'TICK ' + sizeText(ev) + ' PLAYER' + (max === 1 ? '' : 'S') + ' FOR ' + ev.title + '.';
  if (n < need) return '⚠ NOT ENOUGH MEMBERS: ' + ev.title + ' NEEDS ' + (need === max ? '' : 'AT LEAST ') + pl(need) + '. TICK ' + (need - n) + ' MORE.';
  if (n > max) return '⚠ TOO MANY MEMBERS: ' + ev.title + ' ALLOWS AT MOST ' + pl(max) + '. UNTICK ' + (n - max) + '.';
  return '✓ ' + n + ' OF ' + max + ' TICKED. PRESS REGISTER.';
}

/** The screenshot is made smaller in the browser (at most 1600 px, JPEG) so it uploads fast. */
function shrink(file: File): Promise<string> {
  return new Promise((ok, bad) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      ok(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => bad(new Error('not an image'));
    img.src = URL.createObjectURL(file);
  });
}

/**
 * The team page: people, passes and payment, event registration and the team QR.
 * Everything on it updates by itself: a friend accepting, the payment approved, a check-in, a result.
 */
export function TeamApp() {
  const [view, setView] = useState<View>('loading');
  const [broken, setBroken] = useState('Please try again later.');
  // the Workshop Pass for members who joined without it (ticked by the captain)
  const [indPick, setIndPick] = useState<Set<string>>(new Set());
  const [signInHref, setSignInHref] = useState('/profile?next=passes.html');
  const [T, setT] = useState<Data | null>(null);
  const [myEmail, setMyEmail] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [ticks, setTicks] = useState<Record<string, string[]>>({}); // per event, in the order ticked
  const [pickNote, setPickNote] = useState<Record<string, { n: number; dropped?: string }>>({});
  const [topMsg, setTopMsg] = useState<Msg>(NO_MSG);
  const [peopleMsg, setPeopleMsg] = useState<Msg>(NO_MSG);
  const [payMsg, setPayMsg] = useState<Msg>(NO_MSG);
  const [planMsg, setPlanMsg] = useState<Msg>(NO_MSG);
  const [rename, setRename] = useState('');
  const renameDirty = useRef(false);
  const [invite, setInvite] = useState('');
  const [utr, setUtr] = useState('');
  const [shot, setShot] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  const [go, setGo] = useState<Go>(null);
  const teamId = useRef('');
  const goRef = useRef({ ev: '', pass: '', done: false });
  const payboxRef = useRef<HTMLDivElement>(null);
  const payAreaRef = useRef<HTMLDivElement>(null);

  const api = (path: string, opts?: CallOpts) => call('/api/teams/' + encodeURIComponent(teamId.current) + path, opts);

  // A new team view: keep what the captain is ticking, as far as it still fits.
  const render = useCallback((v: Data) => {
    setT(v);
    if (!renameDirty.current) setRename(v.team.name || '');
    setTicks((old) => {
      const next: Record<string, string[]> = {};
      (v.events as Data[]).forEach((ev) => {
        const free = new Set((ev.free_members as string[]) || []);
        const keep = (old[ev.id] || []).filter((e) => free.has(e));
        if (keep.length) next[ev.id] = keep;
      });
      return next;
    });
  }, []);

  const load = useCallback(async () => {
    const r = await call('/api/teams/' + encodeURIComponent(teamId.current));
    if (r.status === 401) return setView('signedOut');
    if (!r.ok) {
      setBroken(r.status === 404 ? 'This team was not found, or you are not in it.' : upper(r.data.error) + '.');
      return setView('broken');
    }
    render(r.data);
    setView('team');
    return r.data;
  }, [render]);

  // Live: a friend accepts, the payment is approved, a desk checks you in, results are published…
  useLive(null, load, undefined, view === 'team');

  /* ---------- derived ---------- */
  const isCaptain = () => !!T && T.team.my_role === 'captain';
  const canEdit = () => isCaptain() && !T!.team.locked;
  const accepted = (v = T) => ((v?.people as Data[]) || []).filter((x) => x.status === 'accepted');
  // the Workshop Pass is per person: only the team's shared passes leave someone unpaid
  const unpaid = (v = T) => ((v?.due_per_person?.count || 0) > 0 ? accepted(v).filter((x) => !x.paid && !x.in_review) : []);
  const awaiting = (v = T) => ((v?.payments as Data[]) || []).find((p) => p.status === 'awaiting');
  const nameOf = (email: string) => (T?.people as Data[]).find((x) => x.email === email)?.name || email;
  const passTitle = (id: string) => (T?.pass_options as Data[]).find((p) => p.id === id)?.title || id;
  const me = () => accepted().find((x) => x.email === myEmail) || null;
  const nextCaptain = () => accepted().find((x) => x.email !== myEmail) || null;

  // Takes the visitor to the right place for the event (or pass) they came for.
  async function applyGo(v: Data) {
    const { ev: goEvent, pass: goPass } = goRef.current;
    history.replaceState(null, '', location.pathname + '?team_id=' + encodeURIComponent(teamId.current));
    let passIds = goPass ? [goPass] : [];
    let evTitle = '';
    if (goEvent) {
      const r = await call('/api/passes', { auth: false });
      const all: Data[] = (r.ok && r.data.passes) || [];
      passIds = all.filter((p) => (p.events || []).some((e: Data) => e.id === goEvent)).map((p) => p.id);
      const e = all.flatMap((p) => p.events || []).find((x: Data) => x.id === goEvent);
      evTitle = e ? e.title : '';
    }
    const captain = v.team.my_role === 'captain';
    const scroll = (sel: string) =>
      setTimeout(() => document.querySelector(sel)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);

    // 1. the team already has an approved pass for this event: straight to its REGISTER spot
    const ev = goEvent && (v.events as Data[]).find((x) => x.id === goEvent);
    if (ev && ev.status === 'paid') {
      setGo({
        where: 'ev',
        ev: goEvent,
        text: captain
          ? ev.can_register && v.team.name
            ? '▶ ' + ev.title + ': TICK WHO PLAYS AND PRESS REGISTER.'
            : '▶ ' + ev.title + (ev.note ? ': ' + ev.note : !v.team.name ? ': GIVE YOUR TEAM A NAME FIRST (TOP OF THIS PAGE).' : '')
          : '▶ ' + ev.title + ': YOUR CAPTAIN REGISTERS WHO PLAYS.',
      });
      scroll(`.ev[data-ev="${CSS.escape(goEvent)}"]`);
      return;
    }
    const show = (text: string) => {
      setGo({ where: 'pay', text });
      setTimeout(() => payAreaRef.current?.closest('.box')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    };
    const title = evTitle ? evTitle + ' · ' : '';
    // 2. the pass is bought and its payment is under review
    if (ev) return show(title + 'YOUR PAYMENT FOR THIS PASS IS UNDER REVIEW. THE EVENT OPENS FOR REGISTRATION ONCE THE ORGANISERS APPROVE IT.');
    // 3. not bought yet: tick the first pass that covers it and can be added
    const opts = (v.pass_options as Data[]).filter((o) => passIds.includes(o.id));
    const pick = opts.find((o) => !o.held && !o.blocked);
    if (!opts.length) return show(title + 'THIS EVENT IS NOT IN ANY PASS ON SALE RIGHT NOW.');
    if (!captain) return show(title + 'ASK YOUR CAPTAIN TO ADD THE ' + (pick || opts[0]).title + ' ON THIS PAGE. EVERY MEMBER GETS THE SAME PASSES.');
    if (v.team.locked) return show(title + 'REGISTRATION IS CLOSED.');
    if (awaiting(v)) return show(title + 'FINISH THE PAYMENT BELOW FIRST (OR CANCEL IT), THEN ADD THE ' + (pick || opts[0]).title + '.');
    if (v.passes.length && unpaid(v).length)
      return show(title + 'PAY FOR THE MEMBERS WHO HAVE NOT PAID (STEP 1) FIRST, THEN ADD THE ' + (pick || opts[0]).title + '.');
    if (!pick) return show(title + opts[0].title + ': ' + String(opts[0].blocked || 'cannot be added').toUpperCase() + '.');
    if (!v.upi.id) return show(title + 'PAYMENTS OPEN SOON. COME BACK IN A LITTLE WHILE.');
    setPicked(new Set([pick.id]));
    show(title + '✓ ' + pick.title + ' TICKED FOR YOU. CHECK THE AMOUNT AND PRESS PAY. ONCE THE PAYMENT IS APPROVED, YOU REGISTER FOR THE EVENT HERE.');
  }

  /* ---------- boot ---------- */
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    teamId.current = q.get('team_id') || '';
    // From an event's REGISTER (?go=<event id>) or a pass card (?pass=<pass id>): that pass is ticked for the captain.
    const goEvent = /^[a-z0-9-]{2,60}$/.test(q.get('go') || '') ? (q.get('go') as string) : '';
    const goPass = /^[a-z0-9-]{2,40}$/.test(q.get('pass') || '') ? (q.get('pass') as string) : '';
    const goQuery = goEvent ? 'go=' + encodeURIComponent(goEvent) : goPass ? 'pass=' + encodeURIComponent(goPass) : '';
    goRef.current = { ev: goEvent, pass: goPass, done: false };
    (async () => {
      if (!isReady()) {
        setBroken('Sign-in is not set up on this site.');
        return setView('broken');
      }
      let user = null;
      try {
        user = await getUser();
      } catch {
        /* signed out */
      }
      if (!user) {
        setSignInHref(
          '/profile?next=' +
            encodeURIComponent('team.html?' + (teamId.current ? 'team_id=' + teamId.current + (goQuery ? '&' : '') : '') + goQuery),
        );
        return setView('signedOut');
      }
      setMyEmail(String(user.email || '').toLowerCase());
      if (!teamId.current && goQuery) {
        const r = await call('/api/me/teams');
        const t = r.ok && r.data.teams && r.data.teams[0];
        if (t) return location.replace('/team?team_id=' + encodeURIComponent(t.id) + '&' + goQuery);
        return location.replace('/passes?' + goQuery + '#inbox'); // make a team first; the pass desk brings you back
      }
      if (!teamId.current) return location.replace('/passes'); // your team is listed on the passes page
      if (!TEAM_RE.test(teamId.current)) {
        setBroken('This team link is not valid.');
        return setView('broken');
      }
      const v = await load();
      if (v && (goEvent || goPass)) await applyGo(v);
      goRef.current.done = true;
    })().catch(() => {
      setBroken('Something went wrong. Please reload the page.');
      setView('broken');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- actions ---------- */
  async function teamAction(path: string, body: Data | undefined, okText: string) {
    setPeopleMsg(NO_MSG);
    const r = await api(path, { method: 'POST', body });
    if (!r.ok) {
      setPeopleMsg({ text: upper(r.data.error), kind: 'err' });
      return false;
    }
    await load();
    setPeopleMsg({ text: okText, kind: 'ok' });
    return true;
  }

  async function sendInvite(e: FormEvent) {
    e.preventDefault();
    const email = invite.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setPeopleMsg({ text: 'ENTER A VALID GOOGLE EMAIL', kind: 'err' });
    setBusy('invite');
    const ok = await teamAction('/invite', { email }, '✓ REQUEST SENT. YOUR FRIEND ACCEPTS IT IN THEIR INBOX ON THE PASSES PAGE.');
    setBusy('');
    if (ok) setInvite('');
  }

  async function removePerson(email: string) {
    if (!confirm('Remove ' + email + ' from the team? They will be taken out of every event.')) return;
    setBusy('rm' + email);
    await teamAction('/remove', { email }, '✓ REMOVED');
    setBusy('');
  }
  async function cancelInvite(email: string) {
    setBusy('rm' + email);
    await teamAction('/cancel-invite', { email }, '✓ REQUEST CANCELLED');
    setBusy('');
  }

  async function leave() {
    const nc = isCaptain() ? nextCaptain() : null;
    const text = isCaptain()
      ? nc
        ? 'Leave this team? ' + (nc.name || nc.email) + ' becomes the captain.'
        : 'Leave this team? You are the only member, so the team is closed and its waiting requests are cancelled.'
      : 'Leave this team? You are taken out of its events. You can join or make another team afterwards.';
    if (!confirm(text)) return;
    setBusy('leave');
    const r = await api('/leave', { method: 'POST' });
    if (!r.ok) {
      setBusy('');
      return setPeopleMsg({ text: upper(r.data.error), kind: 'err' });
    }
    location.replace('/passes');
  }

  async function switchMode() {
    const solo = !T!.team.solo;
    if (!solo && !confirm('Play with a team? You can then send requests to friends (2 to 4 people open every pass).')) return;
    setBusy('mode');
    const r = await api('/mode', { method: 'POST', body: { solo } });
    setBusy('');
    if (!r.ok) return setPeopleMsg({ text: upper(r.data.error), kind: 'err' });
    render(r.data);
    setPeopleMsg({ text: solo ? '✓ YOU ARE PLAYING ALONE' : '✓ YOU CAN NOW ADD MEMBERS BY THEIR GOOGLE EMAIL', kind: 'ok' });
  }

  async function saveName(e: FormEvent) {
    e.preventDefault();
    const r = await api('', { method: 'PATCH', body: { name: rename } });
    if (!r.ok) return setTopMsg({ text: upper(r.data.error), kind: 'err' });
    renameDirty.current = false;
    await load();
    setTopMsg({ text: '✓ TEAM NAME SAVED', kind: 'ok' });
  }

  async function startPayment(body: Data, key: string) {
    setBusy(key);
    setPayMsg({ text: 'PREPARING YOUR PAYMENT…' });
    const r = await api('/payments', { method: 'POST', body });
    setBusy('');
    if (!r.ok) return setPayMsg({ text: upper(r.data.error), kind: 'err' });
    setPicked(new Set());
    setGo(null);
    render(r.data);
    setPayMsg(NO_MSG);
    setTimeout(() => payboxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  }

  async function cancelPayment() {
    const p = awaiting();
    if (!p) return;
    setBusy('cancelPay');
    const r = await api('/payments/' + encodeURIComponent(p.id), { method: 'DELETE' });
    setBusy('');
    if (!r.ok) return setPayMsg({ text: upper(r.data.error), kind: 'err' });
    render(r.data);
    setPayMsg({
      text: 'PAYMENT CANCELLED. If you already paid this amount, make a new payment and send that UTR with it: the organisers will match it.',
      kind: 'ok',
    });
  }

  async function onShot(f: File | undefined) {
    setShot(null);
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return setPayMsg({ text: 'THE SCREENSHOT MUST BE A JPG, PNG OR WEBP IMAGE', kind: 'err' });
    try {
      setShot(await shrink(f));
      setPayMsg(NO_MSG);
    } catch {
      setPayMsg({ text: 'THIS IMAGE COULD NOT BE READ. TRY ANOTHER SCREENSHOT', kind: 'err' });
    }
  }

  async function sendPayment(e: FormEvent) {
    e.preventDefault();
    const p = awaiting();
    if (!p) return;
    const u = utr.replace(/\s/g, '');
    if (!/^\d{12}$/.test(u)) return setPayMsg({ text: 'THE UTR IS THE 12-DIGIT UPI REFERENCE NUMBER ON THE PAYMENT SCREEN', kind: 'err' });
    if (!shot) return setPayMsg({ text: 'ADD THE PAYMENT SCREENSHOT', kind: 'err' });
    setBusy('sendPay');
    const r = await api('/payments/' + encodeURIComponent(p.id) + '/submit', { method: 'POST', body: { utr: u, screenshot: shot } });
    setBusy('');
    if (!r.ok) return setPayMsg({ text: upper(r.data.error), kind: 'err' });
    setShot(null);
    setUtr('');
    render(r.data);
    setPayMsg({ text: '✓ PAYMENT SENT. IT IS UNDER REVIEW: ONCE THE ORGANISERS APPROVE IT, YOUR EVENTS OPEN AND YOUR TEAM QR APPEARS.', kind: 'ok' });
  }

  function tick(ev: Data, email: string, on: boolean) {
    let order = (ticks[ev.id] || []).slice();
    if (on) order.push(email);
    else order = order.filter((x) => x !== email);
    let dropped = '';
    while (order.length > ev.max_size) {
      const first = order.shift()!;
      dropped = dropped ? dropped + ', ' + nameOf(first) : nameOf(first);
    }
    setTicks((t) => ({ ...t, [ev.id]: order }));
    setPickNote((p) => ({ ...p, [ev.id]: { n: order.length, dropped: dropped.toUpperCase() } }));
  }

  async function register(ev: Data) {
    const members = ticks[ev.id] || [];
    if (members.length < ev.min_size || members.length > ev.max_size) {
      setPickNote((p) => ({ ...p, [ev.id]: { n: members.length } }));
      const t = pickText(ev, members.length);
      return setPlanMsg({
        text: members.length ? t.replace(/^⚠ /, '') : ev.title + ': TICK ' + sizeText(ev) + ' PLAYER' + (ev.max_size === 1 ? '' : 'S'),
        kind: 'err',
      });
    }
    setBusy('reg' + ev.id);
    setPlanMsg({ text: 'REGISTERING…' });
    const r = await api('/entries', { method: 'POST', body: { event_id: ev.id, members } });
    setBusy('');
    if (!r.ok) return setPlanMsg({ text: upper(r.data.error), kind: 'err' });
    setTicks((x) => omit(x, ev.id));
    setPickNote((x) => omit(x, ev.id));
    render(r.data);
    setPlanMsg({ text: '✓ REGISTERED FOR ' + ev.title, kind: 'ok' });
  }

  async function unregister(entryId: string) {
    if (!confirm('Remove this entry from the event?')) return;
    setBusy('un' + entryId);
    const r = await api('/entries/' + encodeURIComponent(entryId), { method: 'DELETE' });
    setBusy('');
    if (!r.ok) return setPlanMsg({ text: upper(r.data.error), kind: 'err' });
    render(r.data);
    setPlanMsg({ text: '✓ ENTRY REMOVED', kind: 'ok' });
  }

  /* ---------- views ---------- */
  const header = (
    <header className="top no-print">
      <a className="brand" href="/">
        ASTRA<em>NOVA</em>
      </a>
      <a className="back" href="/passes">
        ◀ PASSES &amp; TEAMS
      </a>
    </header>
  );

  if (view === 'loading')
    return (
      <>
        {header}
        <main className="wide-main">
          <div className="box">
            <p className="loading">LOADING YOUR TEAM…</p>
          </div>
        </main>
      </>
    );
  if (view === 'signedOut')
    return (
      <>
        {header}
        <main className="wide-main">
          <div className="box">
            <p className="kicker">{'// PLAYER LOGIN'}</p>
            <h1>Sign in to see your team</h1>
            <a className="pbtn mint wide" href={signInHref}>
              ▶ SIGN IN
            </a>
          </div>
        </main>
      </>
    );
  if (view === 'broken' || !T)
    return (
      <>
        {header}
        <main className="wide-main">
          <div className="box">
            <p className="kicker">{'// ERROR'}</p>
            <h1>Team unavailable</h1>
            <p className="lead">{broken}</p>
            <a className="pbtn" href="/passes">
              ◀ PASSES &amp; TEAMS
            </a>
          </div>
        </main>
      </>
    );

  const v = T;
  const t = v.team;
  const hasPasses = v.passes.length > 0;
  const goBar = (text: string) => (
    <p className="gobar" role="status">
      {text}
    </p>
  );

  /* status bar */
  const review = (v.payments as Data[]).filter((p) => p.status === 'review').length;
  let sb: [string, string];
  const aw = awaiting();
  if (t.locked) sb = ['okbar', 'REGISTRATION IS CLOSED. THIS IS YOUR FINAL TEAM AND LINE-UP.'];
  else if (aw && isCaptain()) sb = ['warnbar', 'NEXT: PAY ₹' + Number(aw.amount).toFixed(2) + ' BY UPI, THEN SEND THE UTR AND THE SCREENSHOT BELOW (STEP 2).'];
  else if (!hasPasses)
    sb = ['warnbar', 'NEXT: ' + (accepted().length < 2 && isCaptain() && !t.solo ? 'ADD YOUR TEAM MEMBERS, THEN ' : '') + 'CHOOSE YOUR PASS' + (t.solo ? '' : 'ES') + ' AND PAY (STEP 2).'];
  else if (review && !t.approved)
    sb = ['warnbar', '⏳ PAYMENT UNDER REVIEW. ONCE THE ORGANISERS APPROVE IT, YOUR EVENTS OPEN FOR REGISTRATION AND YOUR TEAM QR APPEARS.'];
  else if (review)
    sb = ['warnbar', '⏳ A NEWER PAYMENT IS UNDER REVIEW. ITS PASSES AND MEMBERS OPEN ONCE THE ORGANISERS APPROVE IT. REGISTER FOR YOUR APPROVED EVENTS BELOW.'];
  else if (!t.name && isCaptain()) sb = ['warnbar', '✓ PAYMENT APPROVED. NEXT: GIVE YOUR TEAM A NAME ABOVE, THEN REGISTER FOR YOUR EVENTS (STEP 3).'];
  else sb = ['okbar', '✓ PAYMENT APPROVED. REGISTER FOR YOUR EVENTS BELOW UNTIL ' + (t.lock_at ? dateTime(t.lock_at).toUpperCase() : 'THE LOCK') + '.'];

  /* people */
  const u = unpaid();
  const shared = (v.passes as Data[]).filter((p) => !p.individual); // every member holds these
  const hasShared = shared.length > 0;
  const perPerson = shared.reduce((s, p) => s + ((v.pass_options as Data[]).find((o) => o.id === p.id)?.price || 0), 0);
  const indiv = (v.passes as Data[]).filter((p) => p.individual && p.status === 'paid');
  const nameOfEmail = (e: string) => (v.people as Data[]).find((x) => x.email === e)?.name || e;
  const qrPasses = (v.passes as Data[])
    .filter((p) => p.status === 'paid' && (!p.individual || p.holders?.length))
    .map((p) => ({ title: p.title as string, who: p.individual && !t.solo ? (p.holders as string[]).map(nameOfEmail).join(', ') : '' }));
  const invitedN = (v.people as Data[]).filter((x) => x.status === 'invited').length;
  const toTeam = !!t.solo;
  const toSolo = !t.solo && accepted().length === 1 && !invitedN && !hasPasses;
  const mine = me();
  const canLeave = !!mine && !t.locked && !mine.paid && !mine.in_review;
  const nc = nextCaptain();

  const peopleNote = t.solo
    ? 'You are playing alone: no team requests. Alone you can buy only passes with an event one person can play; Hackathon and Flagship need a team of 2 or more.'
    : isCaptain()
      ? t.locked
        ? 'The team is locked.'
        : v.people.length < v.max_people
          ? 'Add up to ' + (v.max_people - 1) + ' friends by their Google email. They must sign in on this website first, then they accept your request in their INBOX on the passes page.' +
            (hasShared
              ? ' Your team has already bought ' + v.due_per_person.titles.join(' + ') + ': only someone who already holds the same pass' + (v.due_per_person.count === 1 ? '' : 'es') + ' can be added. Anyone else is declined.'
              : ' Add everyone before you pay: once your team has bought passes, only someone who already holds the same passes can join.') +
            ' The Workshop Pass is per person: a friend can join without it.'
          : 'Your team is full.'
      : 'Only the captain can add or remove people.';

  /* passes & payment area */
  let payArea: ReactNode = null;
  if (!isCaptain()) {
    payArea = aw ? (
      <p className="hint">Your captain has started a payment of {rupees(aw.amount)}.</p>
    ) : hasPasses ? null : (
      <p className="hint">Your captain chooses the passes and pays for the whole team.</p>
    );
  } else if (aw) payArea = payBox(aw);
  else if (t.locked) payArea = null;
  else if (hasPasses && u.length) payArea = <p className="hint">Pay for the members who have not paid (step 1) before adding more passes.</p>;
  else payArea = picker();
  const hist = (v.payments as Data[]).filter((p) => p.status !== 'awaiting');

  /* events */
  const paidMembers = accepted().filter((x) => x.paid);
  let planNote = !v.events.length
    ? 'Your events appear here once you pay for a pass. They open for registration when the organisers approve the payment.'
    : canEdit()
      ? 'Press REGISTER on an event and tick who plays, as many as the event allows. Tick the next players and register again for another entry (for example two pairs in a 2-player event). Only members whose payment is approved can be picked. Change it until the lock.'
      : t.locked
        ? 'Line-ups are final.'
        : 'Only the captain can register.';
  if (canEdit() && v.events.length && !paidMembers.length) planNote += ' No member has paid yet.';

  return (
    <>
      {header}
      <main className="wide-main">
        <div>
          <div className="box">
            <p className="kicker">
              {'// TEAM · '}
              <span>{t.form_team_id ? t.form_team_id + ' · ' + t.id : t.id}</span>
            </p>
            <h1>{t.solo ? 'PLAYING ALONE · ' + (t.name || '') : t.name || 'TEAM WITHOUT A NAME'}</h1>
            {canEdit() && !t.solo && (
              <div className="row no-print" style={{ margin: '0 0 14px' }}>
                <form className="inline-form" style={{ flex: 1 }} onSubmit={saveName}>
                  <input
                    maxLength={40}
                    aria-label="Team name"
                    value={rename}
                    placeholder="team name (needed before you register for events)"
                    onChange={(e) => {
                      renameDirty.current = true;
                      setRename(e.target.value);
                    }}
                  />
                  <button className="pbtn" type="submit">
                    {t.name ? 'RENAME' : 'SAVE NAME'}
                  </button>
                </form>
              </div>
            )}
            <p className={sb[0]}>{sb[1]}</p>
            {v.warnings.length > 0 && isCaptain() && (
              <details className="warnbar">
                <summary>
                  ⚠ {v.warnings.length} TIME CLASH{v.warnings.length === 1 ? '' : 'ES'} (a player is in two events at the same time) · TAP TO SEE
                </summary>
                <ul className="hint">
                  {(v.warnings as string[]).map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </details>
            )}
            <Line m={topMsg} />
          </div>

          <div className="box qrbox">
            <p className="kicker">{t.solo ? '// YOUR QR' : '// TEAM QR'}</p>
            <div className="qrs">
              {t.qr && (
                <figure>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className="qr" src={t.qr} alt={t.solo ? 'Your QR' : 'Team QR'} />
                  <figcaption>
                    {qrPasses.map((x, i) => (
                      <span className="qr-pass" key={i}>
                        {x.title}
                        {x.who && <small>{'ONLY ' + x.who}</small>}
                      </span>
                    ))}
                  </figcaption>
                </figure>
              )}
            </div>
            <p className="hint">
              {t.qr
                ? t.solo
                  ? 'Your own QR, with your passes. Show it at the gate and at each event desk, with your college ID.'
                  : 'One QR for the whole team, with all your passes. Every member sees the same QR. Show it at the gate and at each event desk, with your college ID: it shows your team, passes and who plays in each event.' +
                    (indiv.length ? ' The Workshop Pass is per person: the QR names the members who hold it, and only they enter the workshop.' : '')
                : (t.solo ? 'Your QR' : 'Your team QR') + ' appears here once the organisers approve your payment.'}
            </p>
            {t.qr && (
              <div className="row no-print" style={{ justifyContent: 'center' }}>
                <button className="pbtn mint" type="button" onClick={() => window.print()}>
                  PRINT / SAVE AS PDF
                </button>
              </div>
            )}
          </div>

          <div className="box">
            <p className="kicker">
              {'// 1 · PEOPLE '}
              <span>{'· ' + v.people.length + ' / ' + v.max_people}</span>
            </p>
            <ul className="plist">
              {(v.people as Data[]).map((pp) => {
                const d = pp.passes_due;
                return (
                  <li key={pp.email}>
                    <b>
                      {pp.name || pp.email}
                      {pp.name ? ' · ' + pp.email : ''}
                      {pp.college ? ' · ' + pp.college : ''}
                    </b>
                    {pp.role === 'captain' ? (
                      <span className="tag ok">★ CAPTAIN</span>
                    ) : pp.status === 'accepted' ? (
                      <span className="tag ok">✓ IN TEAM</span>
                    ) : (
                      <span className="tag wait">REQUEST WAITING</span>
                    )}
                    {pp.status === 'accepted' && (pp.individual_passes as string[] | undefined)?.length ? (
                      <>
                        {' '}
                        <span className="tag ok">✓ {(pp.individual_passes as string[]).join(' + ')}</span>
                      </>
                    ) : null}
                    {pp.status === 'accepted' && hasShared && (
                      <>
                        {' '}
                        {pp.paid ? (
                          <span className="tag ok">PAID</span>
                        ) : pp.in_review ? (
                          <span className="tag wait">PAYMENT UNDER REVIEW</span>
                        ) : (
                          <span className="tag bad">NOT PAID</span>
                        )}
                      </>
                    )}
                    {pp.status === 'invited' && pp.holds_passes ? (
                      <>
                        {' '}
                        <span className="tag ok">✓ HAS THE PASS{v.passes.length === 1 ? '' : 'ES'}</span>
                      </>
                    ) : pp.status === 'invited' && d && d.count && d.in_review ? (
                      <>
                        {' '}
                        <span className="due" title={d.titles.join(' + ')}>
                          HAS BOUGHT {d.titles.join(' + ')}: PAYMENT UNDER REVIEW, CAN JOIN ONCE APPROVED
                        </span>
                      </>
                    ) : d && d.count ? (
                      <>
                        {' '}
                        <span className="due" title={d.titles.join(' + ')}>
                          {pp.status === 'accepted'
                            ? d.count + ' PASS' + (d.count === 1 ? '' : 'ES') + ' LEFT TO PAY · ' + rupees(d.amount) + ': CANNOT PLAY OR ENTER UNTIL PAID'
                            : 'CANNOT JOIN: DOES NOT HAVE ' + d.titles.join(' + ')}
                        </span>
                      </>
                    ) : null}
                    {canEdit() && pp.role !== 'captain' && (
                      <button
                        type="button"
                        className="small-btn danger no-print"
                        disabled={busy === 'rm' + pp.email}
                        onClick={() => (pp.status === 'accepted' ? removePerson(pp.email) : cancelInvite(pp.email))}
                      >
                        {pp.status === 'accepted' ? 'REMOVE' : 'CANCEL'}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            {canEdit() && !t.solo && v.people.length < v.max_people && (
              <form className="inline-form no-print" noValidate onSubmit={sendInvite}>
                <input
                  type="email"
                  maxLength={120}
                  value={invite}
                  onChange={(e) => setInvite(e.target.value)}
                  placeholder="friend's Google email"
                  autoComplete="off"
                  aria-label="Friend's Google email"
                />
                <button className="pbtn mint" type="submit" disabled={busy === 'invite'}>
                  {busy === 'invite' ? 'SENDING…' : 'SEND REQUEST'}
                </button>
              </form>
            )}
            <Line m={peopleMsg} />
            <p className="hint no-print">{peopleNote}</p>
            {hasPasses && u.length > 0 && canEdit() && !aw && (
              <div className="no-print">
                <p className="warnbar" style={{ margin: '14px 0 10px' }}>
                  {u.length} MEMBER{u.length === 1 ? ' HAS' : 'S HAVE'} NOT PAID: {u.map((x) => x.name || x.email).join(', ')}. Every member
                  holds the same passes: {rupees(perPerson)} each for {shared.map((p) => p.title).join(' + ')}.
                </p>
                <button className="pbtn mint" type="button" disabled={busy === 'payMembers'} onClick={() => startPayment({ members: true }, 'payMembers')}>
                  PAY FOR {u.length === 1 ? 'THIS MEMBER' : 'THESE MEMBERS'} · {rupees(perPerson * u.length)}
                </button>
              </div>
            )}
            {canEdit() &&
              !t.solo &&
              !aw &&
              !t.locked &&
              (v.passes as Data[])
                .filter((p) => p.individual && (p.can_buy_for as string[] | undefined)?.length)
                .map((p) => {
                  const price = (v.pass_options as Data[]).find((o) => o.id === p.id)?.price || 0;
                  const forWho = p.can_buy_for as string[];
                  const ticked = forWho.filter((e) => indPick.has(e));
                  return (
                    <div className="no-print indbuy" key={p.id}>
                      <p className="warnbar" style={{ margin: '14px 0 10px' }}>
                        {p.title} FOR MEMBERS: it is per person, and {forWho.map(nameOf).join(', ')}{' '}
                        {forWho.length === 1 ? 'does' : 'do'} not hold it yet. Tick who should get it: {rupees(price)} each.
                      </p>
                      <div className="passpick">
                        {forWho.map((e) => (
                          <label className={indPick.has(e) ? 'on' : ''} key={e}>
                            <span>
                              <input
                                type="checkbox"
                                checked={indPick.has(e)}
                                onChange={(ev) =>
                                  setIndPick((s) => {
                                    const nx = new Set(s);
                                    if (ev.target.checked) nx.add(e);
                                    else nx.delete(e);
                                    return nx;
                                  })
                                }
                              />
                              {nameOf(e)}
                            </span>
                            <small>{rupees(price)}</small>
                          </label>
                        ))}
                      </div>
                      <button
                        className="pbtn mint"
                        type="button"
                        disabled={!ticked.length || busy === 'payInd'}
                        onClick={() => startPayment({ individual: p.id, emails: ticked }, 'payInd')}
                      >
                        {ticked.length
                          ? 'PAY ' + p.title + ' FOR ' + ticked.length + ' MEMBER' + (ticked.length === 1 ? '' : 'S') + ' · ' + rupees(price * ticked.length)
                          : 'TICK WHO GETS THE ' + p.title}
                      </button>
                    </div>
                  );
                })}
            {canEdit() && (toTeam || toSolo) && (
              <div className="leaverow no-print">
                <button className="small-btn" type="button" disabled={busy === 'mode'} onClick={switchMode}>
                  {toTeam ? 'PLAY WITH A TEAM INSTEAD' : 'PLAY ALONE INSTEAD'}
                </button>
                <span className="hint">
                  {toTeam
                    ? hasPasses
                      ? 'You can switch, but your passes are already bought: only someone who holds the same passes could join.'
                      : 'Add friends to open every pass (2 or more people).'
                    : 'No team requests; only passes with an event one person can play.'}
                </span>
              </div>
            )}
            {mine && !t.locked && (
              <div className="leaverow no-print">
                {canLeave && (
                  <button className="small-btn danger" type="button" disabled={busy === 'leave'} onClick={leave}>
                    {busy === 'leave' ? 'LEAVING…' : 'LEAVE TEAM'}
                  </button>
                )}
                <span className="hint">
                  {mine.paid
                    ? 'Your passes are paid, so you cannot leave this team.'
                    : mine.in_review
                      ? 'A payment that covers you is under review, so you cannot leave now.'
                      : isCaptain()
                        ? nc
                          ? 'If you leave, ' + (nc.name || nc.email) + ' becomes the captain.'
                          : 'You are the only member: leaving closes the team.'
                        : 'You can leave while your passes are not paid.'}
                </span>
              </div>
            )}
          </div>

          <div className="box">
            <p className="kicker">{'// 2 · PASSES & PAYMENT'}</p>
            <div className="chips">
              {hasPasses ? (
                (v.passes as Data[]).map((x) => (
                  <span className="chip" key={x.id}>
                    {x.title} · {x.status === 'paid' ? '✓ PAID' : '⏳ UNDER REVIEW'}
                  </span>
                ))
              ) : (
                <span className="res">NO PASSES YET</span>
              )}
            </div>
            <p className="hint no-print">
              {hasPasses
                ? 'Every member holds all of these passes. You can buy more passes later; their events open once that payment is approved.'
                : ''}
            </p>
            {(v.passes as Data[]).some((x) => x.id === 'hackathon') && (
              <p className="no-print">
                <a className="pbtn mint" href={HACKATHON_URL}>
                  ▶ HACKATHON ROUND 1 · SUBMIT
                </a>
              </p>
            )}
            <div className="no-print" ref={payAreaRef}>
              {go && go.where === 'pay' && goBar(go.text)}
              {payArea}
            </div>
            <Line m={payMsg} />
            {hist.length > 0 && (
              <div className="no-print">
                <p className="kicker" style={{ marginTop: 18 }}>
                  {'// PAYMENTS'}
                </p>
                <ul className="hist">
                  {hist.map((p) => (
                    <li key={p.id}>
                      {p.status === 'approved' ? (
                        <span className="tag ok">✓ APPROVED</span>
                      ) : p.status === 'review' ? (
                        <span className="tag wait">⏳ UNDER REVIEW</span>
                      ) : (
                        <span className="tag bad">✕ REJECTED</span>
                      )}{' '}
                      <b>{rupees(p.amount)}</b> ·{' '}
                      {p.kind === 'members'
                        ? 'Passes for ' + (p.emails as string[]).map(nameOf).join(', ')
                        : p.kind === 'individual'
                        ? (p.pass_ids as string[]).map(passTitle).join(' + ') + ' for ' + (p.emails as string[]).map(nameOf).join(', ')
                        : (p.pass_ids as string[]).map(passTitle).join(' + ') + ' · ' + p.emails.length + ' member' + (p.emails.length === 1 ? '' : 's')}{' '}
                      · UTR {p.utr || ''} · sent {dateTime(p.submitted_at)}
                      {p.status === 'rejected' && p.reason && (
                        <>
                          <br />
                          <span className="x">REASON: {p.reason}. Make a new payment to keep these passes.</span>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="box">
            <p className="kicker">{'// 3 · REGISTER FOR EVENTS'}</p>
            <p className="hint">{planNote}</p>
            <Line m={planMsg} />
            <div>{(v.events as Data[]).map(eventBox)}</div>
          </div>
        </div>
      </main>
    </>
  );

  function picker() {
    if (!v.upi.id) return <p className="warnbar">PAYMENTS OPEN SOON. Come back in a little while.</p>;
    const n = accepted().length;
    const waiting = (v.people as Data[]).filter((p) => p.status === 'invited').length;
    const opts = (v.pass_options as Data[]).filter((o) => !o.held);
    const pickedNow = [...picked].filter((id) => opts.some((o) => o.id === id));
    const blockedNow = (id: string) => {
      const o = opts.find((x) => x.id === id)!;
      if (o.blocked) return o.blocked;
      const other = pickedNow.filter((x) => x !== id);
      if ((id === 'tech' && other.includes('non-tech')) || (id === 'non-tech' && other.includes('tech')))
        return 'Tech and Non-Tech cannot be combined: choose the Tech + Non-Tech Pass';
      if (id === 'tech-non-tech' && (other.includes('tech') || other.includes('non-tech'))) return 'already covers Tech and Non-Tech';
      if ((id === 'tech' || id === 'non-tech') && other.includes('tech-non-tech')) return 'already included in the Tech + Non-Tech Pass';
      return '';
    };
    const per = pickedNow.reduce((s, id) => s + opts.find((o) => o.id === id)!.price, 0);
    return (
      <>
        <p className="hint">
          {hasPasses ? 'Add more passes:' : 'Tick one or more passes.'}{' '}
          {t.solo
            ? 'You pay for yourself: the pass price × 1.'
            : 'Every member gets the same passes, so the amount is the pass prices × ' + n + ' member' + (n === 1 ? '' : 's') + '.'}
          {n < 2
            ? ' Alone, only passes with an event one person can play are open' +
              (t.solo ? '.' : ': when 2 or more people are in the team, every pass opens.')
            : ''}
        </p>
        <div className="passpick">
          {opts.map((o) => {
            const on = picked.has(o.id);
            const why = on ? '' : blockedNow(o.id);
            return (
              <label className={(on ? 'on' : '') + ' ' + (why ? 'off' : '')} key={o.id}>
                <span>
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={!!why}
                    onChange={(e) =>
                      setPicked((s) => {
                        const nx = new Set(s);
                        if (e.target.checked) nx.add(o.id);
                        else nx.delete(o.id);
                        return nx;
                      })
                    }
                  />
                  {o.title}
                </span>
                <small>
                  {rupees(o.price)} per person{why ? ' · ' + why : ''}
                </small>
              </label>
            );
          })}
        </div>
        <p className="total">{pickedNow.length ? rupees(per) + ' × ' + n + ' = ' + rupees(per * n) : 'NO PASS CHOSEN'}</p>
        {waiting > 0 && (
          <p className="warnbar">
            {waiting} REQUEST{waiting === 1 ? ' IS' : 'S ARE'} STILL WAITING. Once you pay, they can no longer join (they would not have
            your passes). Let them accept first, or pay without them.
          </p>
        )}
        <p className="fakewarn" style={{ margin: '0 0 12px' }}>
          <b>⚠ WARNING</b>Pay the real amount and send the real screenshot. Fake, edited or reused payment screenshots get the whole team
          DISQUALIFIED.
        </p>
        <button
          className="pbtn mint"
          type="button"
          disabled={!pickedNow.length || busy === 'pay'}
          onClick={() => startPayment({ passes: [...picked] }, 'pay')}
        >
          ▶ PAY {pickedNow.length ? rupees(per * n) : ''}
        </button>
      </>
    );
  }

  function payBox(p: Data) {
    const what =
      p.kind === 'members'
        ? 'passes for ' + (p.emails as string[]).map(nameOf).join(', ')
        : p.kind === 'individual'
        ? (p.pass_ids as string[]).map(passTitle).join(' + ') + ' for ' + (p.emails as string[]).map(nameOf).join(', ')
        : (p.pass_ids as string[]).map(passTitle).join(' + ') + ' for ' + p.emails.length + ' member' + (p.emails.length === 1 ? '' : 's');
    return (
      <div className="paybox" ref={payboxRef}>
        <p className="kicker" style={{ margin: 0 }}>
          {'// PAY BY UPI · ' + p.id}
        </p>
        <div className="amt">{rupees(p.amount)}</div>
        <p className="hint" style={{ margin: 0, textAlign: 'center' }}>
          {what}. Pay this exact amount, paise included: it tells the organisers which payment is yours.
        </p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {p.upi_qr && <img src={p.upi_qr} alt={'UPI QR code for ' + rupees(p.amount)} />}
        <p className="upi">
          UPI ID <b>{v.upi.id}</b> · NOTE <b>{p.id}</b>
        </p>
        <a className="pbtn wide" href={p.upi_link}>
          OPEN MY UPI APP (ON A PHONE)
        </a>
        <ol>
          <li>Scan the QR in GPay, PhonePe or Paytm (or press the button on your phone). The amount and note are filled in.</li>
          <li>Pay, copy the 12-digit UPI reference (UTR) and take a screenshot of the successful payment.</li>
          <li>
            Type the UTR below, add the screenshot and press SEND. Your passes show UNDER REVIEW; once the organisers approve the
            payment, your events open and your team QR appears.
          </li>
        </ol>
        <p className="fakewarn" role="alert">
          <b>⚠ WARNING · FAKE SCREENSHOTS = DISQUALIFIED</b>Every payment is matched with the bank statement: UTR and exact amount. A
          fake, edited, cropped-out or reused screenshot, or a UTR that is not yours, gets the WHOLE TEAM DISQUALIFIED from Astranova
          2K27.
        </p>
        <form className="payform" onSubmit={sendPayment}>
          <label>
            UPI REFERENCE (UTR) · 12 DIGITS
            <input
              inputMode="numeric"
              autoComplete="off"
              maxLength={16}
              placeholder="e.g. 412345678901"
              required
              value={utr}
              onChange={(e) => setUtr(e.target.value)}
            />
          </label>
          <label>
            PAYMENT SCREENSHOT · JPG OR PNG
            <input type="file" accept="image/jpeg,image/png,image/webp" required onChange={(e) => onShot(e.target.files?.[0])} />
          </label>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {shot && <img className="shotprev" src={shot} alt="Your screenshot" />}
          <button className="pbtn mint wide" type="submit" disabled={busy === 'sendPay'}>
            {busy === 'sendPay' ? 'SENDING…' : '▶ SEND UTR AND SCREENSHOT'}
          </button>
        </form>
        <div className="row">
          <button className="pbtn ghost" type="button" disabled={busy === 'cancelPay'} onClick={cancelPayment}>
            CANCEL THIS PAYMENT
          </button>
        </div>
      </div>
    );
  }

  function resultsLine(ev: Data, e: Data) {
    if (!e.rounds.length) return null;
    const rounds = (e.rounds as Data[]).slice().sort((a, b) => a.round_no - b.round_no);
    return (
      <div className="res">
        {rounds.map((r, i) => {
          const rd = (ev.rounds as Data[]).find((x) => x.round_no === r.round_no) || { name: 'ROUND ' + r.round_no };
          const next = (ev.rounds as Data[]).find((x) => x.round_no === r.round_no + 1);
          return (
            <Fragment key={r.round_no}>
              {i > 0 && <br />}
              {rd.name}
              {r.played_at ? ': PLAYED ' + time(r.played_at) : ''}
              {r.result === 'qualified' && (
                <>
                  {' '}
                  <span className="q">🏆 QUALIFIED{next ? ' FOR ' + next.name : ''}</span>
                </>
              )}
              {r.result === 'not_qualified' && (
                <>
                  {' '}
                  <span className="x">NOT QUALIFIED</span>
                </>
              )}
              {r.result === 'disqualified' && (
                <>
                  {' '}
                  <span className="x">DISQUALIFIED</span>
                </>
              )}
            </Fragment>
          );
        })}
      </div>
    );
  }

  function eventBox(ev: Data) {
    const solo = ev.max_size === 1;
    const rule = solo ? 'SOLO · EACH PLAYER ENTERS ALONE' : 'TEAM OF ' + (ev.min_size === ev.max_size ? ev.min_size : ev.min_size + '–' + ev.max_size);
    const editable = canEdit() && !ev.closed;
    const chosen = ticks[ev.id] || [];
    const pn = pickNote[ev.id] || { n: chosen.length };
    const pickCls = 'msg pickmsg no-print' + (pn.n >= ev.min_size && pn.n <= ev.max_size ? ' ok' : pn.n ? ' err' : '');
    const goHere = go && go.where === 'ev' && go.ev === ev.id;
    return (
      <section className={'ev' + (goHere ? ' go' : '')} data-ev={ev.id} key={ev.id}>
        {goHere && goBar(go!.text)}
        <h3>
          {ev.title} {ev.status === 'review' && <span className="tag wait">OPENS AFTER APPROVAL</span>}{' '}
          {ev.closed && <span className="tag bad">CLOSED</span>}
        </h3>
        <div className="rule">
          {rule}
          {ev.register_until ? ' · REGISTER BY ' + dateTime(ev.register_until).toUpperCase() : ''}
          {ev.capacity ? ' · LIMITED TO ' + ev.capacity + ' ENTRIES' : ''}
        </div>
        <ul className="rounds">
          {(ev.rounds as Data[]).map((r) => (
            <li key={r.round_no}>
              {r.name}
              {r.starts_at ? ' · ' + day(r.starts_at) + ' ' + time(r.starts_at) : ''}
              {r.online ? ' · ONLINE' : ''}
              {r.max_qualifiers ? ' · TOP ' + r.max_qualifiers + ' GO ON' : ''}
            </li>
          ))}
        </ul>
        {ev.entries.length ? (
          (ev.entries as Data[]).map((e) => {
            const played = (e.rounds as Data[]).some((r) => r.played_at);
            return (
              <Fragment key={e.id}>
                <div className="entry">
                  {ev.entries.length > 1 ? <span className="tag">ENTRY {e.label}</span> : <span className="tag ok">✓ REGISTERED</span>}
                  {(e.members as string[]).map((m) => (
                    <span className="chip" key={m}>
                      {nameOf(m)}
                    </span>
                  ))}
                  {editable && !played && (
                    <button className="small-btn danger no-print" type="button" disabled={busy === 'un' + e.id} onClick={() => unregister(e.id)}>
                      REMOVE
                    </button>
                  )}
                </div>
                {resultsLine(ev, e)}
              </Fragment>
            );
          })
        ) : (
          <p className="res">NOT REGISTERED</p>
        )}
        {isCaptain() && ev.can_register && !t.name ? (
          <p className="note">⚠ Give your team a name (at the top of this page) to register.</p>
        ) : isCaptain() && ev.note && !(ev.entries.length && ev.entries.length >= ev.max_entries) ? (
          <p className="note">⚠ {ev.note}</p>
        ) : null}
        {editable && ev.can_register && t.name && (
          <>
            <div className="picks no-print">
              {((ev.free_members as string[]) || []).map((email) => (
                <label key={email}>
                  <input type="checkbox" value={email} checked={chosen.includes(email)} onChange={(e) => tick(ev, email, e.target.checked)} />{' '}
                  {nameOf(email)}
                </label>
              ))}
            </div>
            <p className={pickCls} role="status">
              {pickText(ev, pn.n, pn.dropped)}
            </p>
            <div className="row no-print">
              <button className="small-btn" type="button" disabled={busy === 'reg' + ev.id} onClick={() => register(ev)}>
                REGISTER{ev.entries.length ? ' ANOTHER ENTRY' : ''}
              </button>
            </div>
          </>
        )}
      </section>
    );
  }
}
