import type { CSSProperties } from 'react';
import { pageMetadata } from '@/lib/seo';
import { SimpleHeader } from '@/components/shared/SimpleHeader';
import { PayOnce } from '@/components/shared/PayOnce';
import { PassHighlight } from '@/components/passes/PassHighlight';
import { MyStatus } from '@/components/passes/MyStatus';
import { MyTickets } from '@/components/passes/MyTickets';
import { PassCards } from '@/components/passes/PassCards';
import '@/styles/passes.css';

export const metadata = pageMetadata({
  title: 'Passes · Astranova 2K27',
  description:
    'Astranova 2K27 passes: Tech, Non-Tech, Tech + Non-Tech, Workshop, Hackathon and Flagship. Prices per person. Make your team, choose passes, pay by UPI and register for your events.',
  path: '/passes',
});

const STEPS: [string, string][] = [
  ['MAKE YOUR TEAM', 'Sign in. The captain makes the team and sends requests; friends accept them in their INBOX. 1 to 4 people; Hackathon and Flagship need 3 or 4.'],
  ['CHOOSE PASSES & PAY', 'The captain ticks one or more passes. Everyone gets the same passes: price per person × members. Workshops can be picked per member. Pay by UPI.'],
  ['SEND UTR & SCREENSHOT', 'On the team page, type the 12-digit UTR and upload the payment screenshot. The organisers check every payment: fake screenshots disqualify the team.'],
  ['REGISTER FOR EVENTS', 'Once your payment is approved, your team gets its one QR and the events open: press REGISTER and tick who plays.'],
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
          Registration for every pass, including the Hackathon, closes on 7 January, 11:59 PM.
        </p>
        <p className="reg-cta">
          <a className="pbtn mint" href="/register">
            ▶ REGISTER STEP BY STEP
          </a>
          <span>Profile · Team · Pass · Pay · Events, in one guided flow.</span>
        </p>

        <PayOnce />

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

        <PassCards />

        <div className="box notes">
          <b>GOOD TO KNOW</b>
          <ul>
            <li>Every member of a team holds the same passes. The captain pays for everyone: pass prices × members.</li>
            <li>Tech and Non-Tech cannot be combined: choose the Tech + Non-Tech Pass. Upgrading later costs that pass’s full price per person.</li>
            <li>You can buy more passes later from the team page. Their events open once that payment is approved.</li>
            <li>
              Add everyone before you pay. Once a team has bought passes, only someone who already holds the same passes
              can join it; anyone else is declined. Hackathon and Flagship teams (3 or 4 people) can still add a
              member: they join first, then the captain pays for them.
            </li>
            <li>
              Anyone can leave their team (the captain too) while their passes are not paid. If the captain leaves, the
              next member becomes captain.
            </li>
            <li>Each event has its own team size. Register a team of 4 as two pairs for a 2-player event; the team page tells you when more members are needed.</li>
            <li>Pay the exact amount shown (paise included).</li>
            <li className="warn">
              <b>⚠ FAKE, EDITED OR REUSED PAYMENT SCREENSHOTS GET THE WHOLE TEAM DISQUALIFIED.</b> Every payment is
              matched with the bank statement.
            </li>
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
