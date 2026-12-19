import { BecomeSponsor } from './BecomeSponsor';

/** Power-ups: the sponsor pitch and the Become a Sponsor button. */
export function Sponsors() {
  return (
    <section className="sec" id="sponsors" style={{ paddingTop: 0 }}>
      <div className="wrap">
        <div>
          <div className="kicker">POWER-UPS</div>
          <h2 className="h2" data-fx="words">
            Our <em>sponsors</em>
          </h2>
          <p className="lead" data-fx="wipe">
            Partner with ASTRANOVA 2K27: contribute problem statements for the Hackathon, support prizes for individual
            events, conduct or support the Workshop, and put your brand across event materials, the venue and our online
            channels. Reach a large, diverse pool of motivated students from across Tamil Nadu.
          </p>
          <BecomeSponsor />
        </div>
      </div>
    </section>
  );
}
