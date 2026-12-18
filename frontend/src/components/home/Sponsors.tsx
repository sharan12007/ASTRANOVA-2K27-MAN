import type { CSSProperties } from 'react';
import { SPONSORS, SPONSOR_EMAIL, sponsorMail } from '@/content/sponsors';
import { mailAnchor } from '@/lib/mail';
import { Emblem } from '../shared/SymbolDefs';
import { BecomeSponsor } from './BecomeSponsor';

const svgUrl = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
const GRAIN = svgUrl(
  "<svg xmlns='http://www.w3.org/2000/svg' width='500' height='500'><filter id='g' x='0' y='0' width='100%' height='100%' color-interpolation-filters='sRGB'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0.55 0 0 0 -0.24 0.55 0 0 0 -0.24 0.55 0 0 0 -0.24 0 0 0 0 1'/></filter><rect width='100%' height='100%' filter='url(#g)'/></svg>",
);
// pixel stars + plus signs: the holo foil only shows through this pattern
const PATTERN = svgUrl(
  "<svg xmlns='http://www.w3.org/2000/svg' width='48' height='48' shape-rendering='crispEdges'><path d='M10 4h4v4h4v4h-4v4h-4v-4H6V8h4zM34 26h2v4h4v2h-4v4h-2v-4h-4v-2h4z M30 6h2v2h-2zM6 34h2v2H6zM40 14h2v2h-2zM20 40h2v2h-2z' fill='#000'/></svg>",
);
const CARD_STYLE: CSSProperties = { '--pc-grain': GRAIN, '--pc-pattern': PATTERN, '--pc-pattern-size': '180px auto' };

function MailIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <rect x="2" y="5" width="20" height="14" />
      <path d="M2 6l10 7 10-7" />
    </svg>
  );
}

/** Power-ups: holographic sponsor cards (the sponsors engine adds the tilt and light). */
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
        <div className="spons" id="sponGrid" data-fx="flip">
          {SPONSORS.map((s, i) => (
            <div className="pc" style={CARD_STYLE} key={i}>
              <div className="pc__body">
                <div className="pc__tile">
                  <span className="pc__sheen" />
                  <span className="pc__holo">
                    <span className="pc__holo-glow" />
                    <span className="pc__holo-shift" />
                  </span>
                  <div className="pc__logo">
                    {s.logo ? (
                      // eslint-disable-next-line @next/next/no-img-element -- static export, logos are tiny
                      <img src={s.logo} alt={s.name} loading="lazy" draggable={false} />
                    ) : (
                      <>
                        <Emblem />
                        <i>LOGO HERE</i>
                      </>
                    )}
                  </div>
                  <span className="pc__scrim" />
                  <div className="pc__info">
                    <h3 className="pc__name">{s.tier}</h3>
                    <p className="pc__title">{s.name}</p>
                  </div>
                  <span className="pc__tile-rim" />
                </div>
                <div className="pc__footer">
                  <div className="pc__meta">
                    <span className="pc__handle">@{s.handle}</span>
                    <span className="pc__status">{s.status}</span>
                  </div>
                  <a
                    className="pc__contact"
                    {...mailAnchor(SPONSOR_EMAIL, sponsorMail(s.tier).subject, sponsorMail(s.tier).body)}
                    aria-label={`Email us about ${s.tier === 'YOUR LOGO HERE' ? 'becoming a sponsor' : s.tier}`}
                  >
                    <MailIcon />
                    CONTACT
                  </a>
                </div>
                <span className="pc__glare" />
                <span className="pc__shade" />
                <span className="pc__rim" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
