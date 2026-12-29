'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { getUser, signIn, signOut } from '@/lib/auth';
import { SITE_ORIGIN } from '@/lib/config';
import { byPlace, called, clock, halfPrice, inRound, KIND, LEVEL, ROUND_NAME, saleLeft, serverNow, useNow, useRace, type Car, type Card, type Gate, type Me, type Question, type Race, type RaceState } from '@/lib/speedway';
import { boxPos } from '@/engine/speedway/circuit';
import { worldOf, WORLDS } from '@/engine/speedway/worlds';
import type { Mood, Picture, World } from '@/engine/speedway/world';
import { AmpMap, Bouncy, CARD, CardFace, carState, Countdown, feedText, No, ordinal, Pits, Roll, Sale, Tower } from './bits';

type Send = ReturnType<typeof useRace>['send'];
interface Shout { id: number; word: string; sub: string; kind: 'yes' | 'no' | 'hit' | 'win' }

const uiVars = (world: number) => {
  const [panel, ink, acc, on, acc2] = WORLDS[world].ui;
  return { '--panel': panel, '--ink': ink, '--acc': acc, '--on': on, '--acc2': acc2, '--sky': WORLDS[world].sky[1] } as CSSProperties;
};

/* ---------- the 3D track ---------- */

/** How the 3D picture is drawn: the page chooses, or the player. */
function usePicture() {
  const [picture, set] = useState<Picture>(() => {
    try { const v = localStorage.getItem('astra_ss_picture'); return v === 'full' || v === 'smooth' ? v : 'auto'; } catch { return 'auto'; }
  });
  return [picture, (v: Picture) => { set(v); try { localStorage.setItem('astra_ss_picture', v); } catch { /* private mode */ } }] as const;
}

export function useWorld(world: number, scene: Parameters<World['set']>[0]) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const api = useRef<World | null>(null);
  const [flat, setFlat] = useState(false);
  const [gen, setGen] = useState(0); // a lost picture is built again, on a new canvas
  const [picture, setPicture] = usePicture();
  const latest = useRef({ world, ...scene });
  const key = JSON.stringify({ world, ...scene });
  useEffect(() => {
    latest.current = JSON.parse(key);
    api.current?.set(latest.current);
  }, [key]);
  useEffect(() => {
    let off = false;
    // loaded after the page works, so a slow connection can already read and answer
    import('@/engine/speedway/world').then(({ createWorld, machine }) => {
      if (off || !canvas.current) return;
      const manual = !!(window as { ssManual?: boolean }).ssManual;
      const kind = machine();
      if (kind === 'none' || gen > 2) return setFlat(true);
      setFlat(false);
      // without a graphics driver the picture stands still and changes only with the race, so typing stays quick
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || (kind === 'soft' && picture !== 'full' && !manual);
      api.current = createWorld(canvas.current, { calm, clock: serverNow, manual, picture: gen > 1 ? 'smooth' : picture, weak: kind !== 'good' && !manual, lost: () => !off && setGen((g) => g + 1) });
      (window as { ssWorld?: World }).ssWorld = api.current;
      api.current.set(latest.current);
      place();
    }).catch(() => setFlat(true)); // no WebGL: the painted sky stays
    // the car drives in the free part of the screen
    const place = () => {
      const el = document.querySelector('[data-stage]');
      const r = el?.getBoundingClientRect();
      if (!r || !api.current) return;
      // on a phone the car has its own window in the page; it stands at 0.66 of the height by itself
      const lift = innerWidth < 1100 ? 2 * (0.66 - (r.top + r.height * 0.6) / innerHeight) : el!.className === 'stage' ? 0.14 : 0;
      api.current.focus(((r.left + r.width / 2) / innerWidth) * 2 - 1, Math.max(0, Math.min(1.6, lift)));
    };
    const ro = new ResizeObserver(place);
    ro.observe(document.documentElement);
    window.addEventListener('scroll', place, { passive: true });
    const iv = setInterval(place, 1200);
    return () => {
      off = true;
      ro.disconnect();
      window.removeEventListener('scroll', place);
      clearInterval(iv);
      api.current?.destroy();
      api.current = null;
    };
  }, [gen, picture]);
  return { canvas, api, flat, canvasKey: `${gen}${picture}`, picture, setPicture };
}

/* ---------- the page ---------- */

export function RaceApp() {
  const { s, send } = useRace();
  if (s.view === 'in' && s.race) return <Track s={s} send={send} />;
  return <Door s={s} />;
}

const STEPS: { t: string; done: (g: Gate | null, signed: boolean) => boolean }[] = [
  { t: 'Sign in with Google', done: (_, signed) => signed },
  { t: 'Hold a Tech Pass', done: (g) => g?.pass === 'approved' },
  { t: 'Register for Syntax Speedway', done: (g) => !!g?.registered },
];

/** The cars of a round as the 3D track wants them: the racing ones in order, and every pit box. */
export const onTrack = (race: Race, cars: Car[]) => ({
  race: { status: race.status, starts: race.starts, paused: race.paused },
  cars: cars.filter((c) => inRound(race, c)).sort(byPlace).map((c, i) => ({
    no: c.no, box: c.box, here: c.here, name: c.name, place: i + 1, cleared: c.cleared, fin: c.fin, pit: c.pit, frozen: c.frozen, rev: c.rev, oil: c.oil, slip: c.slip, run: c.run,
  })),
  pits: cars.filter((c) => called(race, c)).map((c) => ({ box: c.box, no: c.no, name: c.name, here: c.here })),
});

/** Five cars out for a drive behind the entry page. */
const demoRace = (at: number) => ({
  race: { status: 'running', starts: at, paused: 0 },
  cars: [[27, 330], [8, 350], [14, 312], [3, 372], [11, 296]].map(([no, d]) => ({
    no, box: no, here: true, cleared: 0, fin: 0, pit: 0, frozen: 0, name: '', place: 0, rev: 0, oil: false, run: [d - boxPos(no), at, 0] as [number, number, number],
  })),
});

/** Before the race: what is still missing, one button for the next step. */
function Door({ s }: { s: RaceState }) {
  const [err, setErr] = useState('');
  const [w, setW] = useState(0);
  useEffect(() => {
    const iv = setInterval(() => setW((x) => (x + 1) % WORLDS.length), 7000);
    return () => clearInterval(iv);
  }, []);
  const [demo] = useState(() => demoRace(Date.now()));
  const { canvas, flat, canvasKey } = useWorld(w, { mood: 'idle', no: 27, ...demo });
  const signed = s.view !== 'signed-out';
  const g = s.gate;
  const [email, setEmail] = useState('');
  useEffect(() => {
    let off = false;
    getUser().then((u) => { if (!off) setEmail((s.view === 'gate' && u?.email) || ''); });
    return () => { off = true; };
  }, [s.view]);
  const next = STEPS.findIndex((x) => !x.done(g, signed));
  const review = g?.pass === 'review';
  return (
    <div className={'ss ss-door' + (flat ? ' flat' : '')} style={uiVars(w)}>
      <canvas key={canvasKey} ref={canvas} className="ss-canvas" aria-hidden="true" />
      <main className="door">
        <p className="ss-by"><a href={SITE_ORIGIN}>ASTRANOVA 2K27</a></p>
        <Bouncy as="h1" text="SYNTAX SPEEDWAY" className="logo" />
        <div className="door-view" data-stage aria-hidden="true" />
        <section className="door-panel">
          {s.view === 'loading' && <p className="door-line">Warming up the engines…</p>}
          {s.view === 'error' && <p className="door-line" role="alert">{sentence(s.error)} Trying again by itself.</p>}
          {(s.view === 'signed-out' || s.view === 'gate') && (
            <>
              <p className="door-line">{g?.closed ? (next < 0 ? 'Your car is ready. The race opens on Friday 8 January.' : 'The race opens on Friday 8 January. Three things put your car on the grid.') : review && next === 1 ? 'Your Tech Pass payment is being checked. This page opens by itself once it is approved.' : 'Three things put your car on the grid.'}</p>
              <ol className="door-steps">
                {STEPS.map((x, i) => {
                  const ok = x.done(g, signed);
                  return (
                    <li key={x.t} className={ok ? 'ok' : i === next ? 'next' : ''}>
                      <span className="tick" aria-hidden="true">{ok ? '✓' : i === 1 && review ? '…' : i + 1}</span>
                      {x.t}
                      <small>{ok ? 'Done' : i === 1 && review ? 'Being checked' : i === next ? 'Do this now' : ''}</small>
                    </li>
                  );
                })}
              </ol>
              {next === 0 && (
                <button className="ss-go" type="button" onClick={() => signIn('speedway.html').catch(() => setErr('Sign-in did not open. Please try again.'))}>
                  Sign in with Google
                </button>
              )}
              {next === 1 && !review && <a className="ss-go" href="/passes">Get the Tech Pass</a>}
              {next === 2 && <a className="ss-go" href="/team?step=events">Pick who races</a>}
              {next === 2 && g?.team && <p className="door-note">Your captain picks the players of {g.team} on the team page. If your team is registered but you are not in the line-up, ask your captain.</p>}
              {next === -1 && <a className="ss-go" href={SITE_ORIGIN}>Go to ASTRANOVA 2K27</a>}
              {email && <p className="door-note">Signed in as {email}. <button type="button" onClick={() => signOut().catch(() => {})}>Use another account</button></p>}
              {err && <p className="door-note" role="alert">{err}</p>}
            </>
          )}
        </section>
        <p className="door-credit">Car: <a href="https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept" target="_blank" rel="noreferrer">Car Concept</a> by Eric Chadwick, © Darmstadt Graphics Group GmbH, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>, simplified and recoloured</p>
      </main>
    </div>
  );
}

const sentence = (t: unknown) => {
  const x = String(t || 'something went wrong, please try again');
  return x[0].toUpperCase() + x.slice(1) + (/[.!?]$/.test(x) ? '' : '.');
};

function Track({ s, send }: { s: RaceState; send: Send }) {
  const race = s.race!;
  const me = s.me;
  const car = s.cars.find((c) => c.no === me?.no) || null;
  const now = useNow(250);
  const running = race.status === 'running' && now >= race.starts && now < race.ends;
  const lights = race.status === 'running' && now < race.starts + 1500;
  const mineIn = !!car && !!me?.in_round && car.here;
  const order = useMemo(() => s.cars.filter((c) => inRound(race, c)).sort(byPlace), [s.cars, race]);
  const place = car ? order.findIndex((c) => c.no === car.no) + 1 : 0;
  const seat = mineIn ? car : order[0] || null; // from the stands you ride with the leader
  const world = !seat || race.status === 'lobby' || race.status === 'closed' ? 0 : worldOf(seat.cleared, race.checkpoints);

  const mood: Mood = !seat || !running ? (seat?.fin && race.status !== 'lobby' && race.status !== 'closed' ? 'finish' : 'idle')
    : seat.fin ? 'finish' : seat.frozen > now ? 'frozen' : Math.max(seat.pit, seat.slip) > now ? 'pit' : 'race';
  const road = useMemo(() => onTrack(race, s.cars), [race, s.cars]);
  const { canvas, api, flat, canvasKey, picture, setPicture } = useWorld(world, {
    mood, no: seat?.no || 0, oil: !!seat?.oil, reverse: !!seat && seat.rev > now, double: !!me?.dbl && seat === car, ...road,
  });

  /* ---- big moments ---- */
  const [shout, setShout] = useState<Shout | null>(null);
  const say = useCallback((x: Omit<Shout, 'id'>, ms = 2600) => {
    const id = Date.now() + Math.random();
    setShout({ ...x, id });
    setTimeout(() => setShout((p) => (p?.id === id ? null : p)), ms);
  }, []);
  const seen = useRef<{ heat: number; cleared: number; lost: number; pit: number; feed: number } | null>(null);
  const names = useMemo(() => new Map(s.cars.map((c) => [c.no, c.name])), [s.cars]);
  useEffect(() => {
    if (!car) return;
    const lastFeed = s.feed.length ? s.feed[s.feed.length - 1].id : 0;
    const old = seen.current;
    seen.current = { heat: race.heat, cleared: car.cleared, lost: car.lost, pit: car.pit, feed: lastFeed };
    if (!old || old.heat !== race.heat) return;
    if (car.lost > old.lost) {
      api.current?.spin();
      say({ word: 'BAD LUCK', sub: car.fin ? `${ordinal(car.fin)} across the line, no bonus` : `The gamble is lost. Checkpoint ${car.cleared + 1} is next`, kind: 'no' }, 2600);
      return;
    }
    if (car.cleared > old.cleared) {
      api.current?.surge();
      const f = [...s.feed].reverse().find((x) => x.no === car.no && (x.kind === 'clear' || x.kind === 'finish'));
      const w = worldOf(car.cleared - 1, race.checkpoints);
      say({
        word: WORLDS[w].shout, kind: car.fin ? 'win' : 'yes',
        sub: car.fin ? `${ordinal(car.fin)} across the line${f?.bonus ? `, +${f.bonus} bonus` : ''}` : `Checkpoint ${car.cleared} cleared${f?.points ? `, +${f.points}` : ''}`,
      }, car.fin ? 4200 : 2800);
      return;
    }
    if (car.pit > old.pit && car.pit > serverNow()) {
      api.current?.spin();
      if (innerWidth < 1100) window.scrollTo({ top: 0, behavior: 'smooth' }); // on a phone the road is above the answer box
      say({ word: 'PULL OVER', sub: `Wrong answer: the patrol takes you to the pit shop for ${Math.ceil((car.pit - serverNow()) / 1000)} seconds`, kind: 'no' }, 1900);
      return;
    }
    if (s.feed.some((x) => x.id > old.feed && x.kind === 'sale') && !car.fin) {
      say({ word: 'FLASH SALE', sub: 'Every card at half price for 2 minutes', kind: 'win' }, 3200);
      return;
    }
    const attack = s.feed.filter((x) => x.id > old.feed && x.kind === 'card' && x.target === car.no).pop();
    const mineHit = s.feed.filter((x) => x.id > old.feed && x.kind === 'card' && x.no === car.no && x.target).pop();
    if (attack) say({ word: attack.effect === 'hit' ? CARD[attack.card!].name.toUpperCase() : attack.effect === 'blocked' ? 'BLOCKED' : 'BOUNCED', sub: feedText(attack, (n) => names.get(n!) || 'A team'), kind: 'hit' }, attack.card === 'oil' && attack.effect === 'hit' ? 1300 : 2600); // the slide itself is worth seeing
    else if (mineHit) say({ word: mineHit.effect === 'hit' ? 'DIRECT HIT' : mineHit.effect === 'blocked' ? 'BLOCKED' : 'BOUNCED', sub: feedText(mineHit, (n) => names.get(n!) || 'A team'), kind: 'yes' }, 2200);
  }, [car, race.heat, race.round, race.checkpoints, s.feed, names, say, api]);

  // what a road at the Crossroads took, told to every teammate
  const [paid, setPaid] = useState('');
  const before = useRef<{ at: string; road: string; coins: number } | null>(null);
  const coins = me?.coins ?? 0, at = `${race.heat}/${car?.cleared}`, taken = me?.cross ? `${me.cross.clue ? 'Clue' : ''}/${me.cross.road ?? ''}`.replace(/^\/$/, '') : '';
  useEffect(() => {
    const old = before.current;
    before.current = { at, road: taken, coins };
    if (!old || old.at !== at) return setPaid('');
    if (old.road === taken || !taken) return;
    const name = taken.endsWith('/gamble') ? 'Gamble' : taken.endsWith('/detour') ? 'Detour' : 'Clue';
    setPaid(old.coins > coins ? `${name}: ${old.coins - coins} coins paid.` : '');
  }, [at, taken, coins]);

  const [tab, setTab] = useState<'race' | 'scores'>('race');
  const question = me?.question && running && mineIn ? me.question : null;

  return (
    <div className={'ss ss-track m-' + mood + (car?.oil ? ' oiled' : '') + (flat ? ' flat' : '') + ' t-' + tab} style={uiVars(world)}>
      <canvas key={canvasKey} ref={canvas} className="ss-canvas" aria-hidden="true" />
      <div className="frost" aria-hidden="true" />
      {car && car.slip > now && <Splat key={car.slip} />}

      <header className="hud">
        <div className="hud-me">
          {car ? <No no={car.no} /> : null}
          <div>
            <b>{car ? car.name : 'Race marshal'}</b>
            <span>{race.status === 'closed' ? 'Syntax Speedway' : ROUND_NAME[race.round]}{race.rehearsal ? ' · rehearsal' : ''}</span>
          </div>
        </div>
        <HudClock race={race} now={now} />
        {car && (
          <div className="hud-score">
            <div><span>Place</span><b>{place && race.status !== 'lobby' && race.status !== 'closed' && now >= race.starts ? 'P' + place : '–'}</b></div>
            <div><span>Points</span><b><Roll value={car.score} /></b></div>
            {me && <div className="coins"><span>Coins</span><b><Roll value={me.coins} /></b></div>}
          </div>
        )}
      </header>
      <Sale race={race} now={now} />

      <nav className="tabs" aria-label="Page">
        <button type="button" aria-pressed={tab === 'race'} onClick={() => setTab('race')}>Race</button>
        <button type="button" aria-pressed={tab === 'scores'} onClick={() => setTab('scores')}>Live scores</button>
      </nav>

      <main className="desk">
        {question ? (
          <Ticket key={question.id} q={question} race={race} car={car!} me={me!} paid={paid} now={now} send={send} />
        ) : (
          <Notice race={race} car={car} me={me} now={now} place={place} cars={s.cars} send={send} admin={!!s.gate?.admin} />
        )}
      </main>

      <section className="stage" data-stage>
        <p className="place-name">{car && running ? <><span>{car.fin ? 'Finished' : `Checkpoint ${car.cleared + 1} of ${race.checkpoints}`}</span>{WORLDS[world].name}</> : null}</p>
        {race.status === 'running' && now >= race.starts && <Speedo api={api} />}
      </section>
      {me && mineIn && running && <Hand me={me} race={race} car={car!} cars={order} send={send} />}

      <aside className="side">
        <AmpMap race={race} cars={s.cars} me={car?.no} />
        <div className="scores">
          <h2>Live scores <span className={s.live ? 'on' : ''}>{s.live ? 'live' : 'reconnecting'}</span></h2>
          <div className="scroll"><Tower race={race} cars={s.cars} me={car?.no} /></div>
        </div>
        <label className="picture">Picture
          <select value={picture} onChange={(e) => setPicture(e.target.value as Picture)}>
            <option value="auto">Automatic</option>
            <option value="smooth">Smooth, for slow laptops</option>
            <option value="full">Full</option>
          </select>
        </label>
      </aside>

      <Ticker feed={s.feed} names={names} />
      {lights && <Countdown starts={race.starts} />}
      {shout && (
        <div className={'shout ' + shout.kind} key={shout.id} role="status">
          <Bouncy text={shout.word} />
          <p>{shout.sub}</p>
        </div>
      )}
    </div>
  );
}

/** Oil on the windscreen for the first seconds of a slide. */
const Splat = () => (
  <svg className="splat" viewBox="0 0 100 60" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    {[[40, 3, 4], [56, 1, 5], [47, 11, 2], [66, 9, 2.6], [36, 14, 1.4], [42, 57, 3.4], [66, 55, 4.4], [72, 24, 1.6], [37, 34, 1.8], [60, 49, 1.6]].map(([x, y, r], i) => (
      <g key={i} style={{ '--i': i } as CSSProperties}>
        <g className="b"><circle cx={x} cy={y} r={r} /><circle cx={x - r * 0.8} cy={y + r * 0.4} r={r * 0.6} /><circle cx={x + r * 0.9} cy={y + r * 0.2} r={r * 0.55} /><circle cx={x + r * 1.7} cy={y - r * 0.7} r={r * 0.22} /><circle cx={x - r * 1.6} cy={y - r * 0.6} r={r * 0.18} /></g>
        <rect x={x - r * 0.16} y={y} width={r * 0.32} height={r * 2.6} rx={r * 0.16} />
      </g>
    ))}
  </svg>
);

/** Reads the 3D car a few times a second, without re-rendering the page. */
function Speedo({ api }: { api: { current: World | null } }) {
  const el = useRef<HTMLElement>(null);
  useEffect(() => {
    const iv = setInterval(() => { if (el.current) el.current.textContent = String(Math.round(api.current?.kmh() ?? 0)); }, 120);
    return () => clearInterval(iv);
  }, [api]);
  return <p className="speedo" aria-hidden="true"><b ref={el}>0</b> km/h</p>;
}

function HudClock({ race, now }: { race: Race; now: number }) {
  if (!now) return <div className="hud-clock" />;
  const paused = race.status === 'paused';
  const left = paused ? race.ends - race.paused : race.ends - now;
  const text = race.status === 'running' && now < race.starts ? clock((race.ends - race.starts)) : race.status === 'running' || paused ? clock(left) : race.status === 'finished' ? '0:00' : clock(race.minutes * 60000);
  return (
    <div className={'hud-clock' + (left < 60000 && race.status === 'running' ? ' last' : '')} role="timer" aria-label="Time left">
      {text}
      {paused && <span>Paused</span>}
    </div>
  );
}

function Ticker({ feed, names }: { feed: RaceState['feed']; names: Map<number, string> }) {
  const last = feed.slice(-3).reverse();
  return (
    <div className="ticker" aria-live="off">
      {last.map((f) => <p key={f.id}>{f.no ? <No no={f.no} /> : null}{feedText(f, (n) => names.get(n!) || 'A team')}</p>)}
    </div>
  );
}

/* ---------- the question ---------- */

function Code({ q }: { q: Question }) {
  const [lang, setLang] = useState<'c' | 'py'>('py');
  useEffect(() => {
    const v = localStorage.getItem('astra_ss_lang');
    if (v === 'c' || v === 'py') setTimeout(() => setLang(v), 0);
  }, []);
  const pick = (v: 'c' | 'py') => {
    setLang(v);
    try { localStorage.setItem('astra_ss_lang', v); } catch { /* private mode */ }
  };
  const both = q.c && q.py;
  if (!q.c && !q.py) return null;
  return (
    <div className={'code' + (both ? ' both l-' + lang : '')}>
      {both && (
        <div className="lang" role="group" aria-label="Language">
          <button type="button" aria-pressed={lang === 'py'} onClick={() => pick('py')}>Python</button>
          <button type="button" aria-pressed={lang === 'c'} onClick={() => pick('c')}>C</button>
        </div>
      )}
      <div className="snips">
        {q.py && <Snippet cls="py" label="Python" text={q.py} />}
        {q.c && <Snippet cls="c" label="C" text={q.c} />}
      </div>
    </div>
  );
}
const Snippet = ({ cls, label, text }: { cls: string; label: string; text: string }) => (
  <figure className={'snip ' + cls}>
    <figcaption>{label}</figcaption>
    <pre tabIndex={0}>{text.split('\n').map((l, i) => <code key={i}>{paint(l, cls)}{'\n'}</code>)}</pre>
  </figure>
);
const WORDS = /(\/\/.*$|#(?!include).*$|"[^"]*"|\b(?:int|for|while|if|else|return|def|in|range|print|printf|continue|break|global|char|void)\b|\b\d+\b)/g;
function paint(line: string, lang: string) {
  return line.split(WORDS).map((p, i) => {
    if (i % 2 === 0) return p;
    if (lang === 'c' && p[0] === '#') return p;
    return <span key={i} className={/^(\/\/|#)/.test(p) ? 'k-note' : p[0] === '"' ? 'k-text' : /^\d/.test(p) ? 'k-num' : 'k-word'}>{p}</span>;
  });
}

/** A picture is shown as an image, so nothing inside it can run. */
function Figure({ text }: { text: string }) {
  if (!text) return null;
  if (!text.startsWith('<svg')) return <div className="code"><figure className="snip"><pre tabIndex={0}>{text}</pre></figure></div>;
  const alt = /<title>([^<]*)<\/title>/.exec(text)?.[1] || 'Picture for this question';
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="figure" src={'data:image/svg+xml,' + encodeURIComponent(text)} alt={alt} draggable={false} />;
}

function Ticket({ q, race, car, me, paid, now, send }: { q: Question; race: Race; car: Car; me: Me; paid: string; now: number; send: Send }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const until = Math.max(car.pit, car.frozen, car.slip);
  const held = until > now;
  const frozen = car.frozen > now;
  const reason = frozen ? 'Your car is frozen' : car.pit > now ? (car.oil ? 'Pit stop on oil' : 'Pit stop') : 'You slid off on oil';
  // the longest wait seen since this hold began, so the ring empties from full
  const [total, setTotal] = useState(1);
  const longest = held ? Math.max(total, until - now) : 1;
  if (longest !== total) setTotal(longest);
  useEffect(() => {
    if (!held && matchMedia('(pointer: fine)').matches) input.current?.focus({ preventScroll: true });
  }, [held]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || held || !text.trim()) return;
    setBusy(true);
    setNote('');
    const r = await send('answer', { question: q.id, heat: race.heat, answer: text });
    setBusy(false);
    if (!r.ok) return setNote(sentence(r.data.error));
    if (!r.data.ok) {
      setText('');
      setNote(r.data.lost ? `Not it. Double cost you ${r.data.lost} points.` : 'Not it. Look again while you wait.');
    }
  }
  return (
    <section className="ticket">
      <p className="kind">{KIND[q.kind]}<span className={'lv l' + q.level}>{LEVEL[q.level]}{`, ${(race.points[q.level - 1] * (me.dbl ? 2 : 1)) / (me.cross?.road ? 2 : 1)} points`}</span>{me.cross?.road === 'detour' && <b>Detour</b>}{me.dbl && <b>Double is on</b>}{me.half && <b>No coins for this one</b>}</p>
      {q.title && <h1>{q.title}</h1>}
      {paid && <p className="paid" role="status">{paid} You have {me.coins} now.</p>}
      <p className="prompt">{q.prompt}</p>
      <Figure text={q.figure} />
      <Code q={q} />
      {me.cross?.clue && !me.cross.road && <p className="clue"><b>Clue</b> {me.cross.clue}</p>}
      {me.cross?.choices ? <><Gamble q={q} race={race} choices={me.cross.choices} held={held} send={send} />{held && <p className="clue" role="status"><b>{reason}</b> {clock(until - now)}</p>}</> : <form onSubmit={submit} className={held ? 'held' + (frozen ? ' ice' : '') : ''}>
        <label htmlFor="ss-answer">Your answer</label>
        <div className="line">
          <input id="ss-answer" ref={input} value={text} onChange={(e) => setText(e.target.value)} maxLength={200} disabled={held}
            autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder={held ? '' : 'Type it here'} />
          <button type="submit" disabled={busy || held || !text.trim()}>{busy ? 'Checking' : 'Submit'}</button>
          {held && (
            <div className="hold" role="status" style={{ '--p': (until - now) / longest } as CSSProperties}>
              <b>{clock(until - now)}</b>
              <span>{reason}</span>
            </div>
          )}
        </div>
        <p className="note" role="status">{note}{held && !me.played && `${note ? ' ' : ''}A Reverse card gets you out at once.`}</p>
      </form>}
      {me.cross && !me.cross.choices && <Crossroads q={q} race={race} me={me} cross={me.cross} held={held} now={now} send={send} />}
    </section>
  );
}

/** For a team that is stuck: three roads, each with its price. Nothing is taken before the button. */
function Crossroads({ q, race, me, cross, held, now, send }: { q: Question; race: Race; me: Me; cross: NonNullable<Me['cross']>; held: boolean; now: number; send: Send }) {
  const [road, setRoad] = useState<'clue' | 'detour' | 'gamble' | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const take = useRef<HTMLDivElement>(null);
  useEffect(() => { if (road) take.current?.scrollIntoView({ block: 'nearest' }); }, [road]);
  const wait = cross.at - now;
  const half = (race.points[q.level - 1] / 2) * (me.dbl ? 2 : 1);
  const last = q.slot === race.checkpoints;
  if (wait > 0) return <div className="cross wait"><p>Stuck? The Crossroads opens in <b>{clock(wait)}</b></p></div>;

  const poor = (cost: number) => (me.coins < cost ? `Costs ${cost}, you have ${me.coins}` : '');
  const bet = Math.min(race.road.gamble, me.coins); // too few coins: it takes what there is, so there is always a way on
  const secs = race.road.pit / 1000;
  const roads = [
    !cross.road && cross.has_clue && !cross.clue && {
      id: 'clue' as const, name: 'Clue', cost: race.road.clue, price: `${race.road.clue} coins`, no: poor(race.road.clue),
      does: `A hint for this question. It keeps its full worth: ${half * 2} points.`, act: `Pay ${race.road.clue} coins for the clue`,
    },
    !cross.road && {
      id: 'detour' as const, name: 'Detour', cost: race.road.detour, price: `${race.road.detour} coins`, no: !cross.detours ? 'No detours left' : !cross.has_detour ? 'Closed here' : poor(race.road.detour),
      does: `An easy question on something else, for ${half} points and ${race.points[q.level - 1] / 2} coins. This one is gone, you can only gamble on it. ${cross.detours} left in this lap.`, act: `Pay ${race.road.detour} coins for the detour`,
    },
    {
      id: 'gamble' as const, name: 'Gamble', cost: bet, price: bet === race.road.gamble ? `${bet} coins` : bet ? `Your last ${bet} coins` : 'Free: you have 0', no: '',
      does: `Four answers${cross.road ? ' to the question you left' : ''}, one try. Right: ${half} points. Wrong: 0 points, ${secs} seconds in the pit, and the question is lost.`, act: bet ? `Pay ${bet} coins for four answers` : 'Show me four answers',
    },
  ].filter((x) => !!x);
  const chosen = roads.find((x) => x.id === road && !x.no);
  async function go() {
    if (!chosen) return;
    setBusy(true);
    setNote('');
    const r = await send('road', { question: q.id, heat: race.heat, go: chosen.id });
    setBusy(false);
    setRoad(null);
    if (!r.ok) setNote(sentence(r.data.error));
  }
  return (
    <div className="cross">
      <h2>{cross.road ? 'Still stuck?' : 'The Crossroads'}</h2>
      <p>You have <b>{me.coins} coins</b>. You pay when you press the button below your choice.</p>
      <div className="roads" role="radiogroup" aria-label="Choose a road">
        {roads.map((x) => (
          <button key={x.id} type="button" role="radio" className={'r-' + x.id} aria-checked={chosen === x} disabled={!!x.no || held || busy} onClick={() => setRoad(x.id)}>
            <b>{x.name}</b><span>{x.no || x.price}</span>
          </button>
        ))}
      </div>
      {chosen && !held && (
        <div className="take" ref={take}>
          <p>{chosen.does}{last && chosen.id !== 'clue' ? ' There is no finish bonus on this road.' : ''} <b>{chosen.cost ? `You will have ${me.coins - chosen.cost} coins left.` : 'It costs you nothing.'}</b></p>
          <button type="button" disabled={busy} onClick={go}>{chosen.act}</button>
        </div>
      )}
      {note && <p role="alert">{note}</p>}
    </div>
  );
}

/** The Gamble: four answers, one try. */
function Gamble({ q, race, choices, held, send }: { q: Question; race: Race; choices: string[]; held: boolean; send: Send }) {
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  async function go() {
    setBusy(true);
    const r = await send('road', { question: q.id, heat: race.heat, pick });
    setBusy(false);
    if (!r.ok) setNote(sentence(r.data.error));
  }
  return (
    <div className="gamble">
      <h2>One of these is right. You have one try.</h2>
      <div role="radiogroup" aria-label="Four answers">
        {choices.map((c) => <button key={c} type="button" role="radio" aria-checked={pick === c} disabled={held || busy} onClick={() => setPick(c)}>{c}</button>)}
      </div>
      <button type="button" className="ss-go" disabled={!pick || held || busy} onClick={go}>{pick ? 'This is our answer' : 'Pick one'}</button>
      {note && <p role="alert">{note}</p>}
    </div>
  );
}

/* ---------- power cards: the shop, the hand and the choice of a target ---------- */

/** A panel over the page: Escape, the × and a tap beside it close it. */
function Panel({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const el = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = el.current; d?.showModal(); return () => d?.close(); }, []);
  return (
    <dialog ref={el} className="panel" aria-label={title} onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="panel-in">
        <header><h2>{title}</h2><button type="button" className="x" aria-label="Close" onClick={close}>×</button></header>
        {children}
      </div>
    </dialog>
  );
}

/** The seven cards with their prices. A card that cannot be bought says why. */
function Shelf({ me, sale = false, note, rising = false, buy }: { me: Me; sale?: boolean; /** say what the next one costs */ rising?: boolean; /** what to know before buying */ note?: (c: Card) => string; buy: (c: Card, price: number) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const full = me.hand.length >= 2;
  return (
    <ul className="shelf">
      {(Object.keys(CARD) as Card[]).map((c) => {
        const price = sale ? halfPrice(me.prices[c]) : me.prices[c], short = price - me.coins;
        return (
          <li key={c} className={full || short > 0 ? 'no' : ''}>
            <CardFace card={c} price={price} next={rising ? me.prices[c] + 5 : undefined} />
            {note?.(c) && <small className="note">{note(c)}</small>}
            <button type="button" disabled={busy || full || short > 0} aria-label={`Buy ${CARD[c].name} for ${price} coins`}
              onClick={async () => { setBusy(true); await buy(c, price); setBusy(false); }}>
              {full ? 'Hand full' : short > 0 ? `${short} more needed` : price ? 'Buy' : 'Take it'}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Why this card cannot hit that car now, and when that ends (0 = nobody knows). */
function blocked(card: Card, c: Car, me: Me, now: number): [string, number] {
  if (c.fin) return ['Finished', 0];
  const waits: [string, number][] = [];
  if (me.last_target === c.no && me.again > now) waits.push(['You hit them last time. Again in', me.again]);
  if (card === 'freeze' && c.thaw > now) waits.push([c.frozen > now ? 'Frozen now. Again in' : 'Safe from Freeze for', c.thaw]);
  if (card === 'steal' && c.loot > now) waits.push(['Safe from Steal for', c.loot]);
  const w = waits.sort((a, b) => b[1] - a[1])[0];
  if (w) return [`${w[0]} ${clock(w[1] - now)}`, w[1]];
  if (card === 'oil' && c.oil && c.rev <= now) return ['Already on oil', 0];
  if (card === 'steal' && c.bare && c.rev <= now) return ['No card and no coins', 0];
  return ['', 0];
}

/** An attack with nobody to hit: says so, and when the first rival can be hit again. */
function nobody(card: Card, me: Me, car: Car, cars: Car[], now: number): string {
  if (!CARD[card].attack) return '';
  const all = cars.filter((c) => c.no !== car.no).map((c) => blocked(card, c, me, now));
  if (all.some(([why]) => !why)) return '';
  const next = Math.min(...all.map(([, t]) => t || Infinity));
  return next < Infinity ? `Nobody to hit for ${clock(next - now)}` : all.length ? 'Nobody to hit right now' : 'No rival is on the road';
}

/** Every team of the race. Nothing is chosen until you choose it, and nothing happens before the button. */
function Targets({ card, me, car, cars, now, busy, hit }: { card: Card; me: Me; car: Car; cars: Car[]; now: number; busy: boolean; hit: (no: number) => void }) {
  const [no, setNo] = useState(0);
  const [find, setFind] = useState('');
  const rows = cars.map((c, i) => ({ c, place: i + 1 })).filter(({ c }) => c.no !== car.no).sort((a, b) => a.c.no - b.c.no); // by car number: the list must not move under a finger
  const cannot = (c: Car) => blocked(card, c, me, now)[0];
  const shown = rows.filter(({ c }) => !find.trim() || c.name.toLowerCase().includes(find.trim().toLowerCase()) || String(c.no) === find.trim());
  const picked = rows.find(({ c }) => c.no === no && !cannot(c))?.c;
  const verb = { freeze: 'Freeze', oil: 'Oil', steal: 'Steal from' }[card as string];
  return (
    <>
      {rows.length > 12 && <input className="find" type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a team by name or number" aria-label="Find a team" />}
      <div className="targets" role="radiogroup" aria-label="Team to hit">
        {nobody(card, me, car, cars, now) && <p className="why" role="status">{nobody(card, me, car, cars, now)}. Your card stays in your hand.</p>}
        {shown.map(({ c, place }) => (
          <button key={c.no} type="button" role="radio" aria-checked={picked === c} disabled={!!cannot(c)} onClick={() => setNo(c.no)}>
            <No no={c.no} />
            <span><b>{c.name}</b><small>{cannot(c) || [carState(c, now)[1], `P${place}`, `${c.score} points`, c.cards ? `${c.cards} card${c.cards > 1 ? 's' : ''}` : 'no cards'].filter(Boolean).join(', ')}</small></span>
          </button>
        ))}
        {!shown.length && <p>{rows.length ? 'No team has that name.' : 'No rival is on the road.'}</p>}
      </div>
      <button type="button" className="ss-go" disabled={!picked || busy} onClick={() => picked && hit(picked.no)}>{picked ? `${verb} ${picked.name}` : 'Choose a team'}</button>
    </>
  );
}

function Hand({ me, race, car, cars, send }: { me: Me; race: Race; car: Car; cars: Car[]; send: Send }) {
  const [open, setOpen] = useState<Card | 'shop' | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const now = useNow(500);
  const card = open && open !== 'shop' && me.hand.includes(open) ? open : null;
  const sale = saleLeft(race, now);
  if (car.fin) return null;

  const why = (c: Card): string => {
    if (c === 'shield') return 'Shield works by itself: keep it in your hand.';
    if (me.played) return `You played a card on this checkpoint. Clear checkpoint ${car.cleared + 1}, then you can play again.`;
    if (c === 'boost' && car.cleared >= race.checkpoints - 1) return 'Boost cannot be used on the last checkpoint.';
    if (c === 'boost' && me.boosted) return 'No Boost right after a Boost. Answer this one first.';
    if (CARD[c].attack && me.hand.includes('shield')) return 'You cannot attack while you hold a Shield. Throw it away, or keep it and wait.';
    if (c === 'oil' && me.coins < 5) return `Oil Slick costs 5 coins when you play it, and you have ${me.coins}.`;
    return '';
  };
  async function go(body: unknown, then: Card | null = null) {
    setBusy(true);
    setNote('');
    const r = await send('card', body);
    setBusy(false);
    if (!r.ok) return setNote(sentence(r.data.error));
    setOpen(then);
  }
  // the same in a few words, on the card itself: a dim card always says why
  const tag = (c: Card): string => {
    if (c === 'shield') return 'Works by itself';
    if (me.played) return `After checkpoint ${car.cleared + 1}`;
    if (c === 'boost' && why(c)) return me.boosted ? 'After this answer' : 'Not on the last';
    if (CARD[c].attack && me.hand.includes('shield')) return 'Not with a Shield';
    return why(c) ? '5 coins needed' : nobody(c, me, car, cars, now);
  };
  const show = (x: Card | 'shop' | null) => { setNote(''); setOpen(x); };
  const said = note && <p className="hand-note" role="alert">{note}</p>;
  return (
    <div className="hand">
      <div className="fan">
        {me.hand.map((c, i) => (
          <button key={c + i} type="button" className={tag(c) && c !== 'shield' ? 'dim' : ''} onClick={() => show(c)} aria-haspopup="dialog">
            <CardFace card={c} />
            {tag(c) && <span className="when">{tag(c)}</span>}
          </button>
        ))}
      </div>
      <button type="button" className={'shop-open' + (sale ? ' sale' : '')} onClick={() => show('shop')} aria-haspopup="dialog">Card shop <b>{sale ? `Half price ${clock(sale)}` : `${me.coins} coins`}</b></button>
      {open === 'shop' && (
        <Panel title="Card shop" close={() => show(null)}>
          <p>You pay with coins, your points stay. You have <b>{me.coins} coins</b>.{sale > 0 && <> <b>Half price for {clock(sale)}.</b></>} You can hold 2 cards. Each time you buy the same card again in this lap, it costs 5 coins more.</p>
          {said}
          <Shelf me={me} sale={sale > 0} rising note={(c) => nobody(c, me, car, cars, now)} buy={(c, price) => go({ do: 'buy', card: c, price, seen: me.hand }, c)} />
        </Panel>
      )}
      {card && (
        <Panel key={card} title={CARD[card].attack && !why(card) ? `${CARD[card].name}: who do you hit?` : CARD[card].name} close={() => show(null)}>
          <p>{CARD[card].does}</p>
          <p className="minus"><b>Disadvantage</b> {CARD[card].cost}.</p>
          {said}
          {why(card) ? <p className="why">{why(card)}</p> : CARD[card].attack
            ? <Targets card={card} me={me} car={car} cars={cars} now={now} busy={busy} hit={(no) => go({ do: 'play', card, target: no })} />
            : <button type="button" className="ss-go" disabled={busy} onClick={() => go({ do: 'play', card, question: me.question?.id })}>Play {CARD[card].name}</button>}
          <div className="under">
            <button type="button" className="drop" onClick={() => show(null)}>Keep it for later</button>
            <button type="button" className="drop" disabled={busy} onClick={() => go({ do: 'drop', card, seen: me.hand })}>Throw it away</button>
          </div>
        </Panel>
      )}
    </div>
  );
}

/* ---------- between laps ---------- */

function Notice({ race, car, me, now, place, cars, send, admin }: { race: Race; car: Car | null; me: Me | null; now: number; place: number; cars: Car[]; send: Send; admin: boolean }) {
  let head = '', body = '';
  if (race.status === 'closed') { head = 'The track is not open yet'; body = 'Stay on this page. Your car rolls into its pit box when the organisers open it.'; }
  else if (car?.dq) { head = 'Your car is out'; body = 'Please talk to the organisers.'; }
  else if (car && race.round === 2 && !me?.in_round) { head = 'You are in the stands'; body = 'The Grand Final cars are racing. Follow them on the live scores.'; }
  else if (race.status === 'lobby') { head = race.round === 1 ? 'In the pits' : 'You made the Grand Final'; body = `${race.checkpoints} checkpoints, ${race.minutes} minutes. All cars start together after 3, 2, 1, and the first question appears at GO.${race.round === 2 ? ' The best of the Qualifying Lap stand in front.' : ''}`; if (!car) head = ROUND_NAME[race.round]; }
  else if (race.status === 'paused') { head = 'Race paused'; body = 'Every clock has stopped. Your question comes back when the race goes on.'; }
  else if (race.status === 'running' && now < race.starts) return null; // the countdown has the screen
  else if (race.status === 'running' && car?.fin) { head = `You finished ${ordinal(car.fin).toLowerCase()}`; body = 'Your race is done and nobody can touch you now. Watch the rest come home.'; }
  else if (race.status === 'finished') {
    if (race.round === 2) { head = place === 1 ? 'You won Syntax Speedway' : car ? `You finished P${place}` : 'Chequered flag'; body = 'The organisers confirm the prizes.'; }
    else if (!race.cut) { head = car ? `Provisional P${place}` : 'Chequered flag'; body = 'The organisers are choosing the Grand Final cars.'; }
    else if (car?.q) { head = 'You are in the Grand Final'; body = `You take ${car.score} points and ${me?.coins ?? 0} coins with you.`; }
    else { head = car ? 'Your race ends here' : 'The Grand Final cars are chosen'; body = car ? `You placed P${place}. Stay for the final, it is live here.` : ''; }
  } else { head = 'The race is on'; body = 'Follow every car on the live scores.'; }
  return (
    <section className={`ticket notice${race.status === 'running' && car?.fin ? ' after' : ''}`}>
      <h1>{head}</h1>
      <p className="prompt">{body}</p>
      {(race.status === 'lobby' || race.status === 'closed') && <Pits race={race} cars={cars} me={car?.no} />}
      {race.status === 'finished' && race.round === 2 && <Podium race={race} cars={cars} />}
      {race.shop && me?.shop && car && <PitShop me={me} send={send} />}
      {race.shop && car?.q && !me?.shop && <p className="prompt">Your Pit Shop card is in your hand for the final.</p>}
      {race.status === 'lobby' && car && me?.in_round && <Rules race={race} coins={me.coins} />}
      {!car && <p className="staff-links"><a href="/speedway-board">Big screen</a>{admin && <a href="/speedway-control">Race control</a>}</p>}
    </section>
  );
}

const Rules = ({ race, coins }: { race: Race; coins: number }) => (
  <ul className="rules">
    <li><b>Right answer</b> {race.points[0]}, {race.points[1]} or {race.points[2]} points for easy, medium and hard, and as many coins.</li>
    <li><b>Wrong answer</b> 30 seconds in the pit.</li>
    <li><b>Stuck?</b> After {race.road.wait / 1000} seconds the Crossroads opens. A clue or a detour costs {race.road.clue} coins, a gamble {race.road.gamble}.</li>
    <li><b>Card shop</b> Cards cost {race.prices.boost} coins, and 5 more each time you buy the same one again. You have {coins} to start. Hold two, play one between checkpoints.</li>
    <li><b>Flash sales</b> Twice in a lap, every card at half price for 2 minutes.</li>
    <li><b>Attacks</b> You choose the team you hit. A hit brings 10 points; if a Shield stops it, that team gets 10, with Reverse 5. Every card has a disadvantage: it is written on the card.</li>
    <li><b>First three home</b> +{race.bonus[0]}, +{race.bonus[1]} and +{race.bonus[2]} points. Coins do not count.</li>
  </ul>
);

export function Podium({ race, cars }: { race: Race; cars: Car[] }) {
  const top = cars.filter((c) => inRound(race, c)).sort(byPlace).slice(0, 3);
  return (
    <ol className="podium">
      {[1, 0, 2].filter((i) => top[i]).map((i) => (
        <li key={top[i].no} className={'p' + (i + 1)}><No no={top[i].no} /><b>{top[i].name}</b><span>{top[i].score}</span></li>
      ))}
    </ol>
  );
}

function PitShop({ me, send }: { me: Me; send: Send }) {
  const [note, setNote] = useState('');
  return (
    <div className="shop">
      <h2>Pit Shop</h2>
      <p>Buy one card for the final. You have <b>{me.coins} coins</b>.</p>
      <Shelf me={me} buy={async (c, price) => { const r = await send('card', { do: 'buy', card: c, price, seen: me.hand }); setNote(r.ok ? '' : sentence(r.data.error)); }} />
      {note && <p role="alert">{note}</p>}
    </div>
  );
}
