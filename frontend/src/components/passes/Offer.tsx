'use client';
import { passById } from '@/content/passes';
import { offerEnds, passPrice, useOffer, type OfferInfo } from '@/lib/offer';
import '@/styles/offer.css';

/** The original price struck out, for a price that is lower now. */
export function Was({ price }: { price: string }) {
  if (!price) return null;
  return (
    <s className="was">
      <span className="sr-off">Original price </span>
      {price}
    </s>
  );
}

/** A pass's price; during an offer the original price is struck out beside it. */
export function PassPrice({ id }: { id: string }) {
  const p = passPrice(id, useOffer());
  return (
    <>
      <Was price={p.was} />
      {p.now}
    </>
  );
}

export function OfferLine({ offer }: { offer: OfferInfo }) {
  const on = offer.passes ? offer.passes.map((id) => passById(id)?.title || id).join(', ') : 'every pass';
  return (
    <p className="offerbar">
      <b>{offer.label}</b> ₹{offer.off} off {offer.passes ? 'the ' : ''}
      {on}, per person. Ends {offerEnds(offer)}.
    </p>
  );
}

/** "2-DAY OFFER ₹50 off the TECH + NON-TECH PASS…" while the offer runs, else nothing. */
export function OfferBar() {
  const { offer } = useOffer();
  return offer ? <OfferLine offer={offer} /> : null;
}
