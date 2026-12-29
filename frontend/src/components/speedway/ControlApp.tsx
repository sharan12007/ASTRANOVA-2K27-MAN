'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { getUser, signIn } from '@/lib/auth';
import { call, keepStaffSignedIn, type Data } from '@/lib/api';
import { CHECKPOINTS } from '@/engine/speedway/worlds';
import { byPlace, called, clock, inRound, KIND, LEVEL, ROUND_NAME, serverNow, useNow, useRace, type Car, type Race } from '@/lib/speedway';
import { carState, No } from './bits';

interface Q { id: string; round_no: number; slot: number | null; level: number; kind: string; title: string; prompt: string; figure: string; code_c: string; code_py: string; answers: string[]; exact: boolean; sample: boolean; clue: string; wrong: string[]; detour: boolean }
const PLACES = Array.from({ length: CHECKPOINTS }, (_, i) => <option key={i} value={i + 1}>Checkpoint {i + 1}</option>);

interface Try { id: number; at: number; no: number; cp: number; ok: boolean; text: string; by: string }
interface Control { race: Race; cars: Car[]; questions: Q[]; tries: Try[]; watching: number; /** pages open now, by car */ screens: Record<number, number>; entered: number; /** the team test: only `testers` can race */ test: boolean; testers: { id: string; name: string; emails: string[] }[]; cut_size: number; sales: { at: number; end: number; on: boolean }[]; coins: Record<number, number> }

/** Race control: open and start the laps, choose the final, settle disputes, write the questions. */
export function ControlApp() {
  const { s } = useRace();
  const [d, setD] = useState<Control | null>(null);
  const [no, setNo] = useState<'' | 'signed-out' | 'admins'>('');
  const [me, setMe] = useState('');
  const [msg, setMsg] = useState<{ text: string; bad?: boolean }>({ text: '' });
  const [ask, setAsk] = useState<{ text: string; path: 'control' | 'questions'; body: Data; away: number[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'race' | 'questions'>('race');
  const now = useNow(500);

  const load = useCallback(async () => {
    const user = await getUser();
    if (!user) return setNo('signed-out');
    const r = await call<Data>('/api/speedway/control');
    if (r.ok) { setD(r.data as Control); setNo(''); }
    else if (r.status === 403 || r.status === 401) { setD(null); setMe(user.email || ''); setNo(r.status === 401 ? 'signed-out' : 'admins'); }
    else setMsg({ text: String(r.data.error), bad: true });
  }, []);
  useEffect(() => { const t = setTimeout(load, 0); const stop = keepStaffSignedIn(); return () => { clearTimeout(t); stop(); }; }, [load]);
  // each change of the race brings the newest answers and scores
  const last = useRef(0);
  useEffect(() => {
    if (!s.race) return;
    const t = setTimeout(() => { last.current = Date.now(); load(); }, Date.now() - last.current > 1500 ? 0 : 1500);
    return () => clearTimeout(t);
  }, [s.race, s.cars, load]);

  async function post(path: 'control' | 'questions', body: Data, done?: string) {
    setBusy(true);
    setAsk(null);
    const r = await call<Data>('/api/speedway/' + path, { method: 'POST', body });
    setBusy(false);
    if (r.ok) { setD(r.data as Control); setMsg({ text: done || 'Done.' }); return true; }
    const text = String(r.data.error);
    if (r.data.confirm) setAsk({ text: text[0].toUpperCase() + text.slice(1) + '.', path, body, away: (r.data.away as number[]) || [] });
    else setMsg({ text: text[0].toUpperCase() + text.slice(1) + '.', bad: true });
    return false;
  }
  const act = (action: string, x: Data = {}, done?: string) => post('control', { action, ...x }, done);

  if (no) {
    return (
      <div className="rc rc-no">
        <h1>Race control</h1>
        {no === 'signed-out' ? <p>Admins only. Sign in with an admin account.</p> : <p><b>Admins only.</b> {me ? `${me} is not an admin address.` : 'This is not an admin address.'}</p>}
        <button className="go" type="button" onClick={() => signIn('speedway-control.html')}>{no === 'signed-out' ? 'Sign in with Google' : 'Use another account'}</button>
      </div>
    );
  }
  if (!d) return <div className="rc rc-no"><h1>Race control</h1><p>{msg.text || 'Loading the race…'}</p></div>;

  const race = d.race;
  const running = race.status === 'running';
  const left = race.status === 'paused' ? race.ends - race.paused : race.ends - (now || serverNow());
  const samples = d.questions.filter((q) => q.slot && !q.detour && q.sample && q.round_no > 0).length;
  return (
    <div className="rc">
      <header>
        <div>
          <h1>Race control</h1>
          <p>{race.status === 'closed' ? 'Track closed' : `${ROUND_NAME[race.round]}: ${{ lobby: 'in the pits', running: now < race.starts ? 'countdown' : 'racing', paused: 'paused', finished: 'finished' }[race.status]}`}{race.rehearsal ? ' (rehearsal)' : ''}</p>
        </div>
        <div className="rc-clock" role="timer">{running && now < race.starts ? 'GO in ' + Math.ceil((race.starts - now) / 1000) : running || race.status === 'paused' ? clock(Math.min(left, race.minutes * 60000 + 3.6e6)) : '–:––'}</div>
        <dl>
          <div><dt>{d.test ? 'Test teams' : 'Registered'}</dt><dd>{d.entered}</dd></div>
          <div><dt>In the pits</dt><dd>{d.cars.filter((c) => inRound(race, c)).length}</dd></div>
          <div><dt>Screens open</dt><dd>{d.watching}</dd></div>
        </dl>
        <nav>
          <button type="button" aria-pressed={tab === 'race'} onClick={() => setTab('race')}>Race</button>
          <button type="button" aria-pressed={tab === 'questions'} onClick={() => setTab('questions')}>Questions</button>
          <a href="/speedway-board" target="_blank" rel="noreferrer">Big screen</a>
        </nav>
      </header>
      {d.test && <p className="rc-warn">Team test: only the test teams can race. Registered teams see that the race opens on 8 January.</p>}
      {samples > 0 && <p className="rc-warn">{samples} of the {CHECKPOINTS * 2} race questions are still samples. Their answers are public, so write your own before the event.</p>}
      {ask && (
        <div className="rc-ask" role="alertdialog" aria-label="Please confirm">
          <div>
            <p>{ask.text}</p>
            {ask.away.length > 0 && <><ul className="rc-away">{d.cars.filter((c) => ask.away.includes(c.no)).map((c) => <li key={c.no}><No no={c.no} />{c.name}</li>)}</ul><p className="small">They can still join later. The clock does not wait for them.</p></>}
          </div>
          <button type="button" className="go" onClick={() => post(ask.path, { ...ask.body, sure: true, rehearsal: true, without: true }, ask.path === 'questions' ? 'The questions are loaded.' : undefined)}>{ask.path === 'questions' ? 'Replace them' : ask.body.action === 'start' ? (ask.away.length ? 'Start without them' : 'Start a rehearsal') : 'Erase and open'}</button>
          <button type="button" onClick={() => setAsk(null)}>Cancel</button>
        </div>
      )}
      {msg.text && <p className={'rc-msg' + (msg.bad ? ' bad' : '')} role="status">{msg.text}</p>}
      {tab === 'race' ? <RaceTab d={d} act={act} busy={busy} now={now} /> : <Questions d={d} post={post} busy={busy} />}
    </div>
  );
}

type Act = (action: string, x?: Data, done?: string) => Promise<boolean>;

function RaceTab({ d, act, busy, now }: { d: Control; act: Act; busy: boolean; now: number }) {
  const { race } = d;
  const [mins, setMins] = useState('');
  const [count, setCount] = useState('');
  const [open, setOpen] = useState(0);
  const [pts, setPts] = useState('');
  const [reset, setReset] = useState('');
  const cars = useMemo(() => [...d.cars].sort((a, b) => Number(inRound(race, b)) - Number(inRound(race, a)) || byPlace(a, b)), [d.cars, race]);
  const going = race.status === 'running' || race.status === 'paused';
  const counting = race.status === 'running' && now < race.starts;
  const field = d.cars.filter((c) => called(race, c));
  const missing = field.filter((c) => !c.here);
  const ready = field.length > 0 && !missing.length;
  const next = d.sales.find((x) => !x.on && x.at > now);
  const btn = (label: string, a: string, x?: Data, main = false) => (
    <button type="button" className={main ? 'go' : ''} disabled={busy} onClick={() => act(a, x)}>{label}</button>
  );
  return (
    <div className="rc-race">
      <TestTeams key={d.testers.map((t) => t.id).join()} d={d} act={act} busy={busy || going} />
      <section className="rc-now">
        <h2>Next step</h2>
        {!going && race.status !== 'lobby' && !(race.round === 1 && race.status === 'finished') && race.round !== 2 && (
          <div className="rc-row">
            {btn('Open practice lap', 'open', { round: 0 }, race.status === 'closed')}
            {btn('Open Qualifying Lap', 'open', { round: 1 }, race.status === 'finished')}
          </div>
        )}
        {race.status === 'lobby' && (
          <div className="rc-row">
            <button type="button" className={'go rc-start' + (ready ? '' : ' early')} disabled={busy || missing.length === field.length} onClick={() => act('start', { minutes: Number(mins) || race.minutes }, 'The countdown is on every screen.')}>Start {ROUND_NAME[race.round]}</button>
            <p className="rc-count"><b>{field.length - missing.length} of {field.length} teams are here.</b> {!field.length ? 'No team can race yet.' : ready ? 'Everyone is in the pits.' : 'Best to wait for the rest.'}</p>
            <label>Minutes<input inputMode="numeric" value={mins} placeholder={String(race.minutes)} onChange={(e) => setMins(e.target.value.replace(/\D/g, ''))} /></label>
          </div>
        )}
        {race.status === 'lobby' && field.length > 0 && (
          <ul className="rc-pits">
            {[...field].sort((a, b) => Number(a.here) - Number(b.here) || a.box - b.box).map((c) => (
              <li key={c.no} className={c.here ? 'in' : ''}><No no={c.no} /><span>{c.name}</span><i>{!c.here ? 'Not here yet' : d.screens[c.no] ? 'In the pits' : 'Page closed now'}</i></li>
            ))}
          </ul>
        )}
        {counting && <div className="rc-row">{btn('Stop the countdown', 'hold')}</div>}
        {going && !counting && (
          <div className="rc-row">
            {race.status === 'running' ? btn('Pause', 'pause', undefined, true) : btn('Resume', 'resume', undefined, true)}
            {btn('+5 min', 'extend', { minutes: 5 })}
            {btn('−5 min', 'extend', { minutes: -5 })}
            {btn('End lap now', 'end')}
          </div>
        )}
        {race.status === 'running' && !counting && race.round > 0 && (
          <div className="rc-row sales">
            {race.sale > now ? btn(`End the flash sale (${clock(race.sale - now)})`, 'sale', { on: false }) : btn('Start a flash sale now', 'sale', { on: true })}
            <p>{next ? `The next one starts by itself in ${clock(next.at - now)}. Teams do not see this.` : 'No other sale is planned.'}</p>
          </div>
        )}
        {race.round === 1 && race.status === 'finished' && (
          <div className="rc-row">
            <label>Cars in the final<input inputMode="numeric" value={count} placeholder={String(d.cut_size)} onChange={(e) => setCount(e.target.value.replace(/\D/g, ''))} /></label>
            <button type="button" className={race.cut ? '' : 'go'} disabled={busy} onClick={() => act('cut', { count: Number(count) || d.cut_size }, 'The Grand Final cars are chosen. The Pit Shop is open.')}>{race.cut ? 'Choose again' : 'Choose the final'}</button>
            {race.cut && <button type="button" className="go" disabled={busy} onClick={() => act('open', { round: 2 })}>Open Grand Final</button>}
          </div>
        )}
        {race.cut && !going && !(race.round === 2 && race.status === 'finished') && (
          <div className="rc-row">{btn(race.shop ? 'Close the Pit Shop' : 'Open the Pit Shop', 'shop', { open: !race.shop })}</div>
        )}
        {race.round === 2 && race.status === 'finished' && <p>The race is over. Mark the winners on the <a href="/results">results page</a>.</p>}
        <details>
          <summary>Clear everything after a rehearsal</summary>
          <div className="rc-row">
            <label>Type RESET<input value={reset} onChange={(e) => setReset(e.target.value)} /></label>
            <button type="button" className="danger" disabled={busy || reset !== 'RESET' || going} onClick={() => act('reset', { sure: reset }, 'The track is empty again.').then(() => setReset(''))}>Clear cars and scores</button>
          </div>
        </details>
      </section>

      <section className="rc-cars">
        <h2>Cars</h2>
        <table>
          <thead><tr><th>Place</th><th>Car</th><th>Checkpoint</th><th>Cards</th><th>Points</th><th>Coins</th><th><span className="sr">Actions</span></th></tr></thead>
          <tbody>
            {cars.map((c, i) => {
              const st = carState(c, now)[1];
              return [
                <tr key={c.no} className={inRound(race, c) ? '' : 'off'}>
                  <td>{inRound(race, c) ? i + 1 : '–'}</td>
                  <td><span className="who"><No no={c.no} /><span>{c.name}{st ? <i>{st}</i> : null}</span></span></td>
                  <td>{c.fin ? 'Finished' : c.cleared + ' of ' + race.checkpoints}</td>
                  <td>{c.cards}</td>
                  <td><b>{c.score}</b></td>
                  <td>{d.coins[c.no]}</td>
                  <td><button type="button" aria-expanded={open === c.no} onClick={() => setOpen(open === c.no ? 0 : c.no)}>Judge</button></td>
                </tr>,
                open === c.no && (
                  <tr key={c.no + 'x'} className="more"><td colSpan={7}>
                    <div className="rc-row">
                      <label>Points or coins<input inputMode="numeric" value={pts} placeholder="+10 or -5" onChange={(e) => setPts(e.target.value)} /></label>
                      <button type="button" disabled={busy || !Number(pts)} onClick={() => act('car', { no: c.no, do: 'points', points: Number(pts) }).then((ok) => ok && setPts(''))}>Change score</button>
                      <button type="button" disabled={busy || !Number(pts)} onClick={() => act('car', { no: c.no, do: 'coins', points: Number(pts) }).then((ok) => ok && setPts(''))}>Change coins</button>
                      {btn('Accept checkpoint', 'car', { no: c.no, do: 'clear' })}
                      {btn('End pit or freeze', 'car', { no: c.no, do: 'release' })}
                      <button type="button" className="danger" disabled={busy} onClick={() => act('car', { no: c.no, do: 'dq' })}>{c.dq ? 'Bring back' : 'Disqualify'}</button>
                    </div>
                  </td></tr>
                ),
              ];
            })}
          </tbody>
        </table>
        {!cars.length && <p>Cars appear here when a round is opened.</p>}
      </section>

      <section className="rc-tries">
        <h2>Latest answers</h2>
        <ul>
          {d.tries.map((t) => (
            <li key={t.id} className={t.ok ? 'ok' : ''} title={t.by}><No no={t.no} /><span>Checkpoint {t.cp}</span><code>{t.text}</code><b>{t.ok ? 'Right' : 'Wrong'}</b></li>
          ))}
        </ul>
        {!d.tries.length && <p>Every answer of this lap shows here, for disputes.</p>}
      </section>
    </div>
  );
}

/** Who may race in the team test, and the switch to the real race. */
function TestTeams({ d, act, busy }: { d: Control; act: Act; busy: boolean }) {
  const [text, setText] = useState(() => d.testers.map((t) => t.name + ': ' + t.emails.join(', ')).join('\n'));
  const [sure, setSure] = useState('');
  const word = d.test ? 'OPEN' : 'TEST';
  const save = () => act('testers', {
    teams: text.split('\n').filter((l) => l.trim()).map((l) => {
      const i = l.indexOf(':');
      return { name: i < 0 ? l : l.slice(0, i), emails: i < 0 ? [] : l.slice(i + 1).split(/[\s,;]+/) };
    }),
  }, 'Saved. These teams can sign in and enter now.');
  const flip = (
    <div className="rc-row">
      <label>Type {word}<input value={sure} onChange={(e) => setSure(e.target.value)} /></label>
      <button type="button" className="danger" disabled={busy || sure !== word} onClick={() => act('test', { on: !d.test, sure }, d.test ? 'The race is open to the registered teams.' : 'Only test teams can enter now.').then(() => setSure(''))}>{d.test ? 'End the test and open the race' : 'Back to a team test'}</button>
    </div>
  );
  if (!d.test) return <section className="rc-now"><details><summary>Back to a team test</summary><p className="small">Clears every car and score, and registered teams have to wait outside again.</p>{flip}</details></section>;
  return (
    <section className="rc-now">
      <h2>Test teams</h2>
      <label className="rc-teams">One team on each line: its name, a colon, then 1 to 4 Google addresses
        <textarea rows={4} spellCheck={false} value={text} placeholder={'Red Racers: asha@gmail.com, ravi@gmail.com\nBlue Bolts: meena@gmail.com'} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="rc-row"><button type="button" className="go" disabled={busy} onClick={save}>Save the test teams</button></div>
      <p className="small">They need no Tech Pass. Real registrations and payments are not touched.</p>
      <details>
        <summary>Open the race to the registered teams</summary>
        <p className="small">Clears the test cars and their scores first.</p>
        {flip}
      </details>
    </section>
  );
}

const EMPTY = { id: '', round_no: 1, slot: null, level: 2, kind: 'output', title: '', prompt: '', figure: '', code_c: '', code_py: '', answers: [], exact: false, sample: false, clue: '', wrong: [], detour: false } as Q;

function Questions({ d, post, busy }: { d: Control; post: (p: 'questions', b: Data, done?: string) => Promise<boolean>; busy: boolean }) {
  const [edit, setEdit] = useState<Q | null>(null);
  const [bad, setBad] = useState('');
  // a question file of the organisers: { questions: [...] }. It is read here and kept only in the database.
  const loadFile = async (f?: File) => {
    if (!f) return;
    setBad('');
    let load: unknown = null;
    try {
      const o = JSON.parse(await f.text());
      load = Array.isArray(o) ? o : o.questions;
    } catch { /* not a question file */ }
    if (Array.isArray(load)) await post('questions', { load }, `${load.length} questions loaded.`);
    else setBad('That file is not a Syntax Speedway question file.');
  };
  if (edit) return <Editor key={edit.id} q={edit} busy={busy} close={() => setEdit(null)} save={(b, done) => post('questions', b, done).then((ok) => { if (ok) setEdit(null); })} />;
  return (
    <div className="rc-qs">
      <div className="rc-load">
        <label className={busy ? 'off' : ''}>Load question file<input type="file" accept=".json,application/json" disabled={busy} onChange={(e) => { loadFile(e.target.files?.[0]); e.target.value = ''; }} /></label>
        <p>{bad ? <span role="alert">{bad}</span> : 'Puts every question of the file in place for its lap.'}</p>
      </div>
      {[0, 1, 2].map((r) => {
        const qs = d.questions.filter((q) => q.round_no === r);
        return (
          <section key={r}>
            <h2>{ROUND_NAME[r]}</h2>
            <ul>
              {qs.map((q) => (
                <li key={q.id}>
                  <span className="slot">{q.slot ? (q.detour ? 'D' : '') + q.slot : 'Spare'}</span>
                  <span><b>{q.title || q.prompt.slice(0, 50)}</b>{q.detour && <em>Detour</em>}{q.sample && <em>Sample</em>}<small>{LEVEL[q.level]}, {KIND[q.kind as keyof typeof KIND]}. Answer: {q.answers[0]}</small></span>
                  <span className="rc-row">
                    {r > 0 && !q.detour && (
                      <select aria-label="Checkpoint" value={q.slot || ''} disabled={busy} onChange={(e) => post('questions', { id: q.id, slot: Number(e.target.value) || null }, 'Moved.')}>
                        <option value="">Spare</option>{PLACES}
                      </select>
                    )}
                    <button type="button" onClick={() => setEdit(q)}>Edit</button>
                  </span>
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => setEdit({ ...EMPTY, round_no: r, slot: r === 0 ? 1 : null })}>Add a question</button>
          </section>
        );
      })}
    </div>
  );
}

function Editor({ q, save, close, busy }: { q: Q; save: (b: Data, done: string) => void; close: () => void; busy: boolean }) {
  const [v, setV] = useState({ ...q, text: q.answers.join('\n'), bad: q.wrong.join('\n'), sample: false });
  const up = (x: Partial<typeof v>) => setV((p) => ({ ...p, ...x }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save({ ...v, id: v.id || undefined, answers: v.text.split('\n').filter((a) => a.trim()), wrong: v.bad.split('\n').filter((a) => a.trim()) }, 'Question saved.');
  };
  return (
    <form className="rc-edit" onSubmit={submit}>
      <h2>{q.id ? 'Edit question' : 'New question'}</h2>
      <div className="rc-row">
        <label>Lap<select value={v.round_no} onChange={(e) => up({ round_no: Number(e.target.value) })}>{ROUND_NAME.map((n, i) => <option key={i} value={i}>{n}</option>)}</select></label>
        <label>Place<select value={v.slot || ''} onChange={(e) => up({ slot: Number(e.target.value) || null })}><option value="">Spare</option>{PLACES}</select></label>
        <label>Kind<select value={v.kind} onChange={(e) => up({ kind: e.target.value })}>{Object.entries(KIND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label>Level<select value={v.level} onChange={(e) => up({ level: Number(e.target.value) })}>{[1, 2, 3].map((n) => <option key={n} value={n}>{LEVEL[n]}</option>)}</select></label>
        <label className="grow">Title<input value={v.title} maxLength={60} onChange={(e) => up({ title: e.target.value })} /></label>
      </div>
      <label>Question<textarea rows={3} required maxLength={600} value={v.prompt} onChange={(e) => up({ prompt: e.target.value })} /></label>
      <label>Table or SVG picture (optional)<textarea className="mono" rows={5} spellCheck={false} value={v.figure} onChange={(e) => up({ figure: e.target.value })} /></label>
      <div className="two">
        <label>C code<textarea className="mono" rows={12} spellCheck={false} value={v.code_c} onChange={(e) => up({ code_c: e.target.value })} /></label>
        <label>Python code<textarea className="mono" rows={12} spellCheck={false} value={v.code_py} onChange={(e) => up({ code_py: e.target.value })} /></label>
      </div>
      <label>Accepted answers, one per line<textarea className="mono" rows={3} required spellCheck={false} value={v.text} onChange={(e) => up({ text: e.target.value })} /></label>
      <label className="check"><input type="checkbox" checked={v.exact} onChange={(e) => up({ exact: e.target.checked })} /> Capital letters must match</label>
      <label className="check"><input type="checkbox" checked={v.detour} onChange={(e) => up({ detour: e.target.checked })} /> This is an easy question for the Detour</label>
      {!v.detour && (
        <div className="two">
          <label>Clue, for teams that buy one<textarea rows={3} maxLength={300} value={v.clue} onChange={(e) => up({ clue: e.target.value })} /></label>
          <label>Three wrong answers for the Gamble, one per line<textarea className="mono" rows={3} required spellCheck={false} value={v.bad} onChange={(e) => up({ bad: e.target.value })} /></label>
        </div>
      )}
      <div className="rc-row">
        <button className="go" type="submit" disabled={busy}>Save question</button>
        <button type="button" onClick={close}>Cancel</button>
        {q.id && <button type="button" className="danger" disabled={busy} onClick={() => save({ id: q.id, remove: true }, 'Question deleted.')}>Delete</button>}
      </div>
    </form>
  );
}
