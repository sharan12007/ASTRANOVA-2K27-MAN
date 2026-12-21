import { VENUE } from '@/content/venue';

/** "Find us" card in the home footer: map preview + address; any click opens Google Maps. */
export function FooterMap() {
  return (
    <div className="foot-map" data-fx="rows">
      <a
        className="fm-card"
        href={VENUE.mapsUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Open ${VENUE.name} in Google Maps (opens in a new tab)`}
      >
        <div className="fm-frame" aria-hidden="true">
          <iframe
            src={VENUE.embedUrl}
            title={`Map of ${VENUE.name}`}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            tabIndex={-1}
          />
          <span className="fm-pin">▼ VENUE</span>
        </div>
        <div className="fm-info">
          <h5>FIND US</h5>
          <p className="fm-name">{VENUE.name}</p>
          {VENUE.lines.map((l) => (
            <p key={l}>{l}</p>
          ))}
          <span className="fm-btn">OPEN IN GOOGLE MAPS ↗</span>
        </div>
      </a>
    </div>
  );
}
