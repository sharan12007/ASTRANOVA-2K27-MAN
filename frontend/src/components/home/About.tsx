import { ABOUT } from '@/content/about';

/**
 * Player briefing: what the symposium is, with four count-up stats over the CRT Warp background.
 * Reveals (typed kicker, word rise, wipe, pop + count-up) and the WebGL background are run by the home engine.
 */
export function About() {
  return (
    <section className="sec" id="about">
      <div className="crt-warp-container" id="aboutCrt" aria-hidden="true" />
      <div className="wrap about-grid">
        <div>
          <div className="kicker">{ABOUT.kicker}</div>
          <h2 className="h2" data-fx="words">
            A new star is born
            <br />
            every <em>2K27</em> seconds.
          </h2>
          <p className="lead" data-fx="wipe">
            {ABOUT.lead}
          </p>
          <div className="stats" data-fx="pop">
            {ABOUT.stats.map((s) => (
              <div className="stat" key={s.label}>
                <b data-count={s.count} data-suffix={s.suffix}>
                  {s.count.toLocaleString('en-IN') + s.suffix}
                </b>
                <span>{s.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
