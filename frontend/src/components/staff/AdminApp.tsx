'use client';

import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { getUser } from '@/lib/auth';
import { blob, call, token, type Data } from '@/lib/api';
import { getConfig } from '@/lib/config';
import { useLive } from '@/lib/live';
import { dateTime, isHttp, NO_MSG, rupees, upper, type Msg } from '@/lib/ui';
import { Pager, usePager } from './Pager';
import { MsgLine, SignedAs } from './StaffHeader';

const Link = ({ u, t }: { u: unknown; t: string }) =>
  isHttp(u) ? (
    <a href={String(u)} target="_blank" rel="noopener noreferrer">
      {t}
    </a>
  ) : null;

const Stat = ({ v, l }: { v: unknown; l: string }) => (
  <div className="stat">
    <b>{String(v)}</b>
    <span>{l}</span>
  </div>
);

const SP_TAG: Record<string, React.ReactNode> = {
  awaiting: <span className="tag">NOT SENT YET</span>,
  review: <span className="tag wait">⏳ UNDER REVIEW</span>,
  approved: <span className="tag ok">✓ APPROVED</span>,
  rejected: <span className="tag bad">✕ REJECTED</span>,
};
const REG_TAG: Record<string, React.ReactNode> = {
  pending: <span className="tag wait">⏳ PENDING</span>,
  approved: <span className="tag ok">✓ APPROVED</span>,
  rejected: <span className="tag bad">✕ REJECTED</span>,
};
const HK_RES: Record<string, React.ReactNode> = {
  qualified: <span className="tag ok">QUALIFIED</span>,
  not_qualified: <span className="tag">NOT QUALIFIED</span>,
  disqualified: <span className="tag bad">DISQUALIFIED</span>,
};
const TM_TAG: Record<string, React.ReactNode> = {
  approved: <span className="tag ok">✓ APPROVED</span>,
  review: <span className="tag wait">⏳ UNDER REVIEW</span>,
  unpaid: <span className="tag">NOT PAID YET</span>,
};

/** A copy of `o` without `k`. */
const omit = <V,>(o: Record<string, V>, k: string) => {
  const n = { ...o };
  delete n[k];
  return n;
};

const has = (q: string, vals: unknown[]) => vals.some((v) => String(v ?? '').toLowerCase().includes(q));

function saveFile(href: string, name: string) {
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 2000);
}

/** Admin dashboard. Every list updates by itself the moment something changes (payments, teams, check-ins…). */
export function AdminApp() {
  const [view, setView] = useState<'loading' | 'no' | 'main'>('loading');
  const [noMsg, setNoMsg] = useState('Sign in with an admin Google account.');
  const [EVENTS, setEVENTS] = useState<Data[]>([]);
  const [ov, setOv] = useState<Data | null>(null);

  const loadOverview = useCallback(async () => {
    const r = await call('/api/admin/overview');
    if (r.ok) setOv(r.data);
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
      const o = await call('/api/admin/overview');
      if (!o.ok) {
        setNoMsg(upper(o.data.error) + (o.status === 403 ? '. ' + user.email + ' is not an admin: ask a main admin to add you.' : ''));
        return setView('no');
      }
      const me = await call('/api/staff/me');
      setEVENTS((me.ok && me.data.events) || []);
      setOv(o.data);
      setView('main');
    })().catch(() => setView('no'));
  }, []);

  const on = view === 'main';
  useLive(['teams', 'team_people', 'orders', 'payments', 'gate_checkins', 'entries', 'staff', 'events', 'app_settings'], loadOverview, undefined, on);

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
        <h1>Admins only</h1>
        <p className="lead">{noMsg}</p>
        <a className="pbtn mint" href="/profile?next=admin.html">
          ▶ SIGN IN WITH GOOGLE
        </a>
        <SignedAs page="admin" />
      </div>
    );

  return (
    <div>
      <div className="box">
        <p className="kicker">{'// DASHBOARD'}</p>
        <p className="hint">
          {ov?.lock_at ? (ov.locked ? 'Registration LOCKED since ' : 'Registration locks at ') + dateTime(ov.lock_at) + ' (India time).' : ''}
        </p>
        <div className="stats">
          {ov &&
            (
              [
                [ov.teams, 'TEAMS'],
                [ov.people, 'PEOPLE'],
                [ov.paid_orders, 'PAID PASSES'],
                [rupees(ov.collected), 'COLLECTED'],
                [ov.gate_day1, 'GATE DAY 1'],
                [ov.gate_day2, 'GATE DAY 2'],
              ] as [unknown, string][]
            ).map(([v, l]) => <Stat key={l} v={v} l={l} />)}
        </div>
        <p className="section-title" style={{ marginTop: 20 }}>
          TEAMS PER EVENT
        </p>
        <div className="stats">
          {(ov?.events || []).map((e: Data) => (
            <Stat
              key={e.id || e.title}
              v={e.teams + (e.capacity ? '/' + e.capacity : '')}
              l={e.title + ' · ' + (e.players || 0) + ' PLAYER' + (e.players === 1 ? '' : 'S')}
            />
          ))}
        </div>
      </div>
      <SitePayments on={on} />
      <FormRegistrations on={on} />
      <EventTeams on={on} />
      <Hackathon on={on} />
      <StaffAccess on={on} events={EVENTS} />
      <Teams on={on} events={EVENTS} />
    </div>
  );
}

/* ---------------- Payments from the team pages ---------------- */
function SitePayments({ on }: { on: boolean }) {
  const [status, setStatus] = useState('review');
  const [list, setList] = useState<Data[] | null>(null);
  const [counts, setCounts] = useState<Data>({});
  const [listErr, setListErr] = useState('');
  const [q, setQ] = useState('');
  const [m, setM] = useState<Msg>(NO_MSG);
  const [upiId, setUpiId] = useState('');
  const [upiName, setUpiName] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [proved, setProved] = useState<Set<string>>(new Set());
  const [utrOnly, setUtrOnly] = useState<Map<string, string[]>>(new Map());
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [shots, setShots] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const statusRef = useRef(status);
  const upiSet = useRef(false);

  const load = useCallback(async () => {
    const st = statusRef.current;
    const r = await call('/api/admin/payments?status=' + st);
    if (statusRef.current !== st) return;
    if (!r.ok) {
      setListErr(upper(r.data.error));
      return;
    }
    setListErr('');
    setList(r.data.payments);
    setCounts(r.data.counts || {});
    const u = r.data.upi || {};
    if (!upiSet.current) {
      upiSet.current = true;
      setUpiId((v) => v || u.upi_id || '');
      setUpiName((v) => v || u.upi_name || '');
      setSettingsOpen(!u.upi_id);
    }
  }, []);

  useEffect(() => {
    statusRef.current = status;
     
    if (on) load();
  }, [status, on, load]);
  useLive(['payments', 'orders', 'teams', 'team_people', 'app_settings', 'registrations'], load, undefined, on);

  async function saveUpi(e: FormEvent) {
    e.preventDefault();
    const r = await call('/api/admin/settings/upi', { method: 'POST', body: { upi_id: upiId.trim(), upi_name: upiName.trim() } });
    if (!r.ok) return setM({ text: upper(r.data.error), kind: 'err' });
    setM({
      text: r.data.upi_id ? '✓ SAVED. PAYMENTS ARE OPEN ON THE TEAM PAGES.' : '✓ SAVED. PAYMENTS STAY CLOSED UNTIL THE UPI ID IS SET.',
      kind: 'ok',
    });
  }

  async function checkStatement() {
    const f = fileRef.current?.files?.[0];
    if (!f) return setM({ text: 'CHOOSE THE STATEMENT FILE FIRST', kind: 'err' });
    if (f.size > 2.5 * 1024 * 1024)
      return setM({ text: 'THE FILE IS TOO LARGE (2.5 MB AT MOST): DOWNLOAD A SHORTER PERIOD', kind: 'err' });
    const text = await f.text();
    const r = await call('/api/admin/payments/statement', { method: 'POST', body: { text }, timeoutMs: 60000 });
    if (!r.ok) return setM({ text: upper(r.data.error), kind: 'err' });
    setProved(new Set(r.data.matched));
    setUtrOnly(new Map((r.data.utr_found_amount_differs as Data[]).map((x) => [x.id, x.amounts_seen])));
    setM({
      text: `READ ${r.data.lines_read} LINES WITH A UTR · ${r.data.matched.length} PAYMENT(S) PROVED · ${r.data.utr_found_amount_differs.length} WITH A DIFFERENT AMOUNT`,
      kind: 'ok',
    });
    if (statusRef.current === 'review') load();
    else setStatus('review');
  }

  async function toggleShot(id: string) {
    if (shots[id]) {
      setShots((x) => omit(x, id));
      return;
    }
    setBusy('shot' + id);
    try {
      const url = await blob('/api/admin/payments/' + encodeURIComponent(id) + '/screenshot');
      setShots((s) => ({ ...s, [id]: url }));
    } catch {
      setShots((s) => ({ ...s, [id]: 'err' }));
    }
    setBusy('');
  }

  async function act(id: string, path: 'approve' | 'reject' | 'reopen') {
    const p0 = (list || []).find((x) => x.id === id) || {};
    let body: Data | undefined;
    if (path === 'approve') {
      if (!confirm(`APPROVE ${rupees(p0.amount)} from "${p0.team_name}"?\nUTR ${p0.utr}\n\nOnly if you found this credit in the bank app.`))
        return;
    } else if (path === 'reject') {
      const reason = reasons[id] || '';
      if (!reason.trim()) return setM({ text: 'TYPE A REASON FOR REJECTING FIRST (THE TEAM SEES IT).', kind: 'err' });
      if (!confirm(`REJECT ${rupees(p0.amount)} from "${p0.team_name}"?\nIts passes and the event entries that need them are removed.`))
        return;
      body = { reason, seen: p0.status }; // refused if another admin decided it meanwhile
    }
    setBusy(path + id);
    const r = await call('/api/admin/payments/' + encodeURIComponent(id) + '/' + path, { method: 'POST', body });
    setBusy('');
    if (!r.ok) return setM({ text: upper(r.data.error), kind: 'err' });
    setM({
      text:
        path === 'approve'
          ? '✓ APPROVED · ' + id + ' · THE TEAM QR IS READY'
          : path === 'reject'
            ? '✓ REJECTED · ' + id +
              (r.data.entries_removed_from && r.data.entries_removed_from.length
                ? ' · ENTRIES REMOVED FROM ' + r.data.entries_removed_from.length + ' EVENT(S)'
                : '')
            : '✓ BACK TO UNDER REVIEW',
      kind: 'ok',
    });
    load(); // the other lists follow through the live update
  }

  const s = q.trim().toLowerCase();
  const shown = (list || []).filter(
    (p) =>
      !s ||
      has(s, [p.id, p.team_name, p.team_id, p.utr, p.amount, p.created_by, p.captain?.name, p.captain?.phone, ...(p.emails || [])]),
  );
  const tab = (st: string, label: string, n?: unknown) => (
    <button className={'pbtn' + (status === st ? ' mint' : '')} type="button" onClick={() => setStatus(st)}>
      {label} {n !== undefined && <span>{'· ' + n}</span>}
    </button>
  );

  return (
    <div className="box">
      <p className="kicker">{'// PAYMENTS · FROM THE TEAM PAGES (CHECK ON 7 JANUARY)'}</p>
      <p className="hint">
        Teams choose passes on their team page, pay by UPI (a unique amount with paise and the payment id as the note) and send
        the UTR and the screenshot there. The Google Sheet&apos;s SITE PAYMENTS tab gets each one (screenshot saved in Drive).
        Check each one in the bank app: search the UTR or the exact amount, then APPROVE (the team&apos;s events open and it gets
        its one team QR) or REJECT with a reason (the team sees it and can pay again). Red tags are hints, not proof. Only the
        bank app is proof.
      </p>
      <details
        className="no-print"
        style={{ margin: '0 0 14px' }}
        open={settingsOpen}
        onToggle={(e) => setSettingsOpen((e.target as HTMLDetailsElement).open)}
      >
        <summary className="hint" style={{ cursor: 'pointer' }}>
          SETTINGS · UPI ID
        </summary>
        <form noValidate style={{ marginTop: 10 }} onSubmit={saveUpi}>
          <label>
            UPI ID TEAMS PAY TO{' '}
            <input value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="prasannaadithyaa28@okhdfcbank" />
          </label>
          <label style={{ marginTop: 10 }}>
            NAME SHOWN IN THE UPI APP{' '}
            <input value={upiName} onChange={(e) => setUpiName(e.target.value)} placeholder="Prasanna Adithyaa R" />
          </label>
          <div className="row" style={{ marginTop: 10 }}>
            <button className="pbtn mint" type="submit">
              SAVE
            </button>
          </div>
        </form>
      </details>
      <div className="row" style={{ margin: '0 0 14px' }}>
        {tab('review', 'REVIEW', counts.review)}
        {tab('approved', 'APPROVED', counts.approved)}
        {tab('rejected', 'REJECTED', counts.rejected)}
        {tab('awaiting', 'NOT SENT', counts.awaiting)}
        {tab('all', 'ALL')}
      </div>
      <details className="no-print" style={{ margin: '0 0 14px' }}>
        <summary className="hint" style={{ cursor: 'pointer' }}>
          BANK STATEMENT · TICK THE PAYMENTS IT PROVES (OPTIONAL)
        </summary>
        <p className="hint">
          Download the statement from net banking as CSV or text and choose it here. Payments under review whose UTR and exact
          amount appear in it get a ✓ IN STATEMENT tag. Nothing is approved by itself: approve them below.
        </p>
        <div className="row">
          <input type="file" ref={fileRef} accept=".csv,.txt,text/csv,text/plain" />
          <button className="pbtn" type="button" onClick={checkStatement}>
            CHECK STATEMENT
          </button>
        </div>
      </details>
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search team, payment id, UTR, amount, captain or phone"
        style={{ width: '100%', margin: '0 0 14px' }}
      />
      <MsgLine m={m} />
      <div className="rows">
        {listErr ? (
          <p className="msg err">{listErr}</p>
        ) : !list ? (
          <p className="hint">LOADING…</p>
        ) : !shown.length ? (
          <p className="hint">NOTHING HERE.</p>
        ) : (
          shown.map((p) => {
            const cap = p.captain || {};
            return (
              <div className="box" style={{ boxShadow: 'none', margin: 0 }} key={p.id}>
                <p style={{ margin: '0 0 8px' }}>
                  {SP_TAG[p.status]} <span className="tag">{p.id}</span>{' '}
                  {proved.has(p.id) && <span className="tag ok">✓ IN STATEMENT (UTR + AMOUNT)</span>}{' '}
                  {utrOnly.has(p.id) && (
                    <span className="tag bad">⚠ UTR IN STATEMENT, AMOUNT DIFFERS: {utrOnly.get(p.id)!.join(', ')}</span>
                  )}{' '}
                  {p.dup_utr && <span className="tag bad">⚠ UTR USED IN ANOTHER PAYMENT</span>}{' '}
                  {p.dup_form_utr && <span className="tag bad">⚠ UTR USED IN AN OLDER FORM</span>}{' '}
                  {p.dup_shot && <span className="tag bad">⚠ SAME SCREENSHOT AS ANOTHER PAYMENT</span>}{' '}
                  {p.early_bird && <span className="tag ok">EARLY BIRD PRICE</span>}{' '}
                  {p.early_bird_late && (
                    <span className="tag bad">⚠ SENT AFTER THE OFFER ENDED: CHECK THE PAYMENT TIME</span>
                  )}
                </p>
                <h3 style={{ margin: '6px 0' }}>
                  {rupees(p.amount)} · {p.team_name || 'TEAM WITHOUT A NAME'}
                </h3>
                <p style={{ margin: '0 0 8px' }}>
                  <b>
                    {p.kind === 'members' ? 'NEW MEMBERS · ' : p.kind === 'individual' ? 'FOR SOME MEMBERS · ' : ''}
                    {p.passes || ''}
                  </b>{' '}
                  · {rupees(p.per_person)} × {p.emails.length} {p.emails.length === 1 ? 'person' : 'people'}
                </p>
                <p style={{ margin: '0 0 8px' }}>
                  <b>UTR:</b> {p.utr || '—'}{' '}
                  {p.has_screenshot ? (
                    <>
                      ·{' '}
                      <button className="small-btn" type="button" disabled={busy === 'shot' + p.id} onClick={() => toggleShot(p.id)}>
                        {shots[p.id] && shots[p.id] !== 'err' ? 'HIDE SCREENSHOT' : 'VIEW SCREENSHOT'}
                      </button>
                    </>
                  ) : p.status === 'awaiting' ? null : (
                    <>
                      {' '}
                      · <span className="tag bad">NO SCREENSHOT</span>
                    </>
                  )}
                  {isHttp(p.screenshot_url) && (
                    <>
                      {' · '}
                      <Link u={p.screenshot_url} t="IN DRIVE ↗" />
                    </>
                  )}
                </p>
                <div className="no-print">
                  {shots[p.id] === 'err' ? (
                    <p className="msg err">THE SCREENSHOT COULD NOT BE LOADED</p>
                  ) : shots[p.id] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={shots[p.id]}
                      alt="Payment screenshot"
                      style={{ maxWidth: 'min(360px,100%)', border: '2px solid var(--mint3)', margin: '6px 0 10px' }}
                    />
                  ) : null}
                </div>
                <p className="hint" style={{ margin: '0 0 8px' }}>
                  CAPTAIN {cap.name || p.created_by}
                  {cap.phone && (
                    <>
                      {' · '}
                      <a href={'tel:' + cap.phone}>{cap.phone}</a>
                    </>
                  )}{' '}
                  · {cap.email || ''} · TEAM {p.team_id} · MADE {dateTime(p.created_at)}
                  {p.submitted_at ? ' · SENT ' + dateTime(p.submitted_at) : ''}
                </p>
                <details className="no-print">
                  <summary className="hint" style={{ cursor: 'pointer' }}>
                    MEMBERS THIS PAYMENT COVERS
                  </summary>
                  <ul className="hint">
                    {(p.emails as string[]).map((e) => (
                      <li key={e}>{e}</li>
                    ))}
                  </ul>
                </details>
                {p.status === 'rejected' && p.reason && <p className="hint">REASON: {p.reason}</p>}
                {p.decided_by && (
                  <p className="hint">
                    {String(p.status).toUpperCase()} BY {p.decided_by} · {dateTime(p.decided_at)}
                  </p>
                )}
                {p.status === 'review' ? (
                  <div className="row no-print">
                    <button className="pbtn mint" type="button" disabled={busy === 'approve' + p.id} onClick={() => act(p.id, 'approve')}>
                      ✓ APPROVE {rupees(p.amount)}
                    </button>
                    <input
                      value={reasons[p.id] || ''}
                      onChange={(e) => setReasons((r) => ({ ...r, [p.id]: e.target.value }))}
                      placeholder="Reason for rejecting (the team sees it)"
                      style={{ flex: '2 1 240px' }}
                    />
                    <button className="pbtn ghost" type="button" disabled={busy === 'reject' + p.id} onClick={() => act(p.id, 'reject')}>
                      ✕ REJECT
                    </button>
                  </div>
                ) : p.status === 'approved' ? (
                  <div className="row no-print">
                    <input
                      value={reasons[p.id] || ''}
                      onChange={(e) => setReasons((r) => ({ ...r, [p.id]: e.target.value }))}
                      placeholder="Reason, if this approval was a mistake"
                      style={{ flex: '2 1 240px' }}
                    />
                    <button className="small-btn danger" type="button" disabled={busy === 'reject' + p.id} onClick={() => act(p.id, 'reject')}>
                      REJECT AFTER ALL
                    </button>
                  </div>
                ) : p.status === 'rejected' ? (
                  <div className="row">
                    <button className="small-btn" type="button" disabled={busy === 'reopen' + p.id} onClick={() => act(p.id, 'reopen')}>
                      REOPEN (back to under review)
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

/* ---------------- Older registrations (Google Forms) ---------------- */
function FormRegistrations({ on }: { on: boolean }) {
  const [status, setStatus] = useState('pending');
  const [list, setList] = useState<Data[] | null>(null);
  const [counts, setCounts] = useState<Data>({});
  const [listErr, setListErr] = useState('');
  const [q, setQ] = useState('');
  const [m, setM] = useState<Msg>(NO_MSG);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const statusRef = useRef(status);

  const load = useCallback(async () => {
    const st = statusRef.current;
    const r = await call('/api/admin/registrations?status=' + st);
    if (statusRef.current !== st) return;
    if (!r.ok) return setListErr(upper(r.data.error));
    setListErr('');
    setList(r.data.registrations);
    setCounts(r.data.counts || {});
  }, []);
  useEffect(() => {
    statusRef.current = status;
     
    if (on) load();
  }, [status, on, load]);
  useLive(['registrations', 'teams'], load, undefined, on);

  async function act(id: string, path: 'approve' | 'reject' | 'reopen') {
    const r0 = (list || []).find((x) => x.id === id) || {};
    let body: Data | undefined;
    if (path === 'approve') {
      if (!confirm(`APPROVE ${r0.pass_title} for "${r0.team_name}"?\nUTR ${r0.utr}\n\nThis makes the team and its QR and cannot be undone here.`))
        return;
    } else if (path === 'reject') {
      const reason = reasons[id] || '';
      if (!reason.trim()) return setM({ text: 'TYPE A REASON FOR REJECTING FIRST (THE TEAM SEES IT).', kind: 'err' });
      body = { reason };
    }
    setBusy(path + id);
    const r = await call('/api/admin/registrations/' + encodeURIComponent(id) + '/' + path, { method: 'POST', body });
    setBusy('');
    if (!r.ok) return setM({ text: upper(r.data.error), kind: 'err' });
    setM({
      text:
        path === 'approve'
          ? `✓ APPROVED · TEAM ${r.data.team_id}${r.data.new_team ? ' (NEW, QR READY)' : ' (PASS ADDED)'}${r.data.notes && r.data.notes.length ? ' · ⚠ ' + r.data.notes.join(' · ') : ''}`
          : path === 'reject'
            ? '✓ REJECTED'
            : '✓ BACK TO PENDING',
      kind: 'ok',
    });
    load();
  }

  const s = q.trim().toLowerCase();
  const shown = (list || []).filter(
    (r) =>
      !s ||
      has(s, [
        r.team_name, r.utr, r.form_team_id, r.existing_team_id, r.form_email, r.team_id,
        ...((r.people as Data[]) || []).flatMap((p) => [p.name, p.email, p.phone]),
      ]),
  );
  const tab = (st: string, label: string, n?: unknown) => (
    <button className={'pbtn' + (status === st ? ' mint' : '')} type="button" onClick={() => setStatus(st)}>
      {label} {n !== undefined && <span>{'· ' + n}</span>}
    </button>
  );

  return (
    <div className="box">
      <p className="kicker">{'// OLDER REGISTRATIONS · ONE GOOGLE FORM PER PASS'}</p>
      <p className="hint">
        Every form response lands here. Check the UTR and the screenshot (and the sheet if needed), then APPROVE: the team, its
        QR and the pass&apos;s events are made at that moment, and every member sees the ticket when they sign in on this site
        with the Gmail from the form. Until then the team has no QR.
      </p>
      <div className="row" style={{ margin: '0 0 14px' }}>
        {tab('pending', 'PENDING', counts.pending)}
        {tab('approved', 'APPROVED', counts.approved)}
        {tab('rejected', 'REJECTED', counts.rejected)}
        {tab('all', 'ALL')}
      </div>
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search team, email, phone, UTR or Team ID"
        style={{ width: '100%', margin: '0 0 14px' }}
      />
      <MsgLine m={m} />
      <div className="rows">
        {listErr ? (
          <p className="msg err">{listErr}</p>
        ) : !list ? (
          <p className="hint">LOADING…</p>
        ) : !shown.length ? (
          <p className="hint">NOTHING HERE.</p>
        ) : (
          shown.map((r) => {
            const people = (r.people as Data[]) || [];
            const lineup = Object.entries((r.lineup as Record<string, string[]>) || {});
            return (
              <div className="box" style={{ boxShadow: 'none', margin: 0 }} key={r.id}>
                <p style={{ margin: '0 0 8px' }}>
                  {REG_TAG[r.status]}{' '}
                  <span className="tag">
                    {r.pass_title} · {rupees(r.amount)}
                  </span>{' '}
                  {r.form_team_id && <span className="tag">{r.form_team_id}</span>}{' '}
                  {r.duplicate_utr && <span className="tag bad">⚠ UTR USED IN ANOTHER FORM</span>}{' '}
                  {r.edited_after && <span className="tag bad">⚠ FORM EDITED AFTER THE DECISION</span>}
                </p>
                <h3 style={{ margin: '6px 0' }}>{r.team_name}</h3>
                <p className="hint" style={{ margin: '0 0 8px' }}>
                  SENT {dateTime(r.submitted_at)} · {r.source} · FORM FILLED BY {r.form_email || '—'}
                  {r.existing_team_id ? ' · TEAM ID GIVEN: ' + r.existing_team_id : ''}
                </p>
                <p style={{ margin: '0 0 8px' }}>
                  <b>UTR:</b> {r.utr}{' '}
                  {isHttp(r.screenshot_url) ? (
                    <>
                      {' · '}
                      <Link u={r.screenshot_url} t="OPEN SCREENSHOT ↗" />
                    </>
                  ) : r.screenshot_url ? null : (
                    <>
                      {' · '}
                      <span className="tag bad">NO SCREENSHOT</span>
                    </>
                  )}
                </p>
                <p style={{ margin: '0 0 8px' }}>
                  <b>TEAM OF {people.length}</b> · CAPTAIN {people.find((p) => p.slot === 'Captain')?.name || r.captain_email}
                </p>
                <details className="no-print">
                  <summary className="hint" style={{ cursor: 'pointer' }}>
                    SHOW MEMBERS AND EVENT LINE-UP
                  </summary>
                  <div className="scroll">
                    <table className="list">
                      <thead>
                        <tr>
                          <th>WHO</th>
                          <th>NAME</th>
                          <th>EMAIL</th>
                          <th>PHONE</th>
                          <th>COLLEGE</th>
                          <th>REG NO</th>
                        </tr>
                      </thead>
                      <tbody>
                        {people.map((p, i) => (
                          <tr key={i}>
                            <td>{p.slot}</td>
                            <td>{p.name}</td>
                            <td>{p.email}</td>
                            <td>{p.phone}</td>
                            <td>{p.college}</td>
                            <td>{p.reg_no}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {lineup.length > 0 && (
                    <>
                      <p className="section-title" style={{ marginTop: 12 }}>
                        EVENT LINE-UP FROM THE FORM
                      </p>
                      <ul className="hint">
                        {lineup.map(([ev, s2]) => (
                          <li key={ev}>
                            {ev}: {s2.join(', ')}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </details>
                {r.status === 'pending' ? (
                  <p className="hint">
                    {r.joins_team ? (
                      <>
                        JOINS EXISTING TEAM <b>{r.joins_team_name}</b> ({r.joins_team}) · same QR
                      </>
                    ) : (
                      'NEW TEAM · a new QR is made on approval'
                    )}
                  </p>
                ) : r.team_id ? (
                  <p className="hint">
                    TEAM <b>{r.joins_team_name || ''}</b> ({r.team_id})
                  </p>
                ) : null}
                {r.status === 'rejected' && r.reason && <p className="hint">REASON: {r.reason}</p>}
                {r.decided_by && (
                  <p className="hint">
                    {String(r.status).toUpperCase()} BY {r.decided_by} · {dateTime(r.decided_at)}
                  </p>
                )}
                {r.notes && <p className="hint">⚠ LEFT FOR THE CAPTAIN: {r.notes}</p>}
                {r.status === 'pending' ? (
                  <div className="row no-print">
                    <button className="pbtn mint" type="button" disabled={busy === 'approve' + r.id} onClick={() => act(r.id, 'approve')}>
                      ✓ APPROVE {r.pass_title}
                    </button>
                    <input
                      value={reasons[r.id] || ''}
                      onChange={(e) => setReasons((x) => ({ ...x, [r.id]: e.target.value }))}
                      placeholder="Reason for rejecting (the team sees it)"
                      style={{ flex: '2 1 240px' }}
                    />
                    <button className="pbtn ghost" type="button" disabled={busy === 'reject' + r.id} onClick={() => act(r.id, 'reject')}>
                      ✕ REJECT
                    </button>
                  </div>
                ) : r.status === 'rejected' ? (
                  <div className="row">
                    <button className="small-btn" type="button" disabled={busy === 'reopen' + r.id} onClick={() => act(r.id, 'reopen')}>
                      REOPEN (back to pending)
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

/* ---------------- Teams per event (approved passes) ---------------- */
function EventTeams({ on }: { on: boolean }) {
  const [ET, setET] = useState<Data[] | null>(null);
  const [at, setAt] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [ev, setEv] = useState('');
  const [showMode, setShowMode] = useState('all');
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    const r = await call('/api/admin/event-teams');
    if (!r.ok) return setErr(upper(r.data.error));
    setErr('');
    setET(r.data.lists);
    setAt(r.data.updated_at);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the API; state is set after it answers
    if (on) load();
  }, [on, load]);
  useLive(['orders', 'payments', 'entries', 'entry_members', 'team_people', 'teams', 'events', 'pass_events'], load, undefined, on);

  const lists = ET || [];
  const l: Data = lists.find((x) => x.id === ev) || lists[0] || { teams: [] };
  const s = q.trim().toLowerCase();
  const shown: Data[] = (l.teams as Data[])
    .filter((t) => showMode === 'all' || (showMode === 'reg' ? t.registered : !t.registered))
    .filter((t) => !s || has(s, [t.team_name, t.form_team_id, t.team_id, t.bought_by, t.phone, t.email, t.player_names]));
  const pager = usePager(shown, [l.id, showMode, s].join('|'));
  const n = l.teams ? l.teams.length : 0;
  const size = (x: Data) =>
    x.max_size === 1 ? 'SOLO' : 'TEAM OF ' + (x.min_size === x.max_size ? x.min_size : x.min_size + '–' + x.max_size);
  const groups: { g: string; ls: Data[] }[] = [];
  lists.forEach((x) => {
    const g = (x.pass_titles as string[]).join(' + ');
    let y = groups.find((z) => z.g === g);
    if (!y) groups.push((y = { g, ls: [] }));
    y.ls.push(x);
  });

  function csv() {
    const cell = (v: unknown) => {
      const st = v == null ? '' : String(v);
      const safe = /^[=+\-@]/.test(st) ? "'" + st : st;
      return /[",\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
    };
    const head = ['event', 'sheet_team_id', 'team', 'registered', 'entries', 'players', 'player_names', 'paid_members', 'members', 'captain', 'mobile', 'email', 'college', 'pass', 'approved_by', 'approved_on', 'site_team_id'];
    const lines = [head.join(',')].concat(
      shown.map((t) =>
        [l.title, t.form_team_id, t.team_name, t.registered ? 'yes' : 'no', t.entries.length, t.players, t.player_names,
          t.paid_members, t.members, t.bought_by, t.phone, t.email, t.college, t.pass_title, t.verified_by,
          t.verified_at ? dateTime(t.verified_at) : '', t.team_id].map(cell).join(','),
      ),
    );
    saveFile(
      URL.createObjectURL(new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })),
      'astranova-approved-' + String(l.id || 'event').replace(/[^a-z0-9-]+/gi, '-') + '.csv',
    );
  }

  return (
    <div className="box">
      <p className="kicker">{'// TEAMS PER EVENT · APPROVED PASSES'}</p>
      <p className="hint">
        Every team whose payment for a pass covering the event is APPROVED: one row per team. REGISTERED shows who plays (each
        entry with its players); NOT REGISTERED YET means the captain has not pressed REGISTER for it. Teams still under review
        are only counted, rejected ones drop off. Updates by itself the moment anything changes. The Google Sheet gets the same
        lists, one tab per event. Hackathon is not here.
      </p>
      <div className="row" style={{ margin: '0 0 12px' }}>
        <select style={{ flex: '1 1 260px' }} aria-label="Event" value={l.id || ''} onChange={(e) => setEv(e.target.value)}>
          {groups.map((x) => (
            <optgroup label={x.g} key={x.g}>
              {x.ls.map((y) => (
                <option value={y.id} key={y.id}>
                  {y.title} · {y.registered}/{y.teams.length} REGISTERED
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <select style={{ flex: '0 1 210px' }} aria-label="Show" value={showMode} onChange={(e) => setShowMode(e.target.value)}>
          <option value="all">ALL APPROVED TEAMS</option>
          <option value="reg">REGISTERED ONLY</option>
          <option value="not">NOT REGISTERED YET</option>
        </select>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search team, Team ID, player, captain or mobile"
          style={{ flex: '2 1 260px' }}
        />
        <button className="pbtn ghost" type="button" onClick={load}>
          ↻ REFRESH
        </button>
        <button className="pbtn" type="button" onClick={csv}>
          ⬇ THIS LIST (CSV)
        </button>
      </div>
      <div className="etstats">
        {l.title && (
          <>
            <span>
              <b>{l.title}</b> · {size(l)}
            </span>
            <span className="ok">
              <b>{n}</b> APPROVED TEAM{n === 1 ? '' : 'S'}
            </span>
            <span className="ok">
              <b>{l.registered}</b> REGISTERED · {l.entries} ENTR{l.entries === 1 ? 'Y' : 'IES'}
            </span>
            <span>
              <b>{n - l.registered}</b> NOT REGISTERED YET
            </span>
            {l.waiting ? (
              <span className="wait">
                <b>{l.waiting}</b> MORE WAITING FOR PAYMENT APPROVAL
              </span>
            ) : null}
            <span>{(l.pass_titles as string[]).join(' + ')}</span>
          </>
        )}
      </div>
      <div className="scroll">
        <table className="list">
          <thead>
            <tr>
              <th>#</th>
              <th>TEAM</th>
              <th>REGISTERED TO PLAY</th>
              <th>MEMBERS</th>
              <th>CAPTAIN</th>
              <th>PASS</th>
              <th>APPROVED</th>
            </tr>
          </thead>
          <tbody>
            {err ? (
              <tr>
                <td colSpan={7} className="msg err">
                  {err}
                </td>
              </tr>
            ) : !ET ? (
              <tr>
                <td colSpan={7} className="hint">
                  LOADING…
                </td>
              </tr>
            ) : shown.length ? (
              pager.rows.map((t, i) => (
                <tr className={t.registered ? '' : 'notreg'} key={t.team_id}>
                  <td>{pager.from + i + 1}</td>
                  <td>
                    <b>{t.team_name}</b>
                    <br />
                    <span className="hint">
                      {t.form_team_id ? t.form_team_id + ' · ' : ''}
                      {t.team_id}
                    </span>
                  </td>
                  <td>
                    {t.registered ? (
                      (t.entries as Data[]).map((e, j) => (
                        <span className="etent" key={j}>
                          {t.entries.length > 1 ? <span className="tag">ENTRY {e.label}</span> : <span className="tag ok">✓</span>}{' '}
                          {(e.players as string[]).join(', ')}
                        </span>
                      ))
                    ) : (
                      <span className="tag wait">NOT REGISTERED YET</span>
                    )}
                  </td>
                  <td>
                    {t.paid_members} PAID
                    {t.members !== t.paid_members && (
                      <>
                        {' '}
                        <span className="hint">OF {t.members}</span>
                      </>
                    )}
                  </td>
                  <td>
                    {t.bought_by || '—'}
                    <br />
                    {t.phone ? <a href={'tel:' + t.phone}>{t.phone}</a> : null}
                    <br />
                    <span className="hint">
                      {t.email}
                      {t.college ? ' · ' + t.college : ''}
                    </span>
                  </td>
                  <td>{t.pass_title}</td>
                  <td>
                    <span className="tag ok">✓ APPROVED</span>
                    <br />
                    <span className="hint">
                      {t.verified_by || ''}
                      {t.verified_at && (
                        <>
                          <br />
                          {dateTime(t.verified_at)}
                        </>
                      )}
                    </span>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} className="hint">
                  {n ? 'NO TEAM MATCHES.' : 'NO TEAM HAS AN APPROVED PASS FOR THIS EVENT YET.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager p={pager} label="Teams of this event" />
      <p className="hint">{at ? 'Updated ' + dateTime(at) + '.' : ''}</p>
    </div>
  );
}

/* ---------------- Hackathon Round 1 ---------------- */
function Hackathon({ on }: { on: boolean }) {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState('');
  const [m, setM] = useState<Msg>(NO_MSG);

  const load = useCallback(async () => {
    const r = await call('/api/admin/hackathon');
    if (!r.ok) return setErr(upper(r.data.error));
    setErr('');
    setD(r.data);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the API; state is set after it answers
    if (on) load();
  }, [on, load]);
  useLive(['hackathon_state', 'hackathon_submissions', 'event_rounds', 'entry_rounds', 'orders', 'payments'], load, undefined, on);

  async function act(action: string, value: unknown, okText: string) {
    const r = await call('/api/admin/hackathon', { method: 'POST', body: { action, value } });
    if (!r.ok) return setM({ text: upper(r.data.error), kind: 'err' });
    setM({ text: okText, kind: 'ok' });
    setD(r.data);
  }

  const pager = usePager((d?.submissions as Data[]) || []);
  const r: Data = d?.round || {};
  const pub = !!r.published_at;
  const seg = (key: string, items: [string, string, boolean?][]) => (
    <div className="seg">
      {items.map(([v, label, red]) => {
        const cur = d && d[key] === v;
        return (
          <button
            key={v}
            type="button"
            className={(cur ? 'on' : '') + (cur && red ? ' red' : '')}
            onClick={() => act(key, v, '✓ SAVED. The hackathon site follows within a minute.')}
          >
            {label}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="box">
      <p className="kicker">{'// HACKATHON · ROUND 1 (ONLINE)'}</p>
      <p className="hint">
        {err ||
          (d
            ? 'Timer: ' + (r.starts_at ? dateTime(r.starts_at) + ' to ' + dateTime(r.ends_at) + ' (India time)' : 'not set') +
              '. The hackathon site follows these switches within a minute.'
            : '')}
      </p>
      <div className="stats">
        {d &&
          (
            [
              [d.teams_with_pass, 'TEAMS WITH PASS'],
              [d.submitted, 'SUBMITTED'],
              [d.waiting_for_sheet, 'WAITING FOR SHEET'],
              [d.qualified + (r.max_qualifiers ? ' / ' + r.max_qualifiers : ''), 'QUALIFIED'],
            ] as [unknown, string][]
          ).map(([v, l]) => <Stat key={l} v={v} l={l} />)}
      </div>

      <p className="section-title" style={{ marginTop: 22 }}>
        SUBMISSIONS
      </p>
      {seg('submit_mode', [
        ['auto', 'TIMER'],
        ['open', 'OPEN NOW'],
        ['locked', 'LOCK NOW', true],
      ])}
      <p className="hint">
        {d
          ? ({
              auto: 'Follows the timer above.',
              open: 'OPEN for every Hackathon Pass team now (for testing, or to extend). Press TIMER to go back.',
              locked: 'LOCKED now. Nobody can submit or edit.',
            } as Record<string, string>)[d.submit_mode]
          : ''}
      </p>

      <p className="section-title" style={{ marginTop: 22 }}>
        PROBLEM STATEMENTS
      </p>
      {seg('statements_mode', [
        ['auto', 'WITH SUBMISSIONS'],
        ['released', 'RELEASE NOW'],
        ['hidden', 'HIDE', true],
      ])}
      <p className="hint">
        {d
          ? ({
              auto: "Shown on the hackathon site when submissions open. They come from the sheet's Problem Statements tab (SAMPLE ones until it has rows).",
              released: 'RELEASED: everyone on the hackathon site can see them now.',
              hidden: 'HIDDEN: nobody sees them, even while submissions are open.',
            } as Record<string, string>)[d.statements_mode]
          : ''}
      </p>

      <p className="section-title" style={{ marginTop: 22 }}>
        QUALIFIERS FOR THE FINAL
      </p>
      <p className="hint">
        {d
          ? 'Mark QUALIFIED teams on the results page (Hackathon · Round 1), then release them here. ' +
            (pub
              ? 'RELEASED ' + dateTime(r.published_at) + ': teams see their result on the hackathon site and their team page.'
              : 'Not released yet: teams do not see any result.')
          : ''}
      </p>
      <div className="seg">
        <a className="pbtn" href="/results?pick=hackathon%7C1">
          MARK QUALIFIERS ▶
        </a>
        <button
          type="button"
          className={pub ? 'on red' : ''}
          onClick={() => {
            const turnOn = !pub;
            if (turnOn && !confirm('Release the Round 1 qualifiers? Every team will see QUALIFIED or NOT QUALIFIED.')) return;
            act('publish', turnOn, turnOn ? '✓ QUALIFIERS RELEASED' : '✓ QUALIFIERS HIDDEN');
          }}
        >
          {d ? (pub ? 'HIDE QUALIFIERS' : 'RELEASE QUALIFIERS') : ''}
        </button>
      </div>

      <p className="section-title" style={{ marginTop: 22 }}>
        GOOGLE SHEET
      </p>
      <p className="hint">
        {d
          ? (d.last_full_sync ? 'Last full update: ' + dateTime(d.last_full_sync) + '. ' : '') +
            (d.sync_requested && (!d.last_full_sync || d.sync_requested > d.last_full_sync)
              ? 'Update asked at ' + dateTime(d.sync_requested) + ': the hackathon site does it within a minute. '
              : '') +
            (d.last_sheet_error ? 'LAST ERROR: ' + d.last_sheet_error : 'No sheet errors.')
          : ''}
      </p>
      <div className="seg">
        <button type="button" onClick={() => act('sync', true, '✓ ASKED. The hackathon site writes every team to the sheet within a minute.')}>
          UPDATE SHEET NOW
        </button>
      </div>
      <MsgLine m={m} />

      <p className="section-title" style={{ marginTop: 22 }}>
        SUBMITTED TEAMS
      </p>
      <div className="scroll">
        <table className="list">
          <thead>
            <tr>
              <th>TEAM</th>
              <th>PROJECT</th>
              <th>LINKS</th>
              <th>SAVED</th>
              <th>RESULT</th>
            </tr>
          </thead>
          <tbody>
            {d && d.submissions.length ? (
              pager.rows.map((s, i) => (
                <tr key={s.team_id || i}>
                  <td>
                    {s.team_name}
                    <br />
                    <span className="hint">
                      {s.captain || ''} · {s.captain_phone || ''}
                      <br />
                      {s.captain_email}
                    </span>
                  </td>
                  <td>
                    {s.project_title}
                    <br />
                    <span className="hint">
                      {s.statement_id} · {s.statement_title}
                    </span>
                  </td>
                  <td className="hk-links">
                    <Link u={s.live_url} t="LIVE" /> · <Link u={s.repo_url} t="GITHUB" /> · <Link u={s.ppt_url} t="PPT" />
                  </td>
                  <td>
                    {dateTime(s.updated_at)}
                    <br />
                    {s.in_sheet ? <span className="tag ok">IN SHEET</span> : <span className="tag wait">SHEET PENDING</span>}
                  </td>
                  <td>{HK_RES[s.result] || '—'}</td>
                </tr>
              ))
            ) : d ? (
              <tr>
                <td colSpan={5} className="hint">
                  No submissions yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <Pager p={pager} label="Submitted teams" />
    </div>
  );
}

/* ---------------- Staff access ---------------- */
function StaffAccess({ on, events }: { on: boolean; events: Data[] }) {
  const [d, setD] = useState<Data | null>(null);
  const [m, setM] = useState<Msg>(NO_MSG);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('volunteer');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const r = await call('/api/admin/staff');
    if (!r.ok) return setM({ text: upper(r.data.error), kind: 'err' });
    setD(r.data);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the API; state is set after it answers
    if (on) load();
  }, [on, load]);
  useLive(['staff'], load, undefined, on);

  const title = (id: string) => (id === 'gate' ? 'GATE' : events.find((e) => e.id === id)?.title || id);
  const admin = role === 'admin';

  async function save(e: FormEvent) {
    e.preventDefault();
    const em = email.trim().toLowerCase();
    const evs = admin ? [] : [...picked];
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return setM({ text: 'ENTER THEIR GOOGLE EMAIL', kind: 'err' });
    if (!admin && !evs.length) return setM({ text: 'TICK AT LEAST ONE EVENT (OR GATE) FOR THIS PERSON', kind: 'err' });
    setSaving(true);
    const r = await call('/api/admin/staff', { method: 'POST', body: { email: em, role, events: evs } });
    setSaving(false);
    if (!r.ok) return setM({ text: upper(r.data.error), kind: 'err' });
    setM({
      text:
        '✓ SAVED. ' + em + ' can sign in now and opens the ' + (admin ? 'admin' : 'scanner') + ' page' +
        (role === 'coordinator' ? ' (RESULTS link at the top).' : '.'),
      kind: 'ok',
    });
    setEmail('');
    setRole('volunteer');
    setPicked(new Set());
    await load();
  }

  async function remove(em: string) {
    if (!confirm('Remove ' + em + ' from staff?')) return;
    const r = await call('/api/admin/staff/' + encodeURIComponent(em), { method: 'DELETE' });
    if (!r.ok) return setM({ text: upper(r.data.error), kind: 'err' });
    await load();
  }

  return (
    <div className="box">
      <p className="kicker">{'// STAFF ACCESS'}</p>
      <p className="hint">
        Add a person by their Google email. They sign in with that Google account at astranova2k27.com and go straight to their
        page.
      </p>
      <form noValidate onSubmit={save}>
        <label>
          GOOGLE EMAIL{' '}
          <input
            ref={emailRef}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@gmail.com"
            required
          />
        </label>
        <label style={{ marginTop: 12 }}>
          ROLE
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="volunteer">VOLUNTEER · scans QR codes (scanner page)</option>
            <option value="coordinator">COORDINATOR · scans + approves results + undo (scanner and results pages)</option>
            <option value="admin">ADMIN · everything, all events (this page)</option>
          </select>
        </label>
        <p className="section-title" style={{ margin: '16px 0 0' }}>
          {admin ? 'ADMINS WORK EVERYWHERE' : 'WHERE THEY WORK (tick at least one)'}
        </p>
        <div className="evpicks" hidden={admin}>
          {(
            [['gate', 'GATE'] as [string, string]].concat(events.map((e) => [e.id, e.title] as [string, string]))
          ).map(([id, t]) => (
            <label key={id}>
              <input
                type="checkbox"
                value={id}
                checked={picked.has(id)}
                onChange={(e) =>
                  setPicked((s) => {
                    const n = new Set(s);
                    if (e.target.checked) n.add(id);
                    else n.delete(id);
                    return n;
                  })
                }
              />{' '}
              {t}
            </label>
          ))}
        </div>
        <button className="pbtn mint" type="submit" disabled={saving}>
          SAVE ACCESS
        </button>
      </form>
      <MsgLine m={m} />
      <div className="scroll">
        <table className="list" style={{ marginTop: 14 }}>
          <thead>
            <tr>
              <th>EMAIL</th>
              <th>ROLE</th>
              <th>GATE / EVENTS</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {d &&
              (d.admins_from_env as string[]).map((e) => (
                <tr key={'env' + e}>
                  <td>{e}</td>
                  <td>ADMIN</td>
                  <td>ALL (MAIN ADMIN)</td>
                  <td></td>
                </tr>
              ))}
            {d &&
              (d.staff as Data[]).map((s) => (
                <tr key={s.email}>
                  <td>{s.email}</td>
                  <td>{String(s.role).toUpperCase()}</td>
                  <td>
                    {s.role === 'admin' ? (
                      'ALL'
                    ) : s.events.length ? (
                      (s.events as string[]).map(title).join(', ')
                    ) : (
                      <span className="tag bad">NOTHING TICKED · NO ACCESS</span>
                    )}
                  </td>
                  <td>
                    <button
                      className="small-btn"
                      type="button"
                      onClick={() => {
                        setEmail(s.email);
                        setRole(s.role);
                        setPicked(new Set(s.events as string[]));
                        emailRef.current?.focus();
                      }}
                    >
                      EDIT
                    </button>{' '}
                    <button className="small-btn danger" type="button" onClick={() => remove(s.email)}>
                      REMOVE
                    </button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------------- Teams ---------------- */
/** Up to this many teams found by a search open their members by themselves. */
const AUTO_OPEN = 3;

function TeamMembers({ members }: { members: Data[] }) {
  return (
    <ul className="tmem">
      {members.map((m) => (
        <li key={m.email}>
          <div>
            <b>{m.name || m.email}</b> {m.captain && <span className="tag">CAPTAIN</span>}
            <span className="hint">{[m.phone, m.college].filter(Boolean).join(' · ')}</span>
          </div>
          <div className="tmem-pass">
            {m.waiting ? (
              <span className="tag wait">NOT ACCEPTED YET</span>
            ) : (
              <>
                {m.passes && <span className="tag ok">✓ {m.passes}</span>}
                {m.review_passes && <span className="tag wait">⏳ {m.review_passes} · UNDER REVIEW</span>}
                {!m.passes && !m.review_passes && <span className="tag">NO PASS YET</span>}
              </>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

function Teams({ on, events }: { on: boolean; events: Data[] }) {
  const [TM, setTM] = useState<Data[]>([]);
  const [TMC, setTMC] = useState<Data>({ approved: 0, review: 0, unpaid: 0 });
  const [showMode, setShowMode] = useState('approved');
  const [q, setQ] = useState('');
  const [csvEvent, setCsvEvent] = useState('');
  // teams whose members were opened or closed by hand
  const [opened, setOpened] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    const r = await call('/api/admin/teams');
    if (!r.ok) return;
    setTM(r.data.teams);
    if (r.data.counts) setTMC(r.data.counts);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the API; state is set after it answers
    if (on) load();
  }, [on, load]);
  useLive(['teams', 'team_people', 'orders', 'payments', 'entries', 'entry_members'], load, undefined, on);

  async function downloadCsv(eventId: string) {
    const t = await token();
    const res = await fetch(
      getConfig().apiBase + '/api/admin/export.csv' + (eventId ? '?event_id=' + encodeURIComponent(eventId) : ''),
      { headers: { Authorization: 'Bearer ' + t } },
    );
    if (!res.ok) return alert('Could not export');
    saveFile(URL.createObjectURL(await res.blob()), 'astranova-' + (eventId || 'all-events') + '.csv');
  }

  const s = q.trim().toLowerCase();
  const list = TM.filter((t) => showMode === 'all' || t.status === showMode)
    // an event chosen: only the teams registered for it
    .filter((t) => !csvEvent || ((t.registered_events as string[]) || []).includes(csvEvent))
    .filter((t) => !s || has(s, [t.name, t.id, t.form_team_id, t.captain, t.captain_phone, t.captain_email]));
  const pager = usePager(list, [showMode, csvEvent, s].join('|'));
  const isOpen = (id: string) => opened[id] ?? (!!s && list.length <= AUTO_OPEN);

  return (
    <div className="box">
      <p className="kicker">{'// TEAMS'}</p>
      <div className="etstats">
        <span className="ok">
          <b>{TMC.approved}</b> APPROVED
        </span>
        <span className="wait">
          <b>{TMC.review}</b> UNDER REVIEW
        </span>
        <span>
          <b>{TMC.unpaid}</b> NOT PAID YET
        </span>
        <span>
          <b>{TM.length}</b> TEAMS IN ALL
        </span>
      </div>
      <div className="row" style={{ margin: '0 0 12px' }}>
        <select style={{ flex: '0 1 220px' }} aria-label="Show teams" value={showMode} onChange={(e) => setShowMode(e.target.value)}>
          <option value="approved">APPROVED TEAMS</option>
          <option value="review">PAYMENT UNDER REVIEW</option>
          <option value="unpaid">NOT PAID YET</option>
          <option value="all">ALL TEAMS</option>
        </select>
        <input
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpened({});
          }}
          placeholder="Search team, Team ID, captain or mobile"
          style={{ flex: '2 1 220px' }}
        />
      </div>
      <div className="row" style={{ margin: '0 0 12px' }}>
        <button className="pbtn" type="button" onClick={() => downloadCsv('')}>
          ⬇ ALL TEAM LISTS (CSV)
        </button>
        <select style={{ flex: '1 1 220px' }} aria-label="Event" value={csvEvent} onChange={(e) => setCsvEvent(e.target.value)}>
          <option value="">ALL EVENTS</option>
          {events.map((e) => (
            <option key={e.id} value={e.id}>
              {e.title}
            </option>
          ))}
        </select>
        <button className="pbtn" type="button" onClick={() => downloadCsv(csvEvent)}>
          ⬇ THIS EVENT
        </button>
      </div>
      <div className="scroll tm-scroll">
        <table className="list">
          <thead>
            <tr>
              <th>#</th>
              <th>TEAM</th>
              <th>CAPTAIN</th>
              <th>PASSES</th>
              <th>MEMBERS</th>
              <th>EVENTS REGISTERED</th>
            </tr>
          </thead>
          <tbody>
            {list.length ? (
              pager.rows.map((t, i) => (
                <Fragment key={t.id}>
                  <tr className={isOpen(t.id) ? 'tm-open' : undefined}>
                    <td>{pager.from + i + 1}</td>
                    <td>
                      <b>{t.name || '(no name yet)'}</b>
                      <br />
                      <span className="hint">
                        {t.form_team_id ? t.form_team_id + ' · ' : ''}
                        {t.id}
                      </span>
                      <br />
                      <button
                        className="small-btn tm-btn"
                        type="button"
                        aria-expanded={isOpen(t.id)}
                        onClick={() => setOpened({ ...opened, [t.id]: !isOpen(t.id) })}
                      >
                        {isOpen(t.id) ? '▼ HIDE MEMBERS' : '▶ SHOW MEMBERS'}
                      </button>
                    </td>
                    <td>
                      {t.captain || '—'}
                      <br />
                      <span className="hint">
                        {t.captain_phone || ''}
                        {t.college ? ' · ' + t.college : ''}
                      </span>
                    </td>
                    <td>
                      {TM_TAG[t.status]}
                      {t.passes && (
                        <>
                          <br />
                          {t.passes}
                        </>
                      )}
                      {t.review_passes && (
                        <>
                          <br />
                          <span className="hint">UNDER REVIEW: {t.review_passes}</span>
                        </>
                      )}
                      {t.approved_at && (
                        <>
                          <br />
                          <span className="hint">APPROVED {dateTime(t.approved_at)}</span>
                        </>
                      )}
                    </td>
                    <td>
                      {t.passes ? (
                        <>
                          {t.paid_people} PAID
                          {t.paid_people !== t.people && (
                            <>
                              {' '}
                              <span className="hint">OF {t.people}</span>
                            </>
                          )}
                        </>
                      ) : (
                        t.people
                      )}
                      {t.waiting ? (
                        <>
                          {' '}
                          <span className="tag wait">{t.waiting} WAITING</span>
                        </>
                      ) : null}
                    </td>
                    <td>
                      {t.events_total ? (
                        <span className={'tag ' + (t.events_planned < t.events_total ? 'wait' : 'ok')}>
                          {t.events_planned} / {t.events_total}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                  {isOpen(t.id) && (
                    <tr>
                      <td colSpan={6}>
                        <TeamMembers members={(t.members as Data[]) || []} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))
            ) : (
              <tr>
                <td colSpan={6} className="hint">
                  {csvEvent ? 'NO TEAM HAS REGISTERED FOR THIS EVENT YET.' : 'NO TEAMS HERE.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager p={pager} label="Teams" />
    </div>
  );
}

