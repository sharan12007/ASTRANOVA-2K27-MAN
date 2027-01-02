import type { ReactNode } from 'react';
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

/** Confirmed sponsors: logo, address and contact details. */
export function SponsorCards() {
  return (
    <ul className="sp-grid" data-fx="pop" aria-label="Our sponsors">
      {SPONSORS.map(s => (
        <li className="sp-card" key={s.name}>
          <div className="sp-logo">
            <img src={s.logo.src} alt={`${s.name} logo`} width={s.logo.width} height={s.logo.height} loading="lazy" />
          </div>
          <div className="sp-body">
            <h3>{s.name}</h3>
            <p className="sp-line">{s.line}</p>
            <dl>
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
                items={s.emails?.map(e => (
                  <a key={e} {...mailAnchor(e)}>
                    {e}
                  </a>
                ))}
              />
              <Row
                label="WEBSITE"
                items={s.sites?.map(w => (
                  <a key={w} href={`https://${w}`} target="_blank" rel="noopener">
                    {w}
                  </a>
                ))}
              />
            </dl>
          </div>
        </li>
      ))}
    </ul>
  );
}
