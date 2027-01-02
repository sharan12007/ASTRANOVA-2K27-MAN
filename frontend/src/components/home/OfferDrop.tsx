'use client';
import { useEffect, useState, type CSSProperties } from 'react';
import { passById } from '@/content/passes';
import { passPrice, useOffer } from '@/lib/offer';
import '@/styles/offer-drop.css';

const PASS = 'tech-non-tech';

/** Left half of the UFO, one letter per pixel (mirrored on the right). Cosmo the cat flies it. */
const UFO = [
  '........mmm',
  '......mmkcc',
  '.....mcckkk',
  '.....mcckek',
  '...ssssssss',
  '.sswwwwwwww',
  'sggyggyggyg',
  '.ssgggggggg',
  '....sssssss',
];
const UFO_PIXELS = UFO.flatMap((half, y) =>
  [...half, ...[...half].reverse()].flatMap((c, x) => (c === '.' ? [] : [{ c, x, y }])),
);
const BITS = Array.from({ length: 14 }, (_, i) => i);
const two = (n: number) => String(n).padStart(2, '0');

const at = (i: number) => ({ '--i': i }) as CSSProperties;

/** Hours, minutes and seconds until `until` (this device's clock, set from the server's time left). */
function TimeLeft({ until }: { until: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const s = Math.max(0, Math.floor((until - now) / 1000));
  return (
    <b>
      {two(Math.floor(s / 3600))}:{two(Math.floor(s / 60) % 60)}:{two(s % 60)}
    </b>
  );
}

/**
 * Hero: a pixel UFO beams down the Tech + Non-Tech Pass at its offer price: a laser cuts the original
 * price, then the new one slams in. Shown only while an offer on that pass runs (lib/offer.ts), so it
 * leaves by itself when the offer ends. All motion is CSS (styles/offer-drop.css) and starts once the
 * boot loader has handed over the page.
 */
export function OfferDrop() {
  const state = useOffer();
  const { offer } = state;
  const pass = passById(PASS);
  const price = passPrice(PASS, state);
  // only for an offer on this pass itself, not one on every pass
  if (!offer?.passes?.includes(PASS) || !pass || !price.was) return null;
  return (
    <a
      className="od"
      href={`/passes#pass-${PASS}`}
      aria-label={`Special discount: ${pass.title} ${price.now} instead of ${price.was} per person. See the pass.`}
      data-track="offer_drop_click"
      data-track-label="HOME OFFER"
    >
      <span className="od-ship" aria-hidden="true">
        <svg viewBox="0 0 22 9" shapeRendering="crispEdges">
          {UFO_PIXELS.map(({ c, x, y }) => (
            <rect className={'u-' + c} x={x} y={y} width="1.02" height="1.02" key={`${x}-${y}`} style={at(x % 3)} />
          ))}
        </svg>
      </span>
      <span className="od-beam" aria-hidden="true" />
      <span className="od-drop" aria-hidden="true">
        <span className="od-ticket">
          <span className="od-top">
            <span>★ SPECIAL DISCOUNT</span>
            <TimeLeft until={offer.until ?? new Date(offer.ends_at).getTime()} />
          </span>
          <span className="od-name">{pass.title}</span>
          <span className="od-sub">ONE COMBINED PASS · {pass.events.length} EVENTS</span>
          <span className="od-prices">
            <span className="od-was">{price.was}</span>
            <span className="od-now">
              {price.now}
              {BITS.map((i) => (
                <i key={i} style={at(i)} />
              ))}
            </span>
            <small>/ PERSON</small>
          </span>
          <span className="od-go">▶ GRAB IT</span>
        </span>
        <span className="od-save">SAVE ₹{offer.off}</span>
      </span>
    </a>
  );
}
