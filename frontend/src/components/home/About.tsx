import { ABOUT } from '@/content/about';

/**
 * Player briefing: what the symposium is, with four quick-fact tiles over the CRT Warp background.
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
          <div className="stats facts" data-fx="pop">
            {ABOUT.facts.map((f) => (
              <div className="stat fact" key={f.k}>
                <span className="fact-k">{f.k}</span>
                <b>{f.v}</b>
                <small>{f.s}</small>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
