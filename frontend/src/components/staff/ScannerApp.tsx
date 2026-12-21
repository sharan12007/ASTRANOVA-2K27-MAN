'use client';

import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { getUser } from '@/lib/auth';
import { call, type Data } from '@/lib/api';
import { useLive, type LiveMsg } from '@/lib/live';
import { buzz, NO_MSG, storeGet, storeSet, time, upper, type Msg } from '@/lib/ui';
import { MsgLine, SignedAs } from './StaffHeader';

type Who = { code?: string; team_id?: string };
type View = 'loading' | 'signedOut' | 'notStaff' | 'scan';

declare global {
  interface Window {
    jsQR?: (d: Uint8ClampedArray, w: number, h: number) => { data: string } | null;
    BarcodeDetector?: new (o: { formats: string[] }) => { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
  }
}

function loadJsQR(): Promise<void> {
  if (window.jsQR) return Promise.resolve();
  return new Promise((ok, bad) => {
    const s = document.createElement('script');
    s.src = '/js/vendor/jsQR-1.4.0.js';
    s.onload = () => ok();
    s.onerror = bad;
    document.head.appendChild(s);
  });
}

/** Gate and event-desk scanner. The team on screen updates live (another desk, an undo, a payment). */
export function ScannerApp() {
  const [view, setView] = useState<View>('loading');
  const [notStaffMsg, setNotStaffMsg] = useState('Ask the admin to add your Google email as a volunteer or coordinator.');
  const [ME, setME] = useState<Data | null>(null);
  const [opts, setOpts] = useState<[string, string][]>([]);
  const [mode, setMode] = useState('');
  const [camOn, setCamOn] = useState(false);
  const [scanMsg, setScanMsg] = useState<Msg>(NO_MSG);
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Data[] | null>(null);
  const [current, setCurrent] = useState<Who | null>(null);
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState(''); // lookup failed
  const [final, setFinal] = useState(''); // gate done: "✓ LET IN · …" (not replaced by live updates)
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const [resMsg, setResMsg] = useState<Msg>(NO_MSG);
  const [busy, setBusy] = useState('');
  const [justDone, setJustDone] = useState<Set<string>>(new Set());

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanning = useRef(false);
  const detector = useRef<{ detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> } | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const curRef = useRef<Who | null>(null);
  const modeRef = useRef('');
  const finalRef = useRef('');
  useEffect(() => {
    finalRef.current = final;
  }, [final]);

  const modeValue = (v = modeRef.current) => {
    const p = v.split('|');
    return p[0] === 'gate' ? { mode: 'gate', day: p[1] } : { mode: 'event', event_id: p[1], round_no: Number(p[2]) };
  };
  const canJudge = (id: string) => !!((ME?.events as Data[]) || []).find((e) => e.id === id)?.can_judge;

  /* ---------- boot ---------- */
  useEffect(() => {
    (async () => {
      let user = null;
      try {
        user = await getUser();
      } catch {
        /* signed out */
      }
      if (!user) return setView('signedOut');
      const r = await call('/api/staff/me');
      if (r.status === 403) {
        setNotStaffMsg(upper(r.data.error) + '. Ask the admin to add ' + user.email + '.');
        return setView('notStaff');
      }
      if (!r.ok) {
        setNotStaffMsg(upper(r.data.error));
        return setView('notStaff');
      }
      const me = r.data;
      setME(me);
      const o: [string, string][] = [];
      if (me.gate) o.push(['gate|day1', 'GATE · DAY 1 (8 JAN)'], ['gate|day2', 'GATE · DAY 2 (9 JAN)']);
      (me.events as Data[]).forEach((e) =>
        (e.rounds as Data[]).forEach((rd) => {
          if (!rd.online) o.push([`event|${e.id}|${rd.round_no}`, `${e.title} · ${rd.name}`]);
        }),
      );
      if (!o.length) {
        setNotStaffMsg(
          me.events.length
            ? 'Your events have only online rounds (no scanning). Use the RESULTS page.'
            : 'You are on the staff list as ' + String(me.role).toUpperCase() + ', but no gate or event is ticked for you. Ask the admin to tick them.',
        );
        return setView('notStaff');
      }
      setOpts(o);
      const saved = storeGet('astra_scan_mode');
      const m = saved && o.some((x) => x[0] === saved) ? saved : o[0][0];
      modeRef.current = m;
      setMode(m);
      setView('scan');
    })().catch(() => {
      setNotStaffMsg('Something went wrong. Please reload.');
      setView('notStaff');
    });
  }, []);

  /* ---------- lookup ---------- */
  // fresh = a new scan (ticks start from the defaults); otherwise a live update keeps what the desk ticked.
  const lookup = useCallback(async (who: Who, fresh: boolean) => {
    curRef.current = who;
    if (fresh) {
      setCurrent(who);
      setD(null);
      setErr('');
      setFinal('');
      setResMsg(NO_MSG);
    }
    const r = await call('/api/scan/lookup', { method: 'POST', body: { ...who, ...modeValue() } });
    if (curRef.current !== who) return; // another team was scanned meanwhile
    if (!r.ok) {
      if (fresh) {
        buzz(false);
        setErr(upper(r.data.error));
      }
      return;
    }
    const nd = r.data;
    setD(nd);
    setTicks((old) => {
      const next: Record<string, boolean> = {};
      const people: Data[] = nd.mode === 'gate' ? nd.people : nd.pick ? nd.pick.people : [];
      people.forEach((p) => {
        const def = nd.mode === 'gate' ? !p.entered_at && p.paid !== false : !!p.planned;
        next[p.email] = !fresh && p.email in old ? old[p.email] : def;
      });
      return next;
    });
    if (fresh) buzzFor(nd);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function buzzFor(nd: Data) {
    if (nd.mode === 'gate') {
      if (nd.team_scanned_at) return buzz(false);
      return buzz(nd.people.some((p: Data) => !p.entered_at && p.paid !== false));
    }
    if (!nd.in_passes) return buzz(false);
    const p = nd.pick;
    if (p && (!p.enough || !p.locked)) return buzz(!!p.enough);
    if (!nd.entries.length) return buzz(false);
    buzz(nd.entries.some((e: Data) => e.eligible || (e.code === 'played' && justDone.has(e.id))));
  }

  // Another desk checks the same team in, an undo, a payment approved: the team on screen updates.
  useLive(
    null,
    () => {
      const who = curRef.current;
      if (who && !finalRef.current) return lookup(who, false);
    },
    (m: LiveMsg) =>
      !!d && ((m.teams || []).includes(d.team.id) || m.t.some((t) => t === 'event_rounds' || t === 'events' || t === 'staff')),
    view === 'scan' && !!current,
  );

  /* ---------- camera ---------- */
  const stopCam = useCallback(() => {
    scanning.current = false;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCamOn(false);
  }, []);
  useEffect(() => stopCam, [stopCam]);

  async function tick() {
    if (!scanning.current) return;
    const v = videoRef.current;
    let text: string | null = null;
    try {
      if (v && v.readyState >= 2) {
        if (detector.current) {
          const codes = await detector.current.detect(v);
          if (codes[0]) text = codes[0].rawValue;
        } else if (window.jsQR) {
          const c = canvas.current || (canvas.current = document.createElement('canvas'));
          const ctx = c.getContext('2d', { willReadFrequently: true });
          const w = (c.width = Math.min(640, v.videoWidth));
          const h = (c.height = Math.round((v.videoHeight * w) / v.videoWidth));
          if (ctx) {
            ctx.drawImage(v, 0, 0, w, h);
            const hit = window.jsQR(ctx.getImageData(0, 0, w, h).data, w, h);
            if (hit) text = hit.data;
          }
        }
      }
    } catch {
      /* keep trying */
    }
    if (text && text.startsWith('ASTRANOVA27:')) {
      stopCam();
      lookup({ code: text }, true);
      return;
    }
    setTimeout(tick, detector.current ? 150 : 250);
  }

  async function startCam() {
    setScanMsg(NO_MSG);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    } catch {
      return setScanMsg({ text: 'CAMERA BLOCKED. ALLOW CAMERA FOR THIS SITE, OR SEARCH THE TEAM BELOW.', kind: 'err' });
    }
    streamRef.current = stream;
    setCamOn(true);
    const v = videoRef.current;
    if (v) {
      v.srcObject = stream;
      await v.play().catch(() => {});
    }
    if (window.BarcodeDetector) {
      try {
        detector.current = new window.BarcodeDetector({ formats: ['qr_code'] });
      } catch {
        detector.current = null;
      }
    }
    if (!detector.current) await loadJsQR().catch(() => {});
    scanning.current = true;
    tick();
  }

  /* ---------- search fallback ---------- */
  async function search(e: FormEvent) {
    e.preventDefault();
    const s = q.trim();
    if (s.length < 2) return;
    const r = await call('/api/staff/search?q=' + encodeURIComponent(s));
    if (!r.ok) return setScanMsg({ text: upper(r.data.error), kind: 'err' });
    setFound(r.data.teams);
  }

  function reset() {
    curRef.current = null;
    setCurrent(null);
    setD(null);
    setErr('');
    setFinal('');
    setJustDone(new Set());
    setFound(null);
    setQ('');
  }

  /* ---------- actions ---------- */
  const fail = (r: { data: Data }) => {
    buzz(false);
    setResMsg({ text: upper(r.data.error) + (r.data.at ? ' AT ' + time(r.data.at) : ''), kind: 'err' });
  };

  async function gateUndo(inside: Data[]) {
    if (!confirm('Undo the gate scan for the whole team?')) return;
    setBusy('gateUndo');
    for (const p of inside) {
      const r = await call('/api/scan/undo-gate', { method: 'POST', body: { email: p.email, day: d!.day } });
      if (!r.ok) {
        setBusy('');
        return setResMsg({ text: upper(r.data.error), kind: 'err' });
      }
    }
    setBusy('');
    await lookup(current!, true);
  }

  async function letIn() {
    const emails = d!.people.filter((p: Data) => !p.entered_at && p.paid !== false && ticks[p.email]).map((p: Data) => p.email);
    if (!emails.length) return setResMsg({ text: 'TICK WHO IS HERE', kind: 'err' });
    setBusy('gate');
    const r = await call('/api/scan/gate', { method: 'POST', body: { ...current, day: d!.day, emails } });
    setBusy('');
    if (!r.ok) return setResMsg({ text: upper(r.data.error) + (r.data.at ? ' AT ' + time(r.data.at) : ''), kind: 'err' });
    buzz(true);
    setFinal('✓ LET IN · ' + emails.length + ' OF ' + d!.people.length + ' · NEXT TEAM');
  }

  async function createEntry(emails: string[]) {
    setBusy('create');
    const m = modeValue();
    const r = await call('/api/scan/create-entry', {
      method: 'POST',
      body: { ...current, event_id: m.event_id, round_no: m.round_no, emails },
    });
    setBusy('');
    if (!r.ok) return fail(r);
    buzz(true);
    setJustDone((s) => new Set([...s, ...((r.data.entries as string[]) || [])]));
    await lookup(current!, false);
  }

  async function checkIn(entryId: string) {
    setBusy(entryId);
    const m = modeValue();
    const r = await call('/api/scan/event', {
      method: 'POST',
      body: { ...current, event_id: m.event_id, round_no: m.round_no, entry_id: entryId },
    });
    setBusy('');
    if (!r.ok) return fail(r);
    buzz(true);
    setJustDone((s) => new Set([...s, entryId]));
    await lookup(current!, false);
  }

  async function undo(entryId: string) {
    if (!confirm('Undo this check-in?')) return;
    setBusy('undo' + entryId);
    const r = await call('/api/scan/undo-event', { method: 'POST', body: { entry_id: entryId, round_no: modeValue().round_no } });
    setBusy('');
    if (!r.ok) return fail(r);
    buzz(true);
    setJustDone((s) => {
      const n = new Set(s);
      n.delete(entryId);
      return n;
    });
    await lookup(current!, false);
  }

  /* ---------- views ---------- */
  if (view === 'loading')
    return (
      <div className="box">
        <p className="loading">LOADING…</p>
      </div>
    );
  if (view === 'signedOut')
    return (
      <div className="box">
        <p className="kicker">{'// STAFF LOGIN'}</p>
        <h1>Sign in with your Google account</h1>
        <p className="lead">Use the Google account the admin added to the staff list.</p>
        <a className="pbtn mint wide" href="/profile?next=scanner.html">
          ▶ SIGN IN WITH GOOGLE
        </a>
      </div>
    );
  if (view === 'notStaff')
    return (
      <div className="box">
        <p className="kicker">{'// NO ACCESS'}</p>
        <h1>Not on the staff list</h1>
        <p className="lead">{notStaffMsg}</p>
        <SignedAs page="scanner" />
      </div>
    );

  return (
    <div>
      <div className="box">
        <p className="kicker">
          {'// '}
          <span>{ME ? ME.email + ' · ' + String(ME.role).toUpperCase() : ''}</span>
        </p>
        <label>
          I AM SCANNING FOR
          <select
            value={mode}
            onChange={(e) => {
              modeRef.current = e.target.value;
              setMode(e.target.value);
              storeSet('astra_scan_mode', e.target.value);
              reset();
            }}
          >
            {opts.map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="box" hidden={!!current}>
        <div className="cam" hidden={!camOn}>
          <video ref={videoRef} playsInline muted />
          <div className="frame" />
          <p>POINT AT THE TEAM QR</p>
        </div>
        <div className="row">
          {!camOn && (
            <button className="pbtn mint" type="button" onClick={startCam}>
              ▶ SCAN QR
            </button>
          )}
          {camOn && (
            <button className="pbtn ghost" type="button" onClick={stopCam}>
              STOP CAMERA
            </button>
          )}
        </div>
        <form className="inline-form" onSubmit={search} style={{ marginTop: 16 }}>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="no QR? search team, name or email"
            aria-label="Search team"
          />
          <button className="pbtn" type="submit">
            FIND
          </button>
        </form>
        <div className="found">
          {found &&
            (found.length ? (
              found.map((t) => (
                <button key={t.id} className="small-btn" type="button" onClick={() => lookup({ team_id: t.id }, true)}>
                  {t.name} · {t.id}
                </button>
              ))
            ) : (
              <p className="hint">No team found.</p>
            ))}
        </div>
        <MsgLine m={scanMsg} />
      </div>

      {current && (
        <div className="box">
          <div>{renderResult()}</div>
          <div className="row">
            <button
              className="pbtn mint"
              type="button"
              onClick={() => {
                reset();
                startCam();
              }}
            >
              ▶ SCAN NEXT TEAM
            </button>
          </div>
        </div>
      )}
    </div>
  );

  function header() {
    if (!d) return null;
    return (
      <>
        <p className="kicker">{'// ' + d.team.id}</p>
        <h1>{d.team.name || 'TEAM WITHOUT A NAME'}</h1>
        <p className="hint">{(d.team.passes as string[]).join(' + ') || 'NO PASS'}</p>
        <TeamInfo c={d.card} />
      </>
    );
  }

  function renderResult() {
    if (err) return <div className="big-status bad">✗ {err}</div>;
    if (!d) return <p className="loading">CHECKING…</p>;
    const msgLine = <MsgLine m={resMsg} />;

    if (d.mode === 'gate' && final) {
      return (
        <>
          {header()}
          <div className="big-status ok">{final}</div>
        </>
      );
    }

    if (d.mode === 'gate' && d.team_scanned_at) {
      // ONE gate scan per team per day: a second scan of the same team QR is refused.
      const canUndo = ME!.role === 'admin' || (ME!.role === 'coordinator' && ME!.gate);
      const inside = d.people.filter((p: Data) => p.entered_at);
      return (
        <>
          {header()}
          <div className="big-status bad">
            ✗ TEAM ALREADY SCANNED TODAY AT {time(d.team_scanned_at)} · ONE SCAN PER TEAM
          </div>
          <div className="who">
            {d.people.map((p: Data) => (
              <label className="done" key={p.email}>
                <input type="checkbox" disabled checked={!!p.entered_at} readOnly /> {p.name || p.email}
                <small>{p.entered_at ? 'ENTERED ' + time(p.entered_at) : 'NOT LET IN'}</small>
              </label>
            ))}
          </div>
          <p className="hint">
            Scanned by {d.team_scanned_by || 'staff'}.{' '}
            {canUndo ? 'If this was a mistake, UNDO and scan the team again.' : 'Ask a gate coordinator or admin if this is a mistake.'}
          </p>
          {canUndo && (
            <button className="small-btn danger" type="button" disabled={busy === 'gateUndo'} onClick={() => gateUndo(inside)}>
              UNDO TEAM GATE SCAN
            </button>
          )}
          {msgLine}
        </>
      );
    }

    if (d.mode === 'gate') {
      const left = d.people.filter((p: Data) => !p.entered_at && p.paid !== false);
      return (
        <>
          {header()}
          <div className={'big-status ' + (left.length ? 'ok' : 'warn')}>
            {left.length
              ? '✓ VALID TEAM · TICK WHO IS HERE · ONE SCAN PER TEAM'
              : d.people.some((p: Data) => !p.entered_at)
                ? '✗ NOBODY LEFT WHO HAS PAID'
                : 'EVERYONE ALREADY ENTERED TODAY'}
          </div>
          <div className="who">
            {d.people.map((p: Data) =>
              p.entered_at ? (
                <label className="done" key={p.email}>
                  <input type="checkbox" disabled checked readOnly /> {p.name || p.email} · {p.college || ''}
                  <small>
                    ENTERED {time(p.entered_at)}
                    {p.entered_with ? ' WITH ' + p.entered_with : ''}
                  </small>
                </label>
              ) : p.paid === false ? (
                <label className="done" key={p.email}>
                  <input type="checkbox" disabled /> {p.name || p.email} · {p.college || ''}
                  <small>
                    <span className="tag bad">NOT PAID · CANNOT ENTER</span>
                  </small>
                </label>
              ) : (
                <label key={p.email}>
                  <input
                    type="checkbox"
                    value={p.email}
                    checked={!!ticks[p.email]}
                    onChange={(e) => setTicks((t) => ({ ...t, [p.email]: e.target.checked }))}
                  />{' '}
                  {p.name || p.email} · {p.college || ''}
                  <small>{p.role === 'captain' ? 'CAPTAIN' : ''}</small>
                </label>
              ),
            )}
          </div>
          {left.length > 0 && (
            <button className="pbtn mint wide" type="button" disabled={busy === 'gate'} onClick={letIn}>
              ✓ LET IN TICKED PEOPLE
            </button>
          )}
          {msgLine}
        </>
      );
    }

    // event desk
    const title = (
      <p className="section-title">
        {d.event.title} · {d.round.name}
      </p>
    );
    if (!d.in_passes)
      return (
        <>
          {header()}
          {title}
          <div className="big-status bad">✗ NOT IN THIS TEAM’S PASSES</div>
        </>
      );
    const p = d.pick;
    // Round 1: the coordinator picks who plays now (unless a team event is already checked in).
    if (p && (!p.enough || !p.locked)) {
      if (!p.enough)
        return (
          <>
            {header()}
            {title}
            <div className="big-status bad">
              ✗ NOT ENOUGH PAID MEMBERS · {d.event.title} NEEDS AT LEAST {p.min_size} PLAYERS, THIS TEAM HAS {p.team_size} PAID
              {p.unpaid ? ' (' + p.unpaid + ' NOT PAID)' : ''}
            </div>
          </>
        );
      const doneHere = d.entries.filter((e: Data) => e.code === 'played' && justDone.has(e.id)).length;
      const rule = p.solo
        ? `SOLO EVENT · TICK 1 TO ${p.max_entries} PLAYERS · EACH PLAYS ALONE · ONE CHECK-IN PER TEAM`
        : `TICK ${p.min_size === p.max_size ? p.min_size : p.min_size + ' TO ' + p.max_size} PLAYERS (TEAM HAS ${p.team_size}) · ONE CHECK-IN PER TEAM`;
      const anyPlanned = p.people.some((x: Data) => x.planned && !x.checked_in);
      const chosen = p.people.filter((x: Data) => !x.checked_in && x.paid !== false && ticks[x.email]).map((x: Data) => x.email);
      const n = chosen.length;
      const valid = p.solo ? n >= 1 && n <= p.max_entries : n >= p.min_size && n <= p.max_size;
      return (
        <>
          {header()}
          {title}
          {doneHere > 0 && <div className="big-status ok">✓ CHECKED IN · {d.round.name}</div>}
          <div className="big-status warn">WHO IS PLAYING? · {rule}</div>
          <div className="who">
            {p.people.map((x: Data) =>
              x.checked_in ? (
                <label className="done" key={x.email}>
                  <input type="checkbox" disabled checked readOnly /> {x.name}
                  <small>CHECKED IN{justDone.size ? ' NOW' : ''}</small>
                </label>
              ) : x.paid === false ? (
                <label className="done" key={x.email}>
                  <input type="checkbox" disabled /> {x.name}
                  <small>
                    <span className="tag bad">NOT PAID · CANNOT PLAY</span>
                  </small>
                </label>
              ) : (
                <label key={x.email}>
                  <input
                    type="checkbox"
                    value={x.email}
                    checked={!!ticks[x.email]}
                    onChange={(e) => setTicks((t) => ({ ...t, [x.email]: e.target.checked }))}
                  />{' '}
                  {x.name}
                  <small>
                    {x.planned ? 'PLANNED' : ''}
                    {x.at_gate === false ? ' · NOT AT GATE' : ''}
                  </small>
                </label>
              ),
            )}
          </div>
          <p className="hint">
            TICKED {n} · NEED {p.solo ? '1–' + p.max_entries : p.min_size === p.max_size ? p.min_size : p.min_size + '–' + p.max_size}
          </p>
          <button
            className="pbtn mint wide"
            type="button"
            disabled={!valid || busy === 'create'}
            onClick={() => (valid ? createEntry(chosen) : setResMsg({ text: rule, kind: 'err' }))}
          >
            ✓ CHECK IN TICKED PLAYERS
          </button>
          {anyPlanned || !d.entries.length ? null : (
            <p className="hint">Planned players are ticked. Untick anyone absent and tick who is playing instead.</p>
          )}
          {d.entries
            .filter((e: Data) => e.code === 'played')
            .map((e: Data) =>
              canJudge(d.event.id) ? (
                <Fragment key={e.id}>
                  <button className="small-btn danger" type="button" disabled={busy === 'undo' + e.id} onClick={() => undo(e.id)}>
                    UNDO {(e.members as Data[]).map((mm) => mm.name).join(' + ')}
                  </button>{' '}
                </Fragment>
              ) : null,
            )}
          {msgLine}
        </>
      );
    }
    if (!d.entries.length)
      return (
        <>
          {header()}
          {title}
          <div className="big-status bad">
            ✗ NO ENTRY FOR THIS EVENT{d.round.round_no > 1 ? ' · THIS TEAM DID NOT PLAY ROUND 1' : ''}
          </div>
        </>
      );
    const done = (e: Data) => e.code === 'played' && justDone.has(e.id);
    return (
      <>
        {header()}
        {title}
        {p && p.locked && (
          <p className="hint">One check-in per team. To change the players, UNDO the check-in first, then tick who is playing.</p>
        )}
        {d.entries.some(done) && <div className="big-status ok">✓ CHECKED IN · {d.round.name}</div>}
        {d.entries.map((e: Data) => (
          <div className={'entry ' + (e.eligible || done(e) ? 'ok' : 'bad')} key={e.id}>
            <h4>
              {d.entries.length > 1 ? 'ENTRY ' + e.label + ' · ' : ''}
              {e.eligible
                ? '✓ CAN PLAY'
                : done(e)
                  ? '✓ CHECKED IN NOW' + (e.at ? ' · ' + time(e.at) : '')
                  : '✗ ' + upper(e.reason) + (e.at ? ' AT ' + time(e.at) : '')}
            </h4>
            <div className="names">
              {(e.members as Data[]).map((mm, i) => (
                <Fragment key={mm.email || i}>
                  {i > 0 && ' · '}
                  {mm.name}
                  {mm.at_gate === false && (
                    <>
                      {' '}
                      <span className="tag wait">NOT AT GATE</span>
                    </>
                  )}
                </Fragment>
              ))}
            </div>
            {e.warning && (
              <p className="warnbar" style={{ margin: 0 }}>
                ⚠ {e.warning}
              </p>
            )}
            {e.eligible && (
              <button className="pbtn mint" type="button" disabled={busy === e.id} onClick={() => checkIn(e.id)}>
                ✓ CHECK IN
              </button>
            )}
            {e.code === 'played' && canJudge(d.event.id) && (
              <button className="small-btn danger" type="button" disabled={busy === 'undo' + e.id} onClick={() => undo(e.id)}>
                UNDO CHECK-IN
              </button>
            )}
          </div>
        ))}
        {msgLine}
      </>
    );
  }
}

/** Everything about the team for the scanned pass: its people and, per event, who plays. */
function TeamInfo({ c }: { c: Data | null | undefined }) {
  if (!c) return null;
  const evs: Data[] = (c.passes as Data[]).flatMap((p) => (p.events as Data[]).map((ev) => ({ ...ev, pass: p.title })));
  return (
    <details className="teaminfo" open={!!c.scanned_pass}>
      <summary>
        TEAM INFO{c.scanned_pass ? ' · QR OF ' + c.scanned_pass : ''} · {c.people.length} {c.people.length === 1 ? 'PERSON' : 'PEOPLE'}
      </summary>
      <ul className="hint">
        {(c.people as Data[]).map((p, i) => (
          <li key={i}>
            {p.name}
            {p.role === 'captain' ? ' ★ CAPTAIN' : ''}
            {p.college ? ' · ' + p.college : ''}
            {p.paid === false ? ' · NOT PAID' : ''}
            {p.individual_passes?.length ? ' · ' + (p.individual_passes as string[]).join(' + ') : ''}
          </li>
        ))}
      </ul>
      {evs.length ? (
        evs.map((ev, i) => (
          <p className="ti-ev" key={i}>
            <b>{ev.title}</b>
            {c.passes.length > 1 && (
              <>
                {' '}
                <small>{ev.pass}</small>
              </>
            )}
            <br />
            {ev.entries.length ? (
              (ev.entries as Data[]).map((e, j) => (
                <Fragment key={j}>
                  {j > 0 && <br />}
                  {(ev.entries.length > 1 ? 'ENTRY ' + e.label + ': ' : '') + (e.players as string[]).join(' + ')}
                </Fragment>
              ))
            ) : (
              <span className="hint">NOT REGISTERED</span>
            )}
          </p>
        ))
      ) : (
        <p className="hint">NO APPROVED PASS</p>
      )}
    </details>
  );
}
