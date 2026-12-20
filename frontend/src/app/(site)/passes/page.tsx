import type { CSSProperties } from 'react';
import { pageMetadata } from '@/lib/seo';
import { SimpleHeader } from '@/components/shared/SimpleHeader';
import { PassHighlight } from '@/components/passes/PassHighlight';
import { MyStatus } from '@/components/passes/MyStatus';
import { MyTickets } from '@/components/passes/MyTickets';
import { PASSES, PASS_RULES } from '@/content/passes';
import '@/styles/passes.css';

export const metadata = pageMetadata({
  title: 'Passes · Astranova 2K27',
  description:
    'Astranova 2K27 passes: Tech, Non-Tech, Tech + Non-Tech, Workshop, Hackathon and Flagship. Prices per person. Make your team, choose passes, pay by UPI and register for your events.',
  path: '/passes',
});

const STEPS: [string, string][] = [
  ['MAKE YOUR TEAM', 'Sign in. The captain makes the team and sends requests; friends accept them in their INBOX. 1 to 4 people.'],
  ['CHOOSE PASSES & PAY', 'The captain ticks one or more passes. Everyone gets the same passes: price per person × members. Pay by UPI.'],
  ['FILL THE PAYMENT FORM', 'It opens already filled in. Add the UTR and screenshot. Your events open at once, while the payment is under review.'],
  ['REGISTER FOR EVENTS', 'Press REGISTER on each event and pick who plays. Payments are checked on 7 January; then your team QR appears.'],
];

const vars = (i: number) => ({ '--i': i }) as CSSProperties;

export default function PassesPage() {
  return (
    <>
      <SimpleHeader current="passes" />
      <main className="desk">
        <div className="sky" aria-hidden="true">
          {Array.from({ length: 24 }, (_, i) => (
            <i key={i} />
          ))}
        </div>
        <p className="kicker">{'// PASS DESK'}</p>
        <h1>
          Choose your <em>pass</em>
        </h1>
        <p className="lead">
          Make your team here, then the captain chooses passes for everyone, pays once by UPI and registers for each event.
          Hackathon registration closes on 2 January, 6 PM.
        </p>

        <MyTickets />
        <MyStatus />

        <ol className="steps">
          {STEPS.map(([title, text], i) => (
            <li key={title} style={vars(i)}>
              <b>{title}</b>
              {text}
            </li>
          ))}
        </ol>

        <div className="tickets">
          {PASSES.map((p, i) => (
            <article className="ticket" id={`pass-${p.id}`} data-pass={p.id} style={vars(i)} key={p.id}>
              <div className="t-main">
                <div className="t-top">
                  <span>ADMIT ONE TEAM</span>
                  <span>{p.id === 'hackathon' ? '3 + 9 JAN 2027' : p.id === 'workshop' ? '9 JAN 2027' : '8–9 JAN 2027'}</span>
                </div>
                <h2>{p.title}</h2>
                <p className="t-blurb">{p.blurb}</p>
                <ul className="t-events">
                  {p.events.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
                <div className="t-price">
                  {p.price}
                  <small>/ {PASS_RULES.per}</small>
                </div>
                <a className="pbtn mint wide" href="#inbox">
                  ▶ GET IT ON YOUR TEAM PAGE
                </a>
              </div>
              <div className="t-stub" aria-hidden="true">
                <span>AN27 · {p.code}</span>
                <i />
              </div>
            </article>
          ))}
        </div>

        <div className="box notes">
          <b>GOOD TO KNOW</b>
          <ul>
            <li>Every member of a team holds the same passes. The captain pays for everyone: pass prices × members.</li>
            <li>Tech and Non-Tech cannot be combined: choose the Tech + Non-Tech Pass. Upgrading later costs the full ₹349 per person.</li>
            <li>You can buy more passes later from the team page. Their events open as soon as you send the payment form.</li>
            <li>Someone who joins after you paid pays for all of the team&apos;s passes before they can play.</li>
            <li>Each event has its own team size. Register a team of 4 as two pairs for a 2-player event; the team page tells you when more members are needed.</li>
            <li>Pay the exact amount shown (paise included). Reused or edited screenshots disqualify the team.</li>
            <li>
              Questions? <a href="/contact">Contact us</a>.
            </li>
          </ul>
        </div>
      </main>
      <PassHighlight />
    </>
  );
}
