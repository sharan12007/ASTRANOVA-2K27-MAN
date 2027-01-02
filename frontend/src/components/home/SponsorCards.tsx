import type { CSSProperties, ReactNode } from 'react';
import { SPONSORS } from '@/content/sponsors';
import { mailAnchor } from '@/lib/mail';

/** One labelled row of a card; nothing is shown when the sponsor has not given that detail. */
function Row({ label, items }: { label: string; items?: ReactNode[] }) {
  if (!items?.length) return null;
  return (
    <div className="sp-row">
      <dt>{label}</dt>
      {items.map((item, i) => (
        <dd key={i}>{item}</dd>
      ))}
    </div>
  );
}

/** Foil pattern (the Astranova four-point star) and film grain, as in the original component. */
const svg = (body: string) => `url("data:image/svg+xml,${encodeURIComponent(body)}")`;
const FOIL = {
  '--pc-pattern': svg(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><path d="M24 7l4 13 13 4-13 4-4 13-4-13-13-4 13-4z"/><path d="M0-5l1.5 3.5L5 0 1.5 1.5 0 5-1.5 1.5-5 0l3.5-1.5zM48-5l1.5 3.5L53 0l-3.5 1.5L48 5l-1.5-3.5L43 0l3.5-1.5zM0 43l1.5 3.5L5 48l-3.5 1.5L0 53l-1.5-3.5L-5 48l3.5-1.5zM48 43l1.5 3.5L53 48l-3.5 1.5L48 53l-1.5-3.5L43 48l3.5-1.5z"/></svg>',
  ),
  '--pc-pattern-size': '52px 52px',
  '--pc-grain': svg(
    '<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="220" height="220" filter="url(#n)"/></svg>',
  ),
} as CSSProperties;

/**
 * Confirmed sponsors as React Bits ProfileCards: foil tile with the logo, then the website and CONTACT button, then the
 * address and contact details. `engine/home/sponsors.js` drives the tilt and the light.
 */
export function SponsorCards() {
  return (
    <ul className="spons" id="sponGrid" data-fx="pop" aria-label="Our sponsors">
      {SPONSORS.map(s => (
        <li className="pc" key={s.name} style={FOIL}>
          <div className="pc__body">
            <div className="pc__tile">
              <span className="pc__sheen" />
              <span className="pc__holo">
                <span className="pc__holo-glow" />
                <span className="pc__holo-shift" />
              </span>
              <div className="pc__logo">
                <img src={s.logo.src} alt={`${s.name} logo`} width={s.logo.width} height={s.logo.height} loading="lazy" />
              </div>
              <span className="pc__scrim" />
              <div className="pc__info">
                <h3 className="pc__name">{s.name}</h3>
                <p className="pc__title">{s.line}</p>
              </div>
              <span className="pc__tile-rim" />
            </div>
            <div className="pc__footer">
              <div className="pc__meta">
                <span className="pc__handle">{s.sites[0].replace('www.', '')}</span>
                <span className="pc__status">SPONSOR</span>
              </div>
              <a className="pc__contact" aria-label={`Email ${s.name}`} {...mailAnchor(s.emails[0])}>
                <svg viewBox="0 0 16 12" width="14" height="11" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M1 1h14v10H1zM1 2l7 5 7-5" />
                </svg>
                CONTACT
              </a>
            </div>
            <dl className="pc__details">
              <Row label="ADDRESS" items={s.address} />
              <Row
                label="PHONE"
                items={s.phones?.map(p => (
                  <a key={p} href={`tel:${p.replace(/\s/g, '')}`}>
                    {p}
                  </a>
                ))}
              />
              <Row
                label="EMAIL"
                items={s.emails.map(e => (
                  <a key={e} {...mailAnchor(e)}>
                    {e}
                  </a>
                ))}
              />
              <Row
                label="WEBSITE"
                items={s.sites.map(w => (
                  <a key={w} href={`https://${w}`} target="_blank" rel="noopener">
                    {w}
                  </a>
                ))}
              />
            </dl>
            <span className="pc__glare" />
            <span className="pc__shade" />
            <span className="pc__rim" />
          </div>
        </li>
      ))}
    </ul>
  );
}
