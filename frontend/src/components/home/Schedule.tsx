import { SCHEDULE, TRACKS } from '@/content/schedule';
import { PASSES } from '@/content/passes';
import { OfferBar, PassPrice } from '@/components/passes/Offer';

/** World map: day tabs, tech / non-tech tabs, a separate route of checkpoints for each, and the pass desk. */
export function Schedule() {
  return (
    <section className="sec" id="schedule">
      <div className="wrap">
        <div>
          <div className="kicker">WORLD MAP</div>
          <h2 className="h2" data-fx="words">
            The <em>route</em> to the stars
          </h2>
        </div>
        <div className="days tabs" role="tablist" aria-label="Choose a day" data-fx="pop">
          {SCHEDULE.map((d, i) => (
            <button className="tab" role="tab" aria-selected={i === 1} data-d={d.id} key={d.id}>
              {d.tab}
            </button>
          ))}
        </div>
        <div className="tracks tabs" role="tablist" aria-label="Choose a timeline" data-fx="pop">
          {TRACKS.map((tr, i) => (
            <button className="tab" role="tab" aria-selected={i === 0} data-t={tr.id} key={tr.id}>
              {tr.tab}
            </button>
          ))}
        </div>
        <div className="sched-grid">
          <aside className="pass" data-fx="swing">
            <div className="kicker">PASS DESK</div>
            <h3>
              Pick a pass.
              <br />
              Unlock the levels.
            </h3>
            <ul>
              {PASSES.map((p) => (
                <li key={p.id}>
                  {p.title}
                  <span className="pp">
                    <PassPrice id={p.id} />
                  </span>
                </li>
              ))}
            </ul>
            <OfferBar />
            <div className="price">
              <small>PRICES ARE PER PERSON</small>
            </div>
            <a className="pbtn mint" href="/passes" data-reg="">
              ▶ REGISTER NOW
            </a>
          </aside>
          <div>
            {SCHEDULE.flatMap((d, i) =>
              TRACKS.map((tr, j) => (
                <div
                  className="day-panel map"
                  data-p={d.id}
                  data-t={tr.id}
                  aria-label={`${d.tab} · ${tr.tab}`}
                  hidden={!(i === 1 && j === 0)}
                  key={`${d.id}-${tr.id}`}
                >
                  {d.tracks[tr.id].map((n) =>
                    n.evd ? (
                      <div
                        className={n.boss ? 'node boss' : 'node'}
                        data-evd={n.evd}
                        tabIndex={0}
                        role="button"
                        key={n.time + n.title}
                      >
                        <time>{n.time}</time>
                        <h4>{n.title}</h4>
                        <p>{n.text}</p>
                      </div>
                    ) : (
                      <div className={n.boss ? 'node boss' : 'node'} key={n.time + n.title}>
                        <time>{n.time}</time>
                        <h4>{n.title}</h4>
                        <p>{n.text}</p>
                      </div>
                    ),
                  )}
                </div>
              )),
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
