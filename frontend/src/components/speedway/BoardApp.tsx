'use client';
import { useMemo, type CSSProperties } from 'react';
import { signIn } from '@/lib/auth';
import { called, clock, inRound, ROUND_NAME, useNow, useRace, type Car, type Race } from '@/lib/speedway';
import { WORLDS, worldOf } from '@/engine/speedway/worlds';
import { AmpMap, Bouncy, Countdown, feedText, No, Pits, Sale, Tower } from './bits';
import { onTrack, Podium, useWorld } from './RaceApp';

/** For the projector: the lap map, every score and the card plays, readable from the back of the hall. */
export function BoardApp() {
  const { s } = useRace();
  const now = useNow(250);
  const race = s.race;
  const names = useMemo(() => new Map(s.cars.map((c) => [c.no, c.name])), [s.cars]);
  if (!race) {
    return (
      <div className="ss ss-board wait" style={vars(2)}>
        <Bouncy as="h1" text="SYNTAX SPEEDWAY" className="logo" />
        {s.view === 'signed-out' && <button className="ss-go" type="button" onClick={() => signIn('speedway-board.html')}>Sign in with Google</button>}
        {s.view === 'gate' && <p>This screen is for the players and organisers of Syntax Speedway.</p>}
        {s.view === 'error' && <p>{s.error}</p>}
      </div>
    );
  }
  const racing = s.cars.filter((c) => inRound(race, c));
  const lead = Math.max(0, ...racing.map((c) => c.cleared));
  const world = race.status === 'lobby' || race.status === 'closed' ? 2 : worldOf(lead, race.checkpoints);
  const list = race.round === 2 ? s.cars.filter((c) => called(race, c)) : s.cars;
  const cols = list.length > 13 ? 2 : 1;
  const rows = Math.max(Math.ceil(list.length / cols), 1);
  const left = race.status === 'paused' ? race.ends - race.paused : race.ends - now;
  const time = race.status === 'running' ? clock(now < race.starts ? race.ends - race.starts : left) : race.status === 'paused' ? clock(left) : race.status === 'finished' ? '0:00' : clock(race.minutes * 60000);
  // before the race the hall sees the pit lane, and the start from the line
  const waiting = race.status === 'lobby' || race.status === 'closed';
  const grid = waiting || (race.status === 'running' && now < race.starts + 6000);
  const feed = s.feed.filter((f) => f.kind !== 'join' && f.kind !== 'road').slice(-4).reverse();
  return (
    <div className={'ss ss-board' + (grid ? ' grid' : '')} style={{ ...vars(world), '--rows': Math.max(rows, 8) } as CSSProperties}>
      {grid ? <PitLane race={race} cars={s.cars} /> : <div className="burst" aria-hidden="true" />}
      <header>
        <Bouncy as="h1" text="SYNTAX SPEEDWAY" className="logo" />
        <p>{race.status === 'closed' ? 'The track opens soon' : ROUND_NAME[race.round]}{race.status === 'paused' ? ' · paused' : ''}{race.rehearsal ? ' · rehearsal' : ''}</p>
      </header>
      <Sale race={race} now={now} />
      <div className={'time' + (race.status === 'running' && left < 60000 ? ' last' : '')} role="timer">{now ? time : ''}</div>
      {!grid && <div className="map">
        {race.status === 'finished' && race.round === 2 ? <Podium race={race} cars={s.cars} /> : <AmpMap race={race} cars={s.cars} big />}
      </div>}
      {grid && <div className="pit-view" data-stage />}
      {waiting ? <Pits race={race} cars={s.cars} names /> : grid ? null : <div className={'cols c' + cols}>
        <Tower race={race} cars={list} rows={rows} />
        {cols === 2 && <Tower race={race} cars={list} rows={rows} from={rows} />}
        {!list.length && <p className="empty">Cars appear here as teams open the race page.</p>}
      </div>}
      <div className="calls">{feed.map((f) => <p key={f.id} className={f.card ? 'c-' + f.card : ''}>{f.no ? <No no={f.no} /> : null}<span>{feedText(f, (n) => names.get(n!) || 'A team')}</span></p>)}</div>
      {race.status === 'running' && now < race.starts + 1500 && <Countdown starts={race.starts} />}
    </div>
  );
}

function PitLane({ race, cars }: { race: Race; cars: Car[] }) {
  const { canvas, canvasKey } = useWorld(0, { mood: 'idle', no: 0, ...onTrack(race, cars) });
  return <canvas key={canvasKey} ref={canvas} className="ss-canvas" aria-hidden="true" />;
}

const vars = (w: number) => {
  const [panel, ink, acc, on, acc2] = WORLDS[w].ui;
  return { '--panel': panel, '--ink': ink, '--acc': acc, '--on': on, '--acc2': acc2, '--sky': WORLDS[w].sky[1], '--top': WORLDS[w].sky[0], '--ray': WORLDS[w].sky[3] } as CSSProperties;
};
