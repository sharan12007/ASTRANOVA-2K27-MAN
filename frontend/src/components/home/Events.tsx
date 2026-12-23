import { EVENTS, LABEL, PRIZE_POOL, rupees, type AstraEvent } from '@/content/events';
import { PixelIcon } from './PixelIcon';

const lvl = (n: number) => 'LV.' + String(n + 1).padStart(2, '0');

function EventCard({ e, n }: { e: AstraEvent; n: number }) {
  return (
    <article className={e.feat ? `card feat feat-${e.feat}` : 'card'} data-fx="deal" data-c={e.c} data-evd={e.id} style={{ '--r': `${n % 2 ? 6 : -6}deg` }}>
      <div className="aura" />
      <div className="halo" />
      <div className="sheen" />
      <div className="card-top">
        <span className="lvl">{lvl(n)}</span>
        <span className={`chip ${e.c}`}>{LABEL[e.c]}</span>
      </div>
      <PixelIcon name={e.i} />
      <h3>{e.t}</h3>
      <p>{e.d}</p>
      {e.domains && (
        <ul className="card-domains" aria-label="Domains">
          {e.domains.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      )}
      {e.prize && (
        <div className="card-prize" aria-label={`Prizes: first ${rupees(e.prize[0])}, second ${rupees(e.prize[1])}${e.prize[2] ? `, third ${rupees(e.prize[2])}` : ''}`}>
          <span className="p1">🏆 1ST {rupees(e.prize[0])}</span>
          <span className="p2">2ND {rupees(e.prize[1])}</span>
          {e.prize[2] && <span className="p2">3RD {rupees(e.prize[2])}</span>}
        </div>
      )}
      <div className="card-foot">
        <span>{e.foot || e.team || e.format}</span>
        <a href="#" data-evd={e.id} aria-label={`Enter ${e.t}: full details`}>
          ENTER ▶
        </a>
      </div>
      {/* event-first: works out what is missing (pass, members) and opens that step */}
      <button type="button" className="card-reg" data-reg={e.t} data-ev={e.id} aria-label={`Register for ${e.t}`}>
        ▶ REGISTER
      </button>
    </article>
  );
}

const TABS = [
  ['all', 'ALL'],
  ['tech', 'TECH'],
  ['non', 'NON-TECH'],
  ['ws', 'WORKSHOPS'],
  ['hack', 'HACKATHON'],
  ['flag', 'FLAGSHIP'],
] as const;

/** Level select: every event as a card, with filter tabs. */
export function Events() {
  return (
    <section className="sec" id="events">
      <div className="wrap">
        <div className="ev-head">
          <div>
            <div className="kicker">LEVEL SELECT</div>
            <h2 className="h2" data-fx="words">
              Choose your <em>mission</em>
            </h2>
          </div>
          <div className="tabs" role="tablist" aria-label="Filter events" data-fx="pop">
            {TABS.map(([f, label], i) => (
              <button className="tab" role="tab" aria-selected={i === 0} data-f={f} key={f}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="prize-pool" data-fx="pop">
          <span className="pp-k">TOTAL PRIZE POOL</span>
          <b className="pp-v">{rupees(PRIZE_POOL)}+</b>
          <span className="pp-s">CASH PRIZES ACROSS ALL EVENTS</span>
        </div>
        <div className="grid" id="evGrid">
          {EVENTS.map((e, n) => (
            <EventCard e={e} n={n} key={e.id} />
          ))}
        </div>
        <p className="ev-empty" id="evEmpty" hidden>
          NON-TECHNICAL EVENTS AND GOLDEN BYTE · DETAILS COMING SOON
        </p>
      </div>
    </section>
  );
}
