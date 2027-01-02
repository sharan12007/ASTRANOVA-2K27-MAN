'use client';

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { getUser, isReady } from '@/lib/auth';
import { call, type CallOpts, type Data } from '@/lib/api';
import { HACKATHON_URL } from '@/lib/config';
import { useLive } from '@/lib/live';
import { clearDraft, readDraft, writeDraft } from '@/lib/draft';
import { andList, dateTime, day, firstName, NO_MSG, plain, rupees, time, type Msg } from '@/lib/ui';
import { roomOf } from '@/content/rooms';
import { StepBar, type StepKey, type StepState } from '@/components/register/StepBar';
import { track } from '@/lib/analytics';
import { OfferLine, Was } from '@/components/passes/Offer';
import { PayOnce, PayOnceNote } from '@/components/shared/PayOnce';
import { PassPrompts } from '@/components/passes/PassPrompts';
import type { OfferInfo } from '@/lib/offer';

type View = 'loading' | 'signedOut' | 'team' | 'broken';
type Step = Exclude<StepKey, 'profile'>;
const STEP_KEYS: Step[] = ['team', 'pass', 'pay', 'events'];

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

const pl = (k: number, one = 'player', many = 'players') => k + ' ' + (k === 1 ? one : many);
const sizeText = (ev: Data) => (ev.min_size === ev.max_size ? String(ev.min_size) : ev.min_size + ' to ' + ev.max_size);

/** "DAY 1 · 10:00 am" from a round's start (8 Jan = Day 1, 9 Jan = Day 2). */
function whenText(ts: string | null | undefined, online?: boolean) {
  if (!ts) return 'TIME TO BE ANNOUNCED';
  const d = day(ts);
  const dn = /^8 Jan/.test(d) ? 'DAY 1 · ' : /^9 Jan/.test(d) ? 'DAY 2 · ' : '';
  return (dn + d + ' · ' + time(ts)).toUpperCase() + (online ? ' · ONLINE' : '');
}
/** An event's day and time. The Hackathon is one round, 9 AM to 5 PM on Day 1. */
const eventWhen = (e: Data, at: string | null) =>
  e.id === 'hackathon' ? 'DAY 1 · 8 JAN · 9:00 AM TO 5:00 PM' : whenText(at, (e.rounds as Data[])[0]?.online);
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

/** A round avatar with the person's first letter. */
function Avatar({ name }: { name: string }) {
  return (
    <i className="av" aria-hidden="true">
      {(name || '?').trim().charAt(0).toUpperCase()}
    </i>
  );
}

interface TeamDraft {
  step?: Step;
  picked?: string[];
  ticks?: Record<string, string[]>;
  invite?: string;
  rename?: string;
  utr?: string;
  shopPick?: Record<string, string>;
}

/**
 * The team page, as one guided flow under the step bar 1 PROFILE · 2 TEAM · 3 PASS · 4 PAY · 5 EVENTS.
 * One step shows at a time; going back keeps everything (and a draft is kept in this browser, so a
 * refresh or a closed tab loses nothing). Everything updates by itself: a friend accepting, the
 * payment approved, a check-in, a result.
 */
export function TeamApp() {
  const [view, setView] = useState<View>('loading');
  const [broken, setBroken] = useState('Please try again later.');
  // one workshop per person: member → the workshop pass the captain picked for them
  const [shopPick, setShopPick] = useState<Record<string, string>>({});
  const [signInHref, setSignInHref] = useState('/register');
  const [T, setT] = useState<Data | null>(null);
  const [myEmail, setMyEmail] = useState('');
  const views = useMemo(() => (T ? [T] : null), [T]); // for the popups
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
  const [go, setGo] = useState<{ text: string; ev?: string } | null>(null);
  const [step, setStepState] = useState<Step>('team');
  const [allPasses, setAllPasses] = useState<Data[]>([]);
  const [link, setLink] = useState<{ url: string; qr: string } | null>(null);
  const [linkMsg, setLinkMsg] = useState<Msg>(NO_MSG);
  const [justReg, setJustReg] = useState('');
  const [draftReady, setDraftReady] = useState(false);
  const teamId = useRef('');
  const goRef = useRef({ ev: '', pass: '', done: false });
  const ticketRef = useRef<HTMLDivElement>(null);

  const api = (path: string, opts?: CallOpts) => call('/api/teams/' + encodeURIComponent(teamId.current) + path, opts);

  // A step opens at the top of the page; the address keeps it, so a refresh comes back here.
  const setStep = useCallback((s: Step, scroll = true) => {
    setStepState(s);
    track('register_step_view', { step: s, step_number: STEP_KEYS.indexOf(s) + 2 });
    if (typeof history !== 'undefined' && teamId.current) {
      history.replaceState(null, '', location.pathname + '?team_id=' + encodeURIComponent(teamId.current) + '&step=' + s);
    }
    if (scroll) setTimeout(() => window.scrollTo({ top: 0, behavior: 'smooth' }), 30);
  }, []);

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
      setBroken(r.status === 404 ? 'This team was not found, or you are not in it.' : plain(r.data.error));
      return setView('broken');
    }
    render(r.data);
    setView('team');
    return r.data;
  }, [render]);

  const loadPasses = useCallback(async () => {
    const r = await call('/api/passes', { auth: false });
    if (r.ok && Array.isArray(r.data.passes)) setAllPasses(r.data.passes);
    return (r.ok && r.data.passes) || [];
  }, []);

  // Syntax Speedway: the button to the race shows once the organisers have opened it
  const [raceOpen, setRaceOpen] = useState(false);
  const races = ((T?.events as Data[]) || []).some((e) => e.id === 'syntax-speedway' && e.entries.length > 0);
  useEffect(() => {
    if (!races) return;
    let off = false;
    const look = () => call<Data>('/api/speedway/open', { auth: false }).then((r) => { if (!off && r.ok) setRaceOpen(!!r.data.open); });
    look();
    const id = setInterval(look, 60000);
    return () => { off = true; clearInterval(id); };
  }, [races]);

  // Live: a friend accepts, the payment is approved, a desk checks you in, results are published…
  useLive(null, load, undefined, view === 'team');
  // Live: seats taken by other teams, a pass's sale closing
  useLive(['entries', 'pass_types', 'pass_events', 'events', 'event_rounds'], loadPasses, undefined, view === 'team');

  // The offer price ends (or the time to pay at it runs out) while this page is open: load the prices again.
  useEffect(() => {
    const ms = [T?.offer?.ends_in_ms, ...((T?.payments as Data[]) || []).map((p) => p.hold_in_ms)].filter((x) => x > 0);
    if (!ms.length) return;
    const id = setTimeout(load, Math.min(Math.min(...ms) + 500, 2 ** 31 - 1));
    return () => clearTimeout(id);
  }, [T, load]);

  /* ---------- drafts: kept in this browser while the forms are half-filled ---------- */
  useEffect(() => {
    if (!draftReady || !teamId.current) return;
    const d: TeamDraft = {
      step,
      picked: [...picked],
      ticks,
      invite,
      rename: renameDirty.current ? rename : undefined,
      utr,
      shopPick,
    };
    writeDraft('team:' + teamId.current, d);
  }, [draftReady, step, picked, ticks, invite, rename, utr, shopPick]);
  useEffect(() => {
    if (!draftReady || !teamId.current) return;
    if (shot) writeDraft('teamshot:' + teamId.current, shot); // big: kept apart, so a full storage never loses the rest
    else clearDraft('teamshot:' + teamId.current);
  }, [draftReady, shot]);

  /* ---------- derived ---------- */
  const isCaptain = () => !!T && T.team.my_role === 'captain';
  const canEdit = () => isCaptain() && !T!.team.locked;
  const accepted = (v = T) => ((v?.people as Data[]) || []).filter((x) => x.status === 'accepted');
  const invited = (v = T) => ((v?.people as Data[]) || []).filter((x) => x.status === 'invited');
  // a workshop is per person: only the team's shared passes leave someone unpaid
  const unpaid = (v = T) => ((v?.due_per_person?.count || 0) > 0 ? accepted(v).filter((x) => !x.paid && !x.in_review) : []);
  const awaiting = (v = T) => ((v?.payments as Data[]) || []).find((p) => p.status === 'awaiting');
  const person = (email: string) => (T?.people as Data[]).find((x) => x.email === email);
  const nameOf = (email: string) => person(email)?.name || email;
  const first = (email: string) => firstName(person(email)?.name, email);
  const passTitle = (id: string) =>
    (T?.pass_options as Data[])?.find((p) => p.id === id)?.title ||
    allPasses.find((p) => p.id === id)?.title ||
    (T?.passes as Data[])?.find((p) => p.id === id)?.title ||
    (id === 'workshop' ? 'WORKSHOP PASS' : id);
  const me = () => accepted().find((x) => x.email === myEmail) || null;
  const nextCaptain = () => accepted().find((x) => x.email !== myEmail) || null;
  const pendingNames = (v = T) => invited(v).map((x) => firstName(x.name, x.email));
  const waitLine = (v = T) => {
    const p = pendingNames(v);
    return p.length ? andList(p) + (p.length === 1 ? " hasn't" : " haven't") + ' accepted your invite yet.' : '';
  };

  /** The step that fits the team now (when the address does not name one). */
  function autoStep(v: Data): Step {
    const captain = v.team.my_role === 'captain';
    if (v.team.locked) return 'events';
    if (awaiting(v)) return 'pay';
    if (!v.passes.length) return !v.team.solo && captain && accepted(v).length < 2 ? 'team' : 'pass';
    if ((v.payments as Data[]).some((p) => p.status === 'review') && !v.team.approved) return 'pay';
    if (captain && unpaid(v).length) return 'pay';
    return 'events';
  }

  // Takes the visitor to the right step for the event (or pass) they came for, and says what is missing.
  function applyGo(v: Data, all: Data[]) {
    const { ev: goEvent, pass: goPass } = goRef.current;
    const captain = v.team.my_role === 'captain';
    const allEvents = all.flatMap((p) => p.events || []);
    const info = goEvent ? allEvents.find((x: Data) => x.id === goEvent) : null;
    const title = info?.title || '';
    const evPasses = goEvent
      ? all.filter((p) => p.on_sale !== false && (p.events || []).some((e: Data) => e.id === goEvent))
      : all.filter((p) => p.id === goPass);
    const held = goEvent ? (v.events as Data[]).find((x) => x.id === goEvent) : null;
    const nAcc = accepted(v).length;

    // 1. the team has the event: straight to its card (or to the team step when players are missing)
    if (held && held.status === 'paid') {
      const short = held.min_size - (held.free_members?.length || 0);
      if (short > 0 && !held.entries.length) {
        const wait = waitLine(v);
        setGo({
          ev: goEvent,
          text: `To play ${title} you need ${pl(short, 'more member', 'more members')}.` + (wait ? ' ' + wait : captain ? ' Invite them in step 2.' : ''),
        });
        return setStep(captain && !v.team.solo ? 'team' : 'events', false);
      }
      setGo({ ev: goEvent, text: captain ? `▶ ${title}: pick who plays and press REGISTER.` : `▶ ${title}: your captain registers who plays.` });
      setStep('events', false);
      setTimeout(() => document.querySelector(`.ev[data-ev="${CSS.escape(goEvent)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
      return;
    }
    // 2. bought, payment under review
    if (held) {
      setGo({ ev: goEvent, text: `${title}: your payment for this pass is under review. It opens for registration once the organisers approve it.` });
      return setStep('pay', false);
    }
    // 3. not bought: say what is missing, tick the pass, open the step that comes first
    const opts = (v.pass_options as Data[]).filter((o) => evPasses.some((p) => p.id === o.id));
    const pick = opts.find((o) => !o.held && !o.blocked) || null;
    const minSize = Number(info?.min_size || (pick || opts[0])?.min_team || 1);
    const missing: string[] = [];
    if (pick || opts.length) missing.push('the ' + (pick || opts[0]).title);
    const short = minSize - nAcc;
    if (short > 0) missing.push(pl(short, 'more member', 'more members'));
    const what = title ? `To play ${title} you need ` : 'You need ';
    let text = missing.length ? what + andList(missing) + '.' : '';
    if (!opts.length) text = (title ? title + ': ' : '') + 'this event is not in any pass on sale right now.';
    else if (!captain) text += ` Ask your captain to add the ${(pick || opts[0]).title}.${opts[0].individual ? '' : ' Every member gets the same passes.'}`;
    else if (v.team.locked) text += ' Registration is closed.';
    else if (awaiting(v)) text += ' Finish or cancel the payment that is waiting first.';
    else if (!pick && short > 0 && !opts[0].held)
      text += v.team.solo
        ? ' You are playing alone: choose PLAY WITH A TEAM INSTEAD below.'
        : ` Invite ${short === 1 ? 'a friend' : 'your friends'} first: once they accept, you can choose the ${opts[0].title} and pay.`;
    else if (!pick) text += ` ${opts[0].title}: ${plain(opts[0].blocked || 'it cannot be added')}`;
    else if (short > 0 && v.team.solo) text += ' You are playing alone: choose PLAY WITH A TEAM INSTEAD below.';
    else if (short > 0) text += ` The ${pick.title} is ticked for you. Invite ${short === 1 ? 'a friend' : 'your friends'} first, then pay.`;
    else text += ` The ${pick.title} is ticked for you: check the total and pay.`;
    if (captain && pick && !v.team.locked && !awaiting(v)) setPicked(new Set([pick.id]));
    setGo({ ev: goEvent, text });
    setStep(short > 0 && captain ? 'team' : 'pass', false);
  }

  /* ---------- boot ---------- */
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    teamId.current = q.get('team_id') || '';
    // From an event's REGISTER (?go=<event id>) or a pass card (?pass=<pass id>): that pass is ticked for the captain.
    const goEvent = /^[a-z0-9-]{2,60}$/.test(q.get('go') || '') ? (q.get('go') as string) : '';
    const goPass = /^[a-z0-9-]{2,40}$/.test(q.get('pass') || '') ? (q.get('pass') as string) : '';
    const askedStep = STEP_KEYS.find((s) => s === q.get('step')) || null;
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
        setSignInHref('/register' + (goQuery ? '?' + goQuery : ''));
        return setView('signedOut');
      }
      setMyEmail(String(user.email || '').toLowerCase());
      if (!teamId.current) return location.replace('/register' + (goQuery ? '?' + goQuery : '')); // the guided start
      if (!TEAM_RE.test(teamId.current)) {
        setBroken('This team link is not valid.');
        return setView('broken');
      }
      const [v, all] = await Promise.all([load(), loadPasses()]);
      if (!v) return;
      // the draft typed earlier on this browser comes back first
      const d = readDraft<TeamDraft>('team:' + teamId.current);
      if (d) {
        if (d.picked) setPicked(new Set(d.picked));
        if (d.ticks) {
          const free = new Map((v.events as Data[]).map((e) => [e.id, new Set((e.free_members as string[]) || [])]));
          const keep: Record<string, string[]> = {};
          Object.entries(d.ticks).forEach(([k, xs]) => {
            const ok = (xs || []).filter((x) => free.get(k)?.has(x));
            if (ok.length) keep[k] = ok;
          });
          setTicks(keep);
        }
        if (d.invite) setInvite(d.invite);
        if (d.rename) {
          renameDirty.current = true;
          setRename(d.rename);
        }
        if (d.utr) setUtr(d.utr);
        if (d.shopPick) setShopPick(d.shopPick);
      }
      const s = readDraft<string>('teamshot:' + teamId.current);
      if (typeof s === 'string' && s.startsWith('data:image/')) setShot(s);
      setDraftReady(true);
      if (goEvent || goPass) applyGo(v, all);
      else setStep(askedStep || (d?.step && STEP_KEYS.includes(d.step) ? d.step : autoStep(v)), false);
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
      setPeopleMsg({ text: plain(r.data.error), kind: 'err' });
      return false;
    }
    await load();
    setPeopleMsg({ text: okText, kind: 'ok' });
    return true;
  }

  async function sendInvite(e: FormEvent) {
    e.preventDefault();
    const email = invite.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setPeopleMsg({ text: 'Please type your friend’s Google email (like name@gmail.com).', kind: 'err' });
    setBusy('invite');
    const ok = await teamAction('/invite', { email }, '✓ Invite sent. Your friend accepts it in their inbox on the passes page (or send them the WhatsApp link below).');
    setBusy('');
    if (ok) setInvite('');
  }

  async function getLink(reset = false) {
    setBusy('link');
    setLinkMsg(NO_MSG);
    const r = await api('/invite-link', reset ? { method: 'POST', body: { reset: true } } : undefined);
    setBusy('');
    if (!r.ok) return setLinkMsg({ text: plain(r.data.error), kind: 'err' });
    setLink({ url: r.data.url, qr: r.data.qr });
    if (reset) setLinkMsg({ text: '✓ New link made. The old link no longer works.', kind: 'ok' });
  }
  async function copyLink() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setLinkMsg({ text: '✓ Link copied.', kind: 'ok' });
    } catch {
      setLinkMsg({ text: 'Copy did not work here: press and hold the link to copy it.', kind: 'err' });
    }
  }
  const waText = () =>
    'Join my team ' + (T?.team.name ? '"' + T.team.name + '" ' : '') + 'for ASTRANOVA 2K27! Tap the link, sign in with Google and you are in: ' + (link?.url || '');

  async function removePerson(email: string) {
    if (!confirm('Remove ' + nameOf(email) + ' from the team? They will be taken out of every event.')) return;
    setBusy('rm' + email);
    await teamAction('/remove', { email }, '✓ ' + first(email) + ' was removed.');
    setBusy('');
  }
  async function cancelInvite(email: string) {
    setBusy('rm' + email);
    await teamAction('/cancel-invite', { email }, '✓ Invite to ' + first(email) + ' cancelled.');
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
      return setPeopleMsg({ text: plain(r.data.error), kind: 'err' });
    }
    clearDraft('team:' + teamId.current);
    location.replace('/register');
  }

  async function switchMode() {
    const solo = !T!.team.solo;
    if (!solo && !confirm('Play with a team? You can then invite friends (3 or 4 people open every pass).')) return;
    setBusy('mode');
    const r = await api('/mode', { method: 'POST', body: { solo } });
    setBusy('');
    if (!r.ok) return setPeopleMsg({ text: plain(r.data.error), kind: 'err' });
    render(r.data);
    setPeopleMsg({ text: solo ? '✓ You are playing alone now.' : '✓ You can now invite friends by email or with a WhatsApp link.', kind: 'ok' });
  }

  async function saveName(e: FormEvent) {
    e.preventDefault();
    const r = await api('', { method: 'PATCH', body: { name: rename } });
    if (!r.ok) return setTopMsg({ text: plain(r.data.error), kind: 'err' });
    renameDirty.current = false;
    await load();
    setTopMsg({ text: '✓ Team name saved.', kind: 'ok' });
  }

  async function startPayment(body: Data, key: string) {
    setBusy(key);
    setPayMsg({ text: 'Preparing your payment…' });
    const r = await api('/payments', { method: 'POST', body });
    setBusy('');
    if (!r.ok) return setPayMsg({ text: plain(r.data.error), kind: 'err' });
    setPicked(new Set());
    setGo(null);
    render(r.data);
    setPayMsg(NO_MSG);
    const aw = awaiting(r.data);
    track('begin_checkout', { currency: 'INR', value: Number(aw?.amount) || undefined, pay_for: key });
    setStep('pay');
  }

  async function cancelPayment() {
    const p = awaiting();
    if (!p) return;
    setBusy('cancelPay');
    const r = await api('/payments/' + encodeURIComponent(p.id), { method: 'DELETE' });
    setBusy('');
    if (!r.ok) return setPayMsg({ text: plain(r.data.error), kind: 'err' });
    render(r.data);
    setPayMsg({
      text: 'Payment cancelled. If you already paid this amount, make a new payment and send that UTR with it: the organisers will match it.',
      kind: 'ok',
    });
  }

  async function onShot(f: File | undefined) {
    setShot(null);
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return setPayMsg({ text: 'The screenshot must be a JPG, PNG or WEBP picture.', kind: 'err' });
    try {
      setShot(await shrink(f));
      setPayMsg(NO_MSG);
    } catch {
      setPayMsg({ text: 'This picture could not be read. Try another screenshot.', kind: 'err' });
    }
  }

  async function sendPayment(e: FormEvent) {
    e.preventDefault();
    const p = awaiting();
    if (!p) return;
    const u = utr.replace(/\s/g, '');
    if (!/^\d{12}$/.test(u)) return setPayMsg({ text: 'The UTR is the 12-digit UPI reference number on your payment screen.', kind: 'err' });
    if (!shot) return setPayMsg({ text: 'Please add the payment screenshot.', kind: 'err' });
    setBusy('sendPay');
    const r = await api('/payments/' + encodeURIComponent(p.id) + '/submit', { method: 'POST', body: { utr: u, screenshot: shot } });
    setBusy('');
    if (!r.ok) return setPayMsg({ text: plain(r.data.error), kind: 'err' });
    setShot(null);
    setUtr('');
    render(r.data);
    track('payment_submitted', { currency: 'INR', value: Number(p.amount) || undefined });
    setPayMsg({ text: '✓ Payment sent. It is under review: once the organisers approve it, your events open and your QR appears.', kind: 'ok' });
  }

  function tick(ev: Data, email: string, on: boolean) {
    let order = (ticks[ev.id] || []).slice();
    if (on) order.push(email);
    else order = order.filter((x) => x !== email);
    let dropped = '';
    while (order.length > ev.max_size) {
      const f = order.shift()!;
      dropped = dropped ? dropped + ', ' + first(f) : first(f);
    }
    setTicks((t) => ({ ...t, [ev.id]: order }));
    setPickNote((p) => ({ ...p, [ev.id]: { n: order.length, dropped } }));
  }

  async function register(ev: Data) {
    const members = ticks[ev.id] || [];
    if (members.length < ev.min_size || members.length > ev.max_size) return;
    setBusy('reg' + ev.id);
    setPlanMsg({ text: 'Registering…' });
    const r = await api('/entries', { method: 'POST', body: { event_id: ev.id, members } });
    setBusy('');
    if (!r.ok) return setPlanMsg({ text: plain(r.data.error), kind: 'err' });
    setTicks((x) => omit(x, ev.id));
    setPickNote((x) => omit(x, ev.id));
    render(r.data);
    setGo(null);
    setJustReg(ev.id);
    track('event_registered', { event_title: String(ev.title), players: members.length });
    setPlanMsg({ text: '✓ Registered for ' + ev.title + '. It is on your schedule below your QR.', kind: 'ok' });
    // straight to the QR ticket and "My schedule"
    setTimeout(() => ticketRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
  }

  async function unregister(entryId: string) {
    if (!confirm('Remove this entry from the event?')) return;
    setBusy('un' + entryId);
    const r = await api('/entries/' + encodeURIComponent(entryId), { method: 'DELETE' });
    setBusy('');
    if (!r.ok) return setPlanMsg({ text: plain(r.data.error), kind: 'err' });
    render(r.data);
    setPlanMsg({ text: '✓ Entry removed.', kind: 'ok' });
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

  if (view === 'loading')
    return (
      <>
        {header}
        <main className="wide-main reg">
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
        <main className="wide-main reg">
          <div className="box">
            <p className="kicker">{'// PLAYER LOGIN'}</p>
            <h1>Sign in to see your team</h1>
            <div className="cta-bar">
              <a className="pbtn mint wide big" href={signInHref}>
                ▶ SIGN IN
              </a>
            </div>
          </div>
        </main>
      </>
    );
  if (view === 'broken' || !T)
    return (
      <>
        {header}
        <main className="wide-main reg">
          <div className="box">
            <p className="kicker">{'// ERROR'}</p>
            <h1>Team unavailable</h1>
            <p className="lead">{broken}</p>
            <a className="pbtn" href="/register">
              ◀ START REGISTRATION
            </a>
          </div>
        </main>
      </>
    );

  const v = T;
  const t = v.team;
  const hasPasses = v.passes.length > 0;
  const aw = awaiting();
  const review = (v.payments as Data[]).filter((p) => p.status === 'review').length;
  const u = unpaid();
  const shared = (v.passes as Data[]).filter((p) => !p.individual); // every member holds these
  const hasShared = shared.length > 0;
  const offer = (v.offer as OfferInfo | null) || null;
  // the original price of an option that costs less now, else ''
  const wasOf = (o?: Data) => (o && o.list_price > o.price ? rupees(o.list_price) : '');
  // passes nobody can buy alone (Hackathon, Flagship): new members join first, then the captain pays for them
  const payAfter = ((v.due_per_person?.team_only as Data[] | undefined) || []).filter((p) => p.on_sale);
  // the next payment for members who have not paid: those who miss the same passes go together (as on the server)
  const missesOf = (x: Data) => ((x.passes_due?.titles as string[] | undefined) || shared.map((p) => p.title as string)).join(' + ');
  const uNow = u.filter((x) => missesOf(x) === missesOf(u[0]));
  const uEach = Number(uNow[0]?.passes_due?.amount) || 0;
  const indiv = (v.passes as Data[]).filter((p) => p.individual && p.status === 'paid');
  // the workshops, and the members who have none yet (at most one per person)
  const shops = ((v.pass_options as Data[]) || []).filter((o) => o.individual);
  const shopFor = (shops[0]?.can_buy_for as string[] | undefined) || [];
  const qrPasses = (v.passes as Data[])
    .filter((p) => p.status === 'paid' && (!p.individual || p.holders?.length))
    .map((p) => ({ title: p.title as string, who: p.individual && !t.solo ? (p.holders as string[]).map(nameOf).join(', ') : '' }));
  const invitedN = invited().length;
  const toTeam = !!t.solo;
  // also after paying: someone who chose PLAY WITH A TEAM by mistake can then accept another team's request (their passes move with them)
  const toSolo = !t.solo && accepted().length === 1 && !invitedN;
  const mine = me();
  const canLeave = !!mine && !t.locked && !mine.paid && !mine.in_review;
  const nc = nextCaptain();
  const anyEntries = (v.events as Data[]).some((e) => e.entries.length);

  /* the step bar */
  const stepState: Partial<Record<StepKey, StepState>> = {
    profile: 'done',
    team: t.solo ? 'skip' : accepted().length >= 2 || hasPasses ? 'done' : 'todo',
    pass: hasPasses ? 'done' : 'todo',
    pay: t.approved && !aw && !review ? 'done' : 'todo',
    events: anyEntries ? 'done' : 'todo',
  };
  const goStep = (k: StepKey) => {
    if (k === 'profile') return window.location.assign('/profile?next=' + encodeURIComponent('team.html?team_id=' + t.id));
    setStep(k as Step);
  };

  /* the one-line status under the step bar */
  let sb: [string, string];
  if (t.locked) sb = ['okbar', 'Registration is closed. This is your final team and line-up.'];
  else if (aw?.too_small && isCaptain()) sb = ['warnbar', 'The payment you opened is for a team that is too small now: see step 4.'];
  else if (aw?.replaced && isCaptain()) sb = ['warnbar', 'The payment you opened is for the old Workshop Pass: see step 4.'];
  else if (aw && isCaptain()) sb = ['warnbar', 'Next: pay ' + rupees(aw.amount) + ' by UPI, then send the UTR and the screenshot (step 4).'];
  else if (!hasPasses)
    sb = [
      'warnbar',
      'Next: ' + (accepted().length < 2 && isCaptain() && !t.solo ? 'invite your team (step 2), then ' : '') + 'choose your pass' + (t.solo ? '' : 'es') + ' and pay.',
    ];
  else if (review && !t.approved) sb = ['warnbar', '⏳ Payment under review. Once the organisers approve it, your events open and your QR appears.'];
  else if (review) sb = ['warnbar', '⏳ A newer payment is under review. You can already register for your approved events.'];
  else if (!t.name && isCaptain() && !t.solo) sb = ['warnbar', '✓ Payment approved. Next: give your team a name (step 2), then register for your events.'];
  else sb = ['okbar', '✓ Payment approved. Register for your events until ' + (t.lock_at ? dateTime(t.lock_at) : 'the lock') + '.'];

  /* events: the team's (from its passes) and every other event (from the passes on sale) */
  const allEvents: Data[] = [];
  const seen = new Set<string>();
  (v.events as Data[]).forEach((e) => {
    seen.add(e.id);
    allEvents.push({ ...e, held: true });
  });
  allPasses
    .filter((p) => p.on_sale !== false)
    .flatMap((p) => p.events || [])
    .forEach((e: Data) => {
      if (seen.has(e.id)) return;
      seen.add(e.id);
      allEvents.push({ ...e, held: false, entries: [], rounds: [] });
    });
  // the pass an event needs: for the team's own events the pass it holds, else every pass on sale that has it
  const passesFor = (e: Data): string[] => {
    const mineHeld = ((e.pass_ids as string[] | undefined) || []).filter((id) => (v.passes as Data[]).some((p) => p.id === id));
    if (e.held && mineHeld.length) return mineHeld.slice(0, 1);
    return allPasses.filter((p) => p.on_sale !== false && (p.events || []).some((x: Data) => x.id === e.id)).map((p) => p.id);
  };
  const evStart = (e: Data): string | null => (e.rounds as Data[] | undefined)?.find((r) => r.round_no === 1)?.starts_at || e.starts_at || null;
  return (
    <>
      {header}
      <PassPrompts views={views} />
      <main className={'wide-main reg step-' + step}>
        <StepBar current={step} state={stepState} onGo={goStep} />
        <p className={sb[0] + ' no-print'}>{sb[1]}</p>
        {go && <p className="needbar no-print">{go.text}</p>}
        <Line m={topMsg} />
        {step === 'team' && teamStep()}
        {step === 'pass' && passStep()}
        {step === 'pay' && payStep()}
        {step === 'events' && eventsStep()}
      </main>
    </>
  );

  /* ================= STEP 2 · TEAM ================= */
  function teamStep() {
    const room = v.people.length < v.max_people;
    return (
      <>
        <div className="box">
          <p className="kicker">
            {'// STEP 2 · TEAM '}
            <span>{t.solo ? '· PLAYING ALONE' : '· ' + v.people.length + ' / ' + v.max_people}</span>
          </p>
          <h1>{t.solo ? 'Playing alone' : t.name || 'Your team'}</h1>
          {canEdit() && !t.solo && (
            <form className="inline-form no-print" style={{ margin: '0 0 16px' }} onSubmit={saveName}>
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
          )}
          <ul className="members">
            {(v.people as Data[]).map((pp) => (
              <li key={pp.email}>
                <Avatar name={pp.name || pp.email} />
                <div className="who2">
                  <b>
                    {pp.name || pp.email}
                    {pp.role === 'captain' ? ' ★' : ''}
                  </b>
                  <small>
                    {pp.email}
                    {pp.college ? ' · ' + pp.college : ''}
                  </small>
                  {memberNote(pp)}
                </div>
                <span className="mstate">{memberState(pp)}</span>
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
            ))}
          </ul>
          <Line m={peopleMsg} />

          {canEdit() && !t.solo && room && (
            <>
              <p className="section-title">{'// INVITE BY EMAIL'}</p>
              <form className="inline-form no-print" noValidate onSubmit={sendInvite}>
                <input
                  type="email"
                  inputMode="email"
                  maxLength={120}
                  value={invite}
                  onChange={(e) => setInvite(e.target.value)}
                  placeholder="friend's Google email"
                  autoComplete="off"
                  aria-label="Friend's Google email"
                />
                <button className="pbtn mint" type="submit" disabled={busy === 'invite'}>
                  {busy === 'invite' ? 'SENDING…' : 'SEND INVITE'}
                </button>
              </form>
              <p className="section-title" style={{ marginTop: 22 }}>
                {'// OR SHARE AN INVITE LINK'}
              </p>
              {!link ? (
                <button className="pbtn wide" type="button" disabled={busy === 'link'} onClick={() => getLink()}>
                  {busy === 'link' ? 'MAKING YOUR LINK…' : '▶ GET INVITE LINK + QR'}
                </button>
              ) : (
                <div className="linkbox">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={link.qr} alt="QR code of your team's invite link" />
                  <div>
                    <input readOnly value={link.url} aria-label="Invite link" onFocus={(e) => e.currentTarget.select()} />
                    <div className="row">
                      <a className="pbtn mint wa" href={'https://wa.me/?text=' + encodeURIComponent(waText())} target="_blank" rel="noopener noreferrer">
                        SHARE ON WHATSAPP
                      </a>
                      <button className="pbtn" type="button" onClick={copyLink}>
                        COPY LINK
                      </button>
                    </div>
                    <p className="hint">
                      Friends tap the link (or scan the QR), sign in with Google and join straight away.{' '}
                      <button className="linkish" type="button" disabled={busy === 'link'} onClick={() => getLink(true)}>
                        Make a new link
                      </button>{' '}
                      if the old one went to the wrong people.
                    </p>
                  </div>
                </div>
              )}
              <Line m={linkMsg} />
            </>
          )}
          <p className="hint no-print">
            {t.solo
              ? 'You are playing alone: only passes with an event one person can play. Hackathon and Flagship need a team of 3 or 4.'
              : !isCaptain()
                ? 'Only the captain can invite or remove people.'
                : t.locked
                  ? 'The team is locked.'
                  : !room
                    ? 'Your team is full.'
                    : hasShared && payAfter.length
                      ? 'You can still add members: they join first, then you pay for their ' + v.due_per_person.titles.join(' + ') + ' in step 4.'
                      : hasShared
                      ? 'Your team has bought ' + v.due_per_person.titles.join(' + ') + ': only someone who already holds the same pass' + (v.due_per_person.count === 1 ? '' : 'es') + ' can join now.'
                      : 'Invite everyone before you pay. Hackathon and Flagship need 3 or 4 people. Once your team has bought other passes, only someone who already holds the same passes can join. Friends must sign in on this website once before an email invite reaches them.'}
          </p>

          {canEdit() && (toTeam || toSolo) && (
            <div className="leaverow no-print">
              <button className="pbtn" type="button" disabled={busy === 'mode'} onClick={switchMode}>
                {toTeam ? 'PLAY WITH A TEAM INSTEAD' : 'PLAY ALONE INSTEAD'}
              </button>
              <span className="hint">
                {toTeam
                  ? hasPasses
                    ? 'You can switch, but your passes are already bought: only someone who holds the same passes could join.'
                    : 'Invite friends to open every pass (3 or 4 people).'
                  : hasPasses
                    ? 'Press this if you want to join another team: its captain can then invite you, and your passes stay with you.'
                    : 'No team step; only passes with an event one person can play.'}
              </span>
            </div>
          )}
          {mine && !t.locked && !(toSolo && mine.paid) && (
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
        <div className="cta-bar">
          <button className="pbtn mint wide big" type="button" onClick={() => setStep(hasPasses && t.approved ? 'events' : hasPasses ? 'pay' : 'pass')}>
            {hasPasses && t.approved ? 'NEXT: EVENTS ▶' : hasPasses ? 'NEXT: PAY ▶' : invitedN && isCaptain() ? 'NEXT: PASS (INVITES CAN STILL ACCEPT) ▶' : 'NEXT: PASS ▶'}
          </button>
        </div>
      </>
    );
  }

  /** One state per member: PENDING · JOINED · HAS THE PASS · PAID (and the in-between ones). */
  function memberState(pp: Data): ReactNode {
    if (pp.status === 'invited') {
      if (pp.holds_passes) return <span className="tag ok">HAS THE PASS · PENDING</span>;
      return <span className="tag wait">PENDING</span>;
    }
    if (!hasShared) {
      return (pp.individual_passes as string[] | undefined)?.length ? (
        <span className="tag ok">JOINED · HAS {(pp.individual_passes as string[]).join(' + ')}</span>
      ) : (
        <span className="tag ok">{pp.role === 'captain' ? 'CAPTAIN' : 'JOINED'}</span>
      );
    }
    if (pp.paid) return <span className="tag ok">✓ PAID</span>;
    if (pp.in_review) return <span className="tag wait">PAID · UNDER REVIEW</span>;
    return <span className="tag bad">JOINED · NOT PAID</span>;
  }
  function memberNote(pp: Data): ReactNode {
    const d = pp.passes_due;
    const n = firstName(pp.name, pp.email);
    if (pp.status === 'invited') {
      if (pp.holds_passes) return <span className="due">{n} already holds your passes and can join as soon as they accept.</span>;
      if (d && d.count && d.in_review) return <span className="due">{n} has bought {d.titles.join(' + ')}: payment under review, can join once approved.</span>;
      if (d && d.count && d.pay_after)
        return (
          <span className="due">
            {n} hasn&apos;t accepted yet. After they join, you pay for their {d.titles.join(' + ')} ({rupees(d.amount)}).
          </span>
        );
      if (d && d.count) return <span className="due">{n} cannot join yet: they do not have the {d.titles.join(' + ')}.</span>;
      return <span className="due">{n} hasn&apos;t accepted your invite yet.</span>;
    }
    if (d && d.count && pp.status === 'accepted')
      return (
        <span className="due">
          {d.count === 1 ? '1 pass' : d.count + ' passes'} left to pay ({rupees(d.amount)}): {n} cannot play or enter until paid.
        </span>
      );
    return null;
  }

  /* ================= STEP 3 · PASS ================= */
  function passStep() {
    const n = accepted().length;
    const opts = ((v.pass_options as Data[]) || []).filter((o) => !o.held);
    const pickedNow = [...picked].filter((id) => opts.some((o) => o.id === id));
    const per = pickedNow.reduce((s, id) => s + opts.find((o) => o.id === id)!.price, 0);
    const blockedNow = (id: string) => {
      const o = opts.find((x) => x.id === id)!;
      if (o.blocked) return plain(o.blocked);
      const other = pickedNow.filter((x) => x !== id);
      if ((id === 'tech' && other.includes('non-tech')) || (id === 'non-tech' && other.includes('tech')))
        return 'Tech and Non-Tech cannot be combined: choose the Tech + Non-Tech Pass.';
      if (id === 'tech-non-tech' && (other.includes('tech') || other.includes('non-tech'))) return 'It already covers Tech and Non-Tech.';
      if ((id === 'tech' || id === 'non-tech') && other.includes('tech-non-tech')) return 'Already in the Tech + Non-Tech Pass.';
      if (o.individual && other.some((x) => opts.find((y) => y.id === x)?.individual))
        return 'Both workshops run at the same time: one per person.' + (n > 1 ? ' For different members, use WORKSHOP PER MEMBER below.' : '');
      return '';
    };
    const evsOf = (id: string) => (allPasses.find((p) => p.id === id)?.events || []).map((e: Data) => e.title);
    let body: ReactNode;
    if (!isCaptain()) body = <p className="hint">Your captain chooses the passes and pays for the whole team.</p>;
    else if (t.locked) body = <p className="hint">Registration is closed.</p>;
    else if (aw) body = <p className="hint">A payment is waiting in step 4. Finish it (or cancel it) before you choose more passes.</p>;
    else if (hasPasses && u.length) body = <p className="hint">Pay for the members who have not paid (step 4) before adding more passes.</p>;
    else if (!v.upi.id) body = <p className="warnbar">Payments open soon. Come back in a little while.</p>;
    else
      body = (
        <>
          <p className="hint">
            {hasPasses ? 'Add more passes:' : 'Tick one or more passes.'}{' '}
            {t.solo ? 'You pay for yourself.' : 'Everyone in the team gets the same passes: price × ' + pl(n, 'member', 'members') + '.'}
            {n > 1 && shops.length > 0 ? ' Workshops can also be picked per member, below.' : ''}
            {n < 2 ? ' Alone, only passes with an event one person can play are open.' : ''}
          </p>
          {offer && <OfferLine offer={offer} />}
          <div className="passpick big">
            {opts.map((o) => {
              const on = picked.has(o.id);
              const why = on ? '' : blockedNow(o.id);
              const evs = evsOf(o.id);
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
                  <b className="pp">
                    <Was price={wasOf(o)} />
                    {rupees(o.price)} / person
                  </b>
                  {evs.length > 0 && (
                    <small>
                      {evs.slice(0, 6).join(' · ') + (evs.length > 6 ? ' · +' + (evs.length - 6) + ' more' : '')}
                    </small>
                  )}
                  {why && <small className="x">{why}</small>}
                </label>
              );
            })}
          </div>
          {!t.solo && n > 1 && shopPicker()}
        </>
      );
    const canNext = isCaptain() && pickedNow.length > 0;
    return (
      <>
        {!t.locked && <PayOnce slim solo={!!t.solo} />}
        <div className="box">
          <p className="kicker">{'// STEP 3 · PASS'}</p>
          <h1>Choose your pass{t.solo ? '' : 'es'}</h1>
          {hasPasses && (
            <div className="chips" style={{ marginBottom: 14 }}>
              {(v.passes as Data[]).map((x) => (
                <span className="chip" key={x.id}>
                  {x.title} · {x.status === 'paid' ? '✓ PAID' : '⏳ UNDER REVIEW'}
                </span>
              ))}
            </div>
          )}
          {(v.passes as Data[]).some((x) => x.id === 'hackathon') && (
            <p className="no-print">
              <a className="pbtn mint" href={HACKATHON_URL}>
                ▶ HACKATHON · SUBMIT
              </a>
            </p>
          )}
          {body}
        </div>
        <div className="cta-bar">
          {canNext ? (
            <button className="pbtn mint wide big" type="button" onClick={() => setStep('pay')}>
              NEXT: CHECK &amp; PAY {rupees(per * (t.solo ? 1 : n))} ▶
            </button>
          ) : (
            <button
              className="pbtn wide big"
              type="button"
              disabled={!hasPasses && isCaptain()}
              onClick={() => setStep(hasPasses ? (t.approved ? 'events' : 'pay') : 'team')}
            >
              {hasPasses ? (t.approved ? 'NEXT: EVENTS ▶' : 'NEXT: PAY ▶') : isCaptain() ? 'TICK A PASS ABOVE' : '◀ BACK TO TEAM'}
            </button>
          )}
        </div>
      </>
    );
  }

  /** A team: the captain picks a workshop for each member (or none). One payment per workshop. */
  function shopPicker(): ReactNode {
    if (!shops.length || !shopFor.length) return null;
    const pick = (email: string, id: string) =>
      setShopPick((s) => {
        const nx = { ...s };
        if (nx[email] === id) delete nx[email];
        else nx[email] = id;
        return nx;
      });
    return (
      <div className="shoppick">
        <p className="section-title">{'// WORKSHOP PER MEMBER'}</p>
        <p className="hint">
          Different members can take different workshops. Tap who joins which one: both run at the same time, so it is one per
          person. Each workshop is its own payment.
        </p>
        {shops.map((o) => {
          const who = shopFor.filter((e) => shopPick[e] === o.id);
          const closed = o.sale_until && new Date(o.sale_until).getTime() <= Date.now();
          if (closed) return null;
          return (
            <div className="shop" key={o.id}>
              <p>
                <b>{o.title}</b>
                <span className="pp">
                  <Was price={wasOf(o)} />
                  {rupees(o.price)} / person
                </span>
              </p>
              <div className="avs pickrow">
                {shopFor.map((e) => (
                  <button
                    type="button"
                    className={'avchip' + (shopPick[e] === o.id ? ' on' : '')}
                    aria-pressed={shopPick[e] === o.id}
                    key={e}
                    onClick={() => pick(e, o.id)}
                  >
                    <Avatar name={nameOf(e)} />
                    {first(e)}
                  </button>
                ))}
              </div>
              <button
                className="pbtn mint wide"
                type="button"
                disabled={!who.length || busy === 'payInd'}
                onClick={() => startPayment({ individual: o.id, emails: who }, 'payInd')}
                data-track="pay_click"
                data-track-label="PAY FOR WORKSHOP"
              >
                {who.length ? 'PAY ' + rupees(o.price * who.length) + ' FOR ' + pl(who.length, 'MEMBER', 'MEMBERS') : 'TAP WHO JOINS'}
              </button>
            </div>
          );
        })}
        <Line m={payMsg} />
      </div>
    );
  }

  /* ================= STEP 4 · PAY ================= */
  function payStep() {
    const n = accepted().length;
    const opts = ((v.pass_options as Data[]) || []).filter((o) => !o.held);
    const pickedNow = isCaptain() && !aw && !t.locked && !(hasPasses && u.length) ? [...picked].filter((id) => opts.some((o) => o.id === id)) : [];
    const per = pickedNow.reduce((s, id) => s + opts.find((o) => o.id === id)!.price, 0);
    const evTitles = [...new Set(pickedNow.flatMap((id) => (allPasses.find((p) => p.id === id)?.events || []).map((e: Data) => e.title as string)))];
    const hist = (v.payments as Data[]).filter((p) => p.status !== 'awaiting');
    const wait = waitLine();
    const showMembers = canEdit() && hasPasses && u.length > 0 && !aw;
    let cta: ReactNode = null;

    let main: ReactNode;
    if (aw && isCaptain()) {
      main = payBox(aw);
      cta = (
        <button className="pbtn mint wide big" type="submit" form="payform" disabled={busy === 'sendPay'} data-track="payment_send_click" data-track-label="SEND UTR AND SCREENSHOT">
          {busy === 'sendPay' ? 'SENDING…' : '▶ SEND UTR AND SCREENSHOT'}
        </button>
      );
    } else if (aw) main = <p className="hint">Your captain has started a payment of {rupees(aw.amount)}.</p>;
    else if (pickedNow.length && v.upi.id) {
      const total = per * n;
      main = (
        <div className="summary">
          <p className="section-title">{'// ONE LAST CHECK'}</p>
          <dl>
            <dt>PASSES</dt>
            <dd>
              {pickedNow.map((id) => {
                const o = opts.find((x) => x.id === id)!;
                return (
                  <span key={id} className="sline">
                    {o.title}{' '}
                    <em>
                      <Was price={wasOf(o)} />
                      {rupees(o.price)} / person
                    </em>
                  </span>
                );
              })}
            </dd>
            <dt>{t.solo ? 'PLAYER' : 'MEMBERS · ' + n}</dt>
            <dd>
              <span className="avs">
                {accepted().map((x) => (
                  <span className="avchip on" key={x.email}>
                    <Avatar name={x.name || x.email} />
                    {firstName(x.name, x.email)}
                  </span>
                ))}
              </span>
              {wait && (
                <span className="due">
                  {wait} {pendingNames().length === 1 ? 'They are' : 'They are all'} not in this payment, and once you pay {pickedNow.some((id) => (opts.find((o) => o.id === id)?.min_team || 1) > 1) ? 'if they join later you pay for them then' : 'they can join only by buying the same passes'}. Wait for them, or pay without them.
                </span>
              )}
            </dd>
            {evTitles.length > 0 && (
              <>
                <dt>EVENTS YOU GET</dt>
                <dd className="evlist">{evTitles.join(' · ')}</dd>
              </>
            )}
            <dt>TOTAL{offer && pickedNow.some((id) => wasOf(opts.find((x) => x.id === id))) ? ' · ' + offer.label : ''}</dt>
            <dd className="tot">
              {rupees(per)} × {n} = <b>{rupees(total)}</b>
            </dd>
          </dl>
          <p className="fakewarn" style={{ margin: '0 0 6px' }}>
            <b>⚠ WARNING</b>Pay the real amount and send the real screenshot. Fake, edited or reused payment screenshots get the whole team
            DISQUALIFIED.
          </p>
          <p className="hint">
            <button className="linkish" type="button" onClick={() => setStep('pass')}>
              ◀ Change passes
            </button>
            {!t.solo && (
              <>
                {' · '}
                <button className="linkish" type="button" onClick={() => setStep('team')}>
                  Change members
                </button>
              </>
            )}
          </p>
        </div>
      );
      cta = (
        <button className="pbtn mint wide big" type="button" disabled={busy === 'pay'} onClick={() => startPayment({ passes: pickedNow }, 'pay')} data-track="pay_click" data-track-label="PAY FOR PASSES">
          {busy === 'pay' ? 'PREPARING…' : '▶ PAY ' + rupees(total)}
        </button>
      );
    } else if (!showMembers) {
      main = (
        <p className="hint">
          {review
            ? 'Your payment is under review. You get a live update here as soon as the organisers approve it.'
            : hasPasses
              ? 'Nothing to pay right now.'
              : isCaptain()
                ? 'Choose a pass first (step 3).'
                : 'Your captain chooses the passes and pays for the whole team.'}
        </p>
      );
      if (!hasPasses && isCaptain())
        cta = (
          <button className="pbtn wide big" type="button" onClick={() => setStep('pass')}>
            ◀ CHOOSE A PASS
          </button>
        );
      else if (t.approved)
        cta = (
          <button className="pbtn mint wide big" type="button" onClick={() => setStep('events')}>
            NEXT: EVENTS ▶
          </button>
        );
    }

    return (
      <>
        <div className="box">
          <p className="kicker">{'// STEP 4 · PAY'}</p>
          <h1>{aw ? 'Pay by UPI' : 'Check and pay'}</h1>
          {(aw ? !aw.replaced && !aw.too_small && !aw.expired : pickedNow.length > 0) && <PayOnceNote solo={!!t.solo} />}
          {main}
          {showMembers && (
            <div className="no-print">
              <p className="warnbar" style={{ margin: '14px 0 10px' }}>
                {andList(uNow.map((x) => firstName(x.name, x.email)))} {uNow.length === 1 ? 'has' : 'have'} not paid yet. Every member holds the same
                passes: {rupees(uEach)} each for {missesOf(uNow[0])}.
              </p>
              <button className="pbtn mint" type="button" disabled={busy === 'payMembers'} onClick={() => startPayment({ members: true }, 'payMembers')} data-track="pay_click" data-track-label="PAY FOR MEMBERS">
                PAY FOR {uNow.length === 1 ? first(uNow[0].email).toUpperCase() : 'THESE MEMBERS'} · {rupees(uEach * uNow.length)}
              </button>
            </div>
          )}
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
                      ? 'Passes for ' + andList((p.emails as string[]).map(first))
                      : p.kind === 'individual'
                        ? (p.pass_ids as string[]).map(passTitle).join(' + ') + ' for ' + andList((p.emails as string[]).map(first))
                        : (p.pass_ids as string[]).map(passTitle).join(' + ') + ' · ' + pl(p.emails.length, 'member', 'members')}{' '}
                    · UTR {p.utr || ''} · sent {dateTime(p.submitted_at)}
                    {p.status === 'rejected' && p.reason && (
                      <>
                        <br />
                        <span className="x">Reason: {plain(p.reason)} Make a new payment to keep these passes.</span>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        {cta && <div className="cta-bar">{cta}</div>}
      </>
    );
  }

  function payBox(p: Data) {
    const what =
      p.kind === 'members'
        ? 'Passes for ' + andList((p.emails as string[]).map(first))
        : p.kind === 'individual'
          ? (p.pass_ids as string[]).map(passTitle).join(' + ') + ' for ' + andList((p.emails as string[]).map(first))
          : (p.pass_ids as string[]).map(passTitle).join(' + ') + ' for ' + pl(p.emails.length, 'member', 'members');
    // the price changed after this payment was opened: the same payment again, at today's price
    const lower = p.price_now > 0 && p.price_now < Number(p.per_person);
    const again: Data =
      p.kind === 'members'
        ? { members: true }
        : p.kind === 'individual'
          ? { individual: p.pass_ids[0], emails: p.emails }
          : { passes: p.pass_ids };
    return (
      <div className="paybox">
        <p className="kicker" style={{ margin: 0 }}>
          {'// PAY BY UPI · ' + p.id}
        </p>
        <div className="amt">{rupees(p.amount)}</div>
        {p.replaced ? (
          <p className="warnbar" style={{ margin: 0 }}>
            {what}. This pass is now two separate workshops, so this payment is closed. Not paid yet? Do not pay this:
            cancel it below and choose your workshop. Already paid it? Send the UTR and the screenshot below: once it is
            approved, you register for either workshop at no extra cost.
          </p>
        ) : p.too_small ? (
          <p className="warnbar" style={{ margin: 0 }}>
            {what}. {plain(p.too_small)} Not paid yet? Do not pay this: cancel it below, add your members, then pay for
            everyone. Already paid it? Send the UTR and the screenshot below, then add your members.
          </p>
        ) : p.expired ? (
          <p className="warnbar" style={{ margin: 0 }}>
            {what}. The offer has ended, so this amount can no longer be paid. Already paid it? Send the UTR
            and the screenshot below. Not paid yet? Make a new payment at today’s price.
          </p>
        ) : (
          <p className="hint" style={{ margin: 0, textAlign: 'center' }}>
            {what}. Pay this exact amount, paise included: it tells the organisers which payment is yours.
            {p.hold_until ? ' Offer price: pay before ' + dateTime(p.hold_until) + '.' : ''}
          </p>
        )}
        {lower && !p.too_small && !p.replaced && (
          <p className="warnbar" style={{ margin: 0 }}>
            {offer?.label || 'PRICE CHANGE'}: this now costs {rupees(p.price_now * p.emails.length)} instead of{' '}
            {rupees(p.per_person * p.emails.length)}. If you have not paid yet, switch to the offer price. If you
            already paid, send the UTR and the screenshot below.
          </p>
        )}
        {(lower || p.expired) && !p.too_small && !p.replaced && (
          <button
            className="pbtn mint wide"
            type="button"
            disabled={busy === 'reprice'}
            onClick={() => startPayment(again, 'reprice')}
          >
            {busy === 'reprice'
              ? 'PREPARING…'
              : 'NOT PAID YET: PAY ' + rupees(p.price_now * p.emails.length) + ' INSTEAD'}
          </button>
        )}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {p.upi_qr && <img src={p.upi_qr} alt={'UPI QR code for ' + rupees(p.amount)} />}
        {!p.expired && !p.too_small && !p.replaced && (
          <>
            <p className="upi">
              UPI ID <b>{v.upi.id}</b> · NOTE <b>{p.id}</b>
            </p>
            <a className="pbtn wide" href={p.upi_link}>
              OPEN MY UPI APP (ON A PHONE)
            </a>
            <ol>
              <li>
                Scan the QR in GPay, PhonePe or Paytm (or press the button on your phone). The amount and note are
                filled in.
              </li>
              <li>Pay, copy the 12-digit UPI reference (UTR) and take a screenshot of the successful payment.</li>
              <li>
                Type the UTR below, add the screenshot and press SEND. Once the organisers approve it, your events open
                and your QR appears.
              </li>
            </ol>
          </>
        )}
        <p className="fakewarn" role="alert">
          <b>⚠ WARNING · FAKE SCREENSHOTS = DISQUALIFIED</b>Every payment is matched with the bank statement: UTR and exact amount. A fake,
          edited, cropped-out or reused screenshot, or a UTR that is not yours, gets the WHOLE TEAM DISQUALIFIED from Astranova 2K27.
        </p>
        <form className="payform" id="payform" onSubmit={sendPayment}>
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
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => onShot(e.target.files?.[0])} />
          </label>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {shot && <img className="shotprev" src={shot} alt="Your screenshot" />}
        </form>
        <div className="row">
          <button className="pbtn ghost" type="button" disabled={busy === 'cancelPay'} onClick={cancelPayment}>
            CANCEL THIS PAYMENT
          </button>
        </div>
      </div>
    );
  }

  /* ================= STEP 5 · EVENTS ================= */
  function eventsStep() {
    const mySched = (v.events as Data[])
      .filter((e) => e.entries.length)
      .flatMap((e) =>
        (e.entries as Data[])
          .filter((en) => (en.members as string[]).includes(myEmail) || isCaptain() || t.solo)
          .map((en) => ({ e, en, at: evStart(e) })),
      )
      .sort((a, b) => (a.at ? new Date(a.at).getTime() : 9e15) - (b.at ? new Date(b.at).getTime() : 9e15));
    const paidMembers = accepted().filter((x) => x.paid || (x.individual_passes as string[] | undefined)?.length);
    let planNote = !hasPasses
      ? 'Every event is below. Get its pass (step 3) to register for it.'
      : canEdit()
        ? 'Pick who plays on each event and press REGISTER. Pick the next players and register again for another entry (for example two pairs in a 2-player event). Change it until the lock.'
        : t.locked
          ? 'Line-ups are final.'
          : 'Only the captain can register.';
    if (canEdit() && v.events.length && !paidMembers.length) planNote += ' No member has paid yet.';
    return (
      <>
        {t.qr && (
          <div className="box qrbox ticket2" ref={ticketRef} id="ticket">
            <p className="kicker">{t.solo ? '// YOUR QR TICKET' : '// TEAM QR TICKET'}</p>
            <div className="ticketgrid">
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
              <div className="sched">
                <p className="section-title">{'// MY SCHEDULE'}</p>
                {mySched.length ? (
                  <ol>
                    {mySched.map(({ e, en, at }) => (
                      <li key={en.id} className={justReg === e.id ? 'new' : ''}>
                        <b>{eventWhen(e, at)}</b>
                        <span className="st">{e.title}{e.entries.length > 1 ? ' · ENTRY ' + en.label : ''}</span>
                        <small>
                          {roomOf(e.id)}
                          {!t.solo ? ' · ' + andList((en.members as string[]).map(first)) : ''}
                        </small>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="hint">Nothing yet. Register for an event below and it appears here with its time and room.</p>
                )}
              </div>
            </div>
            <p className="hint">
              {t.solo
                ? 'Show this QR at the gate and at each event desk, with your college ID.'
                : 'One QR for the whole team: every member sees the same one. Show it at the gate and at each event desk, with your college ID.' +
                  (indiv.length ? ' A workshop pass is per person: the QR names who holds it.' : '')}
            </p>
            <div className="row no-print" style={{ justifyContent: 'center' }}>
              <button className="pbtn mint" type="button" onClick={() => window.print()}>
                PRINT / SAVE AS PDF
              </button>
            </div>
          </div>
        )}
        <div className="box">
          <p className="kicker">{'// STEP 5 · EVENTS'}</p>
          <h1>Pick your events</h1>
          <p className="hint">{planNote}</p>
          <Line m={planMsg} />
          <div className="evgrid">{allEvents.map(eventCard)}</div>
        </div>
      </>
    );
  }

  /** Live status of an event card: ok (green tick) or the one reason it cannot be registered now. */
  function cardStatus(ev: Data, chosen: string[]): { ok: boolean; text: string; done?: boolean } {
    const passIds = passesFor(ev);
    if (!ev.held) {
      const titles = passIds.map(passTitle);
      return { ok: false, text: 'Needs the ' + (titles.length ? titles.join(' or the ') : 'right pass') + '.' };
    }
    if (ev.status === 'review') return { ok: false, text: 'Opens once your payment is approved.' };
    if (ev.closed) return { ok: false, text: 'Registration for this event is closed.' };
    const done = ev.entries.length >= ev.max_entries;
    if (done) return { ok: true, done: true, text: ev.entries.length > 1 ? '✓ All entries registered.' : '✓ Registered.' };
    if (ev.capacity && ev.taken >= ev.capacity) return { ok: false, text: 'Full: no seats left.' };
    if (!isCaptain()) return ev.entries.length ? { ok: true, done: true, text: '✓ Registered.' } : { ok: false, text: 'Your captain registers who plays.' };
    if (t.locked) return { ok: false, text: 'Registration is closed.' };
    if (!t.name && !t.solo) return { ok: false, text: 'Give your team a name first (step 2).' };
    const free = (ev.free_members as string[]) || [];
    if (free.length < ev.min_size) {
      if (ev.entries.length) return { ok: true, done: true, text: '✓ Registered. No one is left for another entry.' };
      const wait = waitLine();
      const short = ev.min_size - free.length;
      return { ok: false, text: wait ? wait + ' ' + ev.title + ' needs ' + pl(ev.min_size) + '.' : ev.note ? plain(ev.note) : 'Needs ' + pl(short, 'more paid member', 'more paid members') + '.' };
    }
    const n = chosen.length;
    if (n === 0) return { ok: false, text: 'Pick ' + sizeText(ev) + ' player' + (ev.max_size === 1 ? '' : 's') + ' below.' };
    if (n < ev.min_size) return { ok: false, text: 'Pick ' + (ev.min_size - n) + ' more.' };
    return { ok: true, text: '✓ Ready: ' + n + ' of ' + ev.max_size + ' picked. Press REGISTER.' };
  }

  function eventCard(ev: Data) {
    const chosen = ticks[ev.id] || [];
    const free = (ev.free_members as string[]) || [];
    const st = cardStatus(ev, chosen);
    const editable = canEdit() && ev.held && ev.status === 'paid' && !ev.closed && ev.can_register && (t.name || t.solo) && !(ev.capacity && ev.taken >= ev.capacity);
    const pn = pickNote[ev.id];
    const passIds = passesFor(ev);
    const goHere = go && go.ev === ev.id;
    const seats = ev.capacity ? Math.max(0, ev.capacity - (ev.taken || 0)) : null;
    return (
      <section className={'ev evcard' + (goHere ? ' go' : '') + (st.ok ? ' okc' : '')} data-ev={ev.id} key={ev.id}>
        <h3>
          <span className={'stmark ' + (st.ok ? 'ok' : 'bad')} aria-hidden="true">
            {st.ok ? '✓' : '✕'}
          </span>
          {ev.title}
        </h3>
        <ul className="meta">
          <li>{ev.max_size === 1 ? 'SOLO' : 'TEAM OF ' + (ev.min_size === ev.max_size ? ev.min_size : ev.min_size + '–' + ev.max_size)}</li>
          <li>{eventWhen(ev, evStart(ev))}</li>
          <li>{passIds.length ? passIds.map(passTitle).join(' / ') : 'PASS'}</li>
          <li className={seats === 0 ? 'x' : ''}>{seats === null ? 'SEATS: OPEN' : 'SEATS ' + seats + '/' + ev.capacity + ' LEFT'}</li>
        </ul>
        <p className={'stline ' + (st.ok ? 'ok' : 'bad')} role="status">
          {pn?.dropped ? 'Only ' + pl(ev.max_size) + ' can play: ' + pn.dropped + ' was unpicked. ' : ''}
          {st.text}
        </p>
        {ev.entries.length > 0 &&
          (ev.entries as Data[]).map((e) => {
            const played = (e.rounds as Data[]).some((r) => r.played_at);
            return (
              <Fragment key={e.id}>
                <div className="entry">
                  {ev.entries.length > 1 ? <span className="tag">ENTRY {e.label}</span> : <span className="tag ok">✓ REGISTERED</span>}
                  {(e.members as string[]).map((m) => (
                    <span className="avchip on" key={m}>
                      <Avatar name={nameOf(m)} />
                      {first(m)}
                    </span>
                  ))}
                  {canEdit() && !ev.closed && !played && (
                    <button className="small-btn danger no-print" type="button" disabled={busy === 'un' + e.id} onClick={() => unregister(e.id)}>
                      REMOVE
                    </button>
                  )}
                </div>
                {raceOpen && ev.id === 'syntax-speedway' && (
                  <a className="pbtn mint wide no-print" href="/speedway">
                    ▶ ENTER THE RACE
                  </a>
                )}
                {resultsLine(ev, e)}
              </Fragment>
            );
          })}
        {editable && (
          <div className="picker no-print">
            <p className="pickhead">
              PICK {sizeText(ev).toUpperCase()} · <b>{chosen.length} of {ev.max_size}</b>
            </p>
            <div className="avs pickrow">
              {free.map((email) => {
                const on = chosen.includes(email);
                return (
                  <button
                    type="button"
                    key={email}
                    className={'avchip' + (on ? ' on' : '')}
                    aria-pressed={on}
                    onClick={() => tick(ev, email, !on)}
                  >
                    <Avatar name={nameOf(email)} />
                    {first(email)}
                  </button>
                );
              })}
            </div>
            <button className="pbtn mint wide" type="button" disabled={!st.ok || st.done || busy === 'reg' + ev.id} onClick={() => register(ev)} data-track="event_entry_click" data-track-label={'REGISTER ' + String(ev.title)}>
              {busy === 'reg' + ev.id ? 'REGISTERING…' : 'REGISTER' + (ev.entries.length ? ' ANOTHER ENTRY' : '')}
            </button>
          </div>
        )}
        {!ev.held && isCaptain() && !t.locked && (
          <div className="no-print">
            <button
              className="pbtn wide"
              type="button"
              onClick={() => {
                const pick = ((v.pass_options as Data[]) || []).find((o) => passIds.includes(o.id) && !o.held && !o.blocked);
                if (pick) setPicked((s) => new Set([...s, pick.id]));
                setGo({ ev: ev.id, text: pick ? `The ${pick.title} is ticked for you: it opens ${ev.title}.` : `${ev.title}: ${plain(((v.pass_options as Data[]) || []).find((o) => passIds.includes(o.id))?.blocked || 'its pass cannot be added right now')}` });
                setStep('pass');
              }}
            >
              GET THE {passIds.length ? passTitle(passIds[0]) : 'PASS'} ▶
            </button>
          </div>
        )}
      </section>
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
}
