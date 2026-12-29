'use client';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { byPlace, called, clock, inRound, saleLeft, useNow, type Car, type Card, type FeedItem, type Race } from '@/lib/speedway';
import { AMP, BACK, gateAt, homeSide, isHome, onMap, roadPos, spot, START } from '@/engine/speedway/circuit';
import { livery, liveryCss, WORLDS, worldOf } from '@/engine/speedway/worlds';

/* ---------- words ---------- */

/** Letters that land one by one, each with its own colour and tilt. */
export function Bouncy({ text, className = '', as: Tag = 'span' }: { text: string; className?: string; as?: 'span' | 'h1' | 'h2' }) {
  return (
    <Tag className={'ss-bouncy ' + className} aria-label={text}>
      {text.split(' ').map((w, k) => (
        <span className="w" aria-hidden="true" key={k}>
          {[...w].map((ch, i) => (
            <span className="l" key={i} style={{ '--i': i + k * 6 } as CSSProperties}>
              {ch}
            </span>
          ))}
        </span>
      ))}
    </Tag>
  );
}

export const No = ({ no }: { no: number }) => (
  <span className="ss-no" style={{ background: liveryCss(no) }}>
    {no}
  </span>
);

/* ---------- cards ---------- */

/** `cost`: the disadvantage, on the card in the shop and again before it is played */
export const CARD: Record<Card, { name: string; sign: string; does: string; cost: string; attack?: boolean }> = {
  boost: { name: 'Boost', sign: '++', does: 'Clears your next checkpoint at once.', cost: 'That checkpoint brings only 5 points and no coins' },
  double: { name: 'Double', sign: '<<1', does: 'Your next right answer brings double points.', cost: 'If you answer wrong first, you lose 10 points' },
  shield: { name: 'Shield', sign: '{ }', does: 'Blocks the next attack by itself: 10 points for you.', cost: 'You cannot attack while you hold it' },
  reverse: { name: 'Reverse', sign: '<--', does: 'Frees you at once from a Freeze, oil or a pit stop: 5 points. A Freeze or oil goes back to its sender. Attacks bounce for 2 minutes, 5 points each.', cost: 'You lose 5 points, and your next right answer brings no coins' },
  freeze: { name: 'Freeze', sign: 'zzz', does: '10 points if it hits. A rival cannot answer for 2 minutes.', cost: 'You freeze for 20 seconds too, even if it is blocked', attack: true },
  oil: { name: 'Oil Slick', sign: '~~~', does: '10 points if it hits. A rival slides off for 45 seconds, and their next wrong answer costs 2 minutes.', cost: 'You pay 5 more coins when you play it, even if it is blocked', attack: true },
  steal: { name: 'Steal', sign: 'pop()', does: '10 points if it hits. Takes up to 20 coins and one random card from a rival.', cost: 'You lose 5 points, even if it is blocked', attack: true },
};

/** `price` puts a price tag on it, for the shop; `next` is what the same card costs after this one */
export function CardFace({ card, price, next }: { card: Card; price?: number; next?: number }) {
  const c = CARD[card];
  return (
    <span className={'ss-card c-' + card}>
      <span className="sign" aria-hidden="true">{c.sign}</span>
      <b>{c.name}</b>
      {price !== undefined && <span className="tag">{price ? price + ' coins' : 'Free'}</span>}
      <span className="does">{c.does}</span>
      <span className="cost"><i>Disadvantage</i>{c.cost}.{next ? ` The next ${c.name} costs you ${next} coins.` : ''}</span>
    </span>
  );
}

/* ---------- the & circuit ---------- */

/** The circuit from above, with every car where it is right now: the same places as on the 3D road. */
export function AmpMap({ race, cars, me, big = false }: { race: Race; cars: Car[]; me?: number; big?: boolean }) {
  const now = useNow(250);
  const n = race.checkpoints;
  const mine = cars.find((c) => c.no === me);
  const flag = onMap(START + 1.5), fa = spot(START).a;
  const shown = now ? cars.filter((c) => inRound(race, c)).sort((a, b) => Number(a.no === me) - Number(b.no === me)) : [];
  return (
    <svg className={'ss-amp' + (big ? ' big' : '')} viewBox="0 0 264 262" role="img" aria-label="Circuit map: where every car is now">
      <path d={BACK} className="edge back" />
      <path d={AMP} className="edge" />
      <path d={BACK} className="tar back" />
      <path d={AMP} className="tar" />
      <path d={AMP + BACK.replace(/^M \S+ \S+/, '')} className="dash" />
      {Array.from({ length: n }, (_, i) => {
        const p = onMap(gateAt(i + 1, n));
        const w = WORLDS[n === 1 ? 4 : worldOf(i, n)];
        // on a long lap only every fifth gate has its number, the others are studs in the road
        const main = n <= 15 || (i + 1) % 5 === 0;
        return (
          <g key={i} transform={`translate(${p.x} ${p.y})`} className={mine && i > mine.cleared ? 'later' : ''}>
            <circle r={!main ? 4 : big ? 9 : 10} style={{ fill: w.ui[2], stroke: w.ui[0] }} className="cp" />
            {main && <text dy="0.36em" className="cpn" style={{ fill: w.ui[3] }}>{mine && i < mine.cleared ? '✓' : i + 1}</text>}
          </g>
        );
      })}
      <g className="line" transform={`translate(${flag.x} ${flag.y}) rotate(${(-fa * 180) / Math.PI})`}>
        {Array.from({ length: 12 }, (_, i) => <rect key={i} x={-9 + (i % 6) * 3} y={i < 6 ? -3 : 0} width={3} height={3} fill={(i + Math.floor(i / 6)) % 2 ? '#fff' : '#14041d'} />)}
      </g>
      {shown.map((c) => {
        const at = roadPos(c, race, now), p = onMap(at);
        if (isHome(c, race, now)) { // parked beside the road, behind the line
          const a = spot(at).a, off = Math.sign(homeSide(c.fin)) * (big ? 9 : 8);
          p.x += Math.cos(a) * off;
          p.y -= Math.sin(a) * off;
        }
        const own = c.no === me;
        return (
          <g key={c.no} className={'dot' + (own ? ' mine' : '') + (c.slip > now ? ' slip' : '')} style={{ transform: `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)` }}>
            {c.slip > now && <path className="spill" d="M -13 2 C -15 -6 -6 -7 -5 -12 C 0 -16 5 -10 7 -9 C 14 -10 16 -3 12 1 C 15 8 8 9 6 12 C 0 16 -3 10 -7 10 C -14 10 -10 5 -13 2 Z" />}
            <circle r={own ? 9 : big ? 6.4 : 4.8} style={{ fill: livery(c.no).a, stroke: livery(c.no).b }} />
            {(big || own) && <text dy="0.36em" style={{ fontSize: own ? 9 : 6.4 }}>{c.no}</text>}
          </g>
        );
      })}
    </svg>
  );
}

/* ---------- score tower ---------- */

export function carState(c: Car, now: number): [string, string] {
  if (c.dq) return ['dq', 'OUT'];
  if (!c.here && c.q !== false) return ['away', 'NOT HERE YET'];
  if (c.frozen > now) return ['frozen', 'FROZEN ' + clock(c.frozen - now)];
  if (c.pit > now) return ['pit', 'PIT ' + clock(c.pit - now)];
  if (c.slip > now) return ['oil', 'SLID OFF ' + clock(c.slip - now)];
  if (c.rev > now) return ['rev', 'REVERSE ' + clock(c.rev - now)];
  if (c.oil) return ['oil', 'OIL'];
  return ['', ''];
}

/** Everyone in order, sliding past each other as places change. */
export function Tower({ race, cars, me, rows, from = 0 }: { race: Race; cars: Car[]; me?: number; rows?: number; from?: number }) {
  const now = useNow(1000);
  const list = useMemo(() => {
    const racing = cars.filter((c) => inRound(race, c)).sort(byPlace);
    const rest = cars.filter((c) => !inRound(race, c)).sort(byPlace);
    return [...racing, ...rest];
  }, [cars, race]);
  const cut = racingCount(race, cars);
  const shown = rows ? list.slice(from, from + rows) : list;
  return (
    <ol className="ss-tower" style={{ '--n': shown.length } as CSSProperties} aria-label="Live scores">
      {shown.slice().sort((a, b) => a.no - b.no).map((c) => {
        const i = shown.indexOf(c);
        const [cls, text] = carState(c, now);
        const out = i + from >= cut;
        return (
          <li key={c.no} className={(c.no === me ? 'mine ' : '') + (out ? 'out ' : '') + (cls ? 's-' + cls : '')} style={{ transform: `translateY(calc(var(--row) * ${i}))` }}>
            <span className="pl">{out ? '–' : i + from + 1}</span>
            <No no={c.no} />
            <span className="nm">
              <b>{c.name}</b>
              {text ? <i>{text}</i> : c.fin ? <i className="fin">FINISHED {ordinal(c.fin)}</i> : (
                <span className="pips" aria-label={c.cleared + ' checkpoints'}>
                  {Array.from({ length: race.checkpoints }, (_, k) => <u key={k} className={k < c.cleared ? 'on' : ''} style={k < c.cleared ? { background: WORLDS[worldOf(k, race.checkpoints)].ui[2] } : undefined} />)}
                </span>
              )}
            </span>
            <Roll value={c.score} />
          </li>
        );
      })}
    </ol>
  );
}
export const racingCount = (race: Race, cars: Car[]) => cars.filter((c) => inRound(race, c)).length;
export const ordinal = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'TH' : ['TH', 'ST', 'ND', 'RD'][n % 10] || 'TH');

/** A number that counts to its new value. */
export function Roll({ value }: { value: number }) {
  const [v, setV] = useState(value);
  const cur = useRef(value);
  useEffect(() => {
    if (cur.current === value) return;
    const iv = setInterval(() => {
      const d = value - cur.current;
      if (!d) return clearInterval(iv);
      cur.current += Math.sign(d) * Math.max(1, Math.round(Math.abs(d) / 6));
      if (Math.sign(value - cur.current) !== Math.sign(d)) cur.current = value;
      setV(cur.current);
    }, 45);
    return () => clearInterval(iv);
  }, [value]);
  return <span className={'ss-roll' + (v !== value ? ' go' : '')}>{v}</span>;
}

/** A strip across the top of every screen while the shop is at half price. */
export function Sale({ race, now }: { race: Race; now: number }) {
  const left = saleLeft(race, now);
  if (!left) return null;
  return <p className="ss-sale" role="status"><b>Flash sale</b> All cards at half price <span>{clock(left)}</span></p>;
}

/* ---------- race feed ---------- */

export function feedText(f: FeedItem, name: (no: number | null | undefined) => string): string {
  const who = name(f.no);
  switch (f.kind) {
    case 'join': return `${who} rolled into the pits`;
    case 'clear': return `${who} cleared checkpoint ${f.cp}${f.points ? ` (+${f.points})` : ''}`;
    case 'road': return f.road === 'gamble' ? `${who} gambles on checkpoint ${f.cp}` : `${who} took a detour`;
    case 'lost': return `${who} lost the gamble on checkpoint ${f.cp}`;
    case 'sale': return 'Flash sale: every card at half price for 2 minutes';
    case 'finish': return `${who} finished ${ordinal(f.pos || 0)}${f.bonus ? ` (+${f.bonus} bonus)` : ''}`;
    case 'pit': return `${who} is in the pit for ${f.seconds === 120 ? '2 minutes on oil' : f.seconds + ' seconds'}`;
    case 'buy': return `${who} bought a card`;
    case 'judge': return `Organisers: ${who} ${(f.points || 0) > 0 ? '+' : ''}${f.points} points`;
    case 'dq': return `${who} is out of the race`;
    case 'back': return `${who} is back in the race`;
    case 'open': return 'Pits open: cars to their boxes';
    case 'start': return 'Start your engines';
    case 'hold': return 'Countdown stopped';
    case 'pause': return 'Race paused';
    case 'resume': return 'Racing again';
    case 'time': return `Clock changed by ${f.minutes} min`;
    case 'flag': return 'Chequered flag: the lap is over';
    case 'cut': return `Top ${f.count} go to the Grand Final`;
    case 'card': {
      const c = CARD[f.card!], plus = f.points ? ` (+${f.points})` : '';
      if (f.card === 'reverse' && f.back?.length) return `${who} played Reverse: ${f.back.map((b) => `${CARD[b.card].name} goes back to ${name(b.no)}`).join(', ')}${plus}`;
      if (!f.target) return f.card === 'reverse' && f.points ? `${who} got free with Reverse${plus}` : `${who} played ${c.name}`;
      const on = name(f.target);
      if (f.effect === 'blocked') return `${on} blocked ${c.name} from ${who}${plus}`;
      if (f.effect === 'bounced') return `${c.name} bounced off ${on}${f.points ? ` (+${f.points} for ${on})` : ''}, back to ${who}`;
      return { freeze: `${who} froze ${on}${plus}`, oil: `${who} oiled the road for ${on}${plus}`, steal: `${who} stole ${[f.loot ? `${f.loot} coins` : '', f.cards ? 'a card' : ''].filter(Boolean).join(' and ') || 'nothing'} from ${on}${plus}` }[f.card as string] || '';
    }
    default: return '';
  }
}

/* ---------- the pits ---------- */

/** Who has come and who is missing, box by box. */
export function Pits({ race, cars, me, names = false }: { race: Race; cars: Car[]; me?: number; names?: boolean }) {
  const list = cars.filter((c) => called(race, c)).sort((a, b) => a.box - b.box);
  const away = list.filter((c) => !c.here);
  const own = list.find((c) => c.no === me);
  return (
    <div className={'pits' + (names ? ' names' : '')}>
      <p className="count"><b>{list.length - away.length} of {list.length}</b> teams are in the pits{own ? `. Yours is in box\u00a0${own.box}` : ''}</p>
      {names ? (
        <ol>
          {list.map((c) => <li key={c.no} className={c.here ? 'in' : 'away'}><No no={c.no} /><span>{c.name}</span><i>{c.here ? 'In' : 'Missing'}</i></li>)}
        </ol>
      ) : (
        <>
          {away.length > 0 && <p className="missing"><b>Not here yet:</b> {away.map((c) => c.name).join(', ')}</p>}
          {list.length > away.length && <p className="in-now" aria-label="Cars in the pits">{list.filter((c) => c.here).map((c) => <No key={c.no} no={c.no} />)}</p>}
        </>
      )}
    </div>
  );
}

/* ---------- the start: 3, 2, 1, GO ---------- */

/** Counts on the server's clock, so every screen shows the same number; a page opened in the middle joins in. */
export function Countdown({ starts }: { starts: number }) {
  const now = useNow(50);
  const left = starts - now;
  if (!now || left < -1500) return null;
  const n = Math.ceil(left / 1000);
  return (
    <div className="ss-count" role="status" aria-live="assertive">
      {left <= 0 ? <b className="gogo" key="go">GO!</b>
        : n <= 3 ? <b className={'n n' + n} key={n}>{n}</b>
          : <p key="ready"><b>Start your engines</b><span aria-hidden="true">{[5, 4, 3, 2, 1].map((i) => <i key={i} className={n - 3 <= 6 - i ? 'on' : ''} />)}</span></p>}
    </div>
  );
}
