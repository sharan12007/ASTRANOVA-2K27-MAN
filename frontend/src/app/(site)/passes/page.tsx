import type { CSSProperties } from 'react';
import { pageMetadata } from '@/lib/seo';
import { SimpleHeader } from '@/components/shared/SimpleHeader';
import { PassHighlight } from '@/components/passes/PassHighlight';
import { MyStatus } from '@/components/passes/MyStatus';
import { MyTickets } from '@/components/passes/MyTickets';
import { FilledForm } from '@/components/passes/FilledForm';
import { PASSES, PASS_RULES, formUrl } from '@/content/passes';
import '@/styles/passes.css';

export const metadata = pageMetadata({
  title: 'Passes · Astranova 2K27',
  description:
    'Astranova 2K27 passes: Tech, Non-Tech, Tech + Non-Tech, Workshop, Hackathon and Flagship. Prices per person. Pick a pass, pay by UPI and register your team with the Google Form.',
  path: '/passes',
});

const STEPS: [string, string][] = [
  ['PICK A PASS', 'Each pass covers its own events.'],
  ['PAY BY UPI', 'Pay the price per person for everyone on the team (captain included). Note the transaction ID (UTR) and take a screenshot.'],
  ['FILL THE FORM', 'The captain adds the team, who plays each event, and the payment details.'],
  ['GET YOUR TEAM QR', 'An admin checks the payment and approves it. Sign in with the same email: your team QR is ready.'],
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
          One registration per team: the captain and up to 3 members. Pick the pass for the events you want, pay by UPI and
          fill in its form.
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
                <a className="pbtn mint wide" href={formUrl(p)} target="_blank" rel="noopener noreferrer">
                  ▶ REGISTER · {p.title}
                </a>
                <FilledForm passId={p.id} />
              </div>
              <div className="t-stub" aria-hidden="true">
                <span>AN27 · {p.code}</span>
                <i />
              </div>
            </article>
          ))}
        </div>

        <div className="box notes">
          <b>BEFORE YOU FILL THE FORM</b>
          <ul>
            <li>Pay first: the form asks for the UPI transaction ID (UTR) and a screenshot of the payment.</li>
            <li>The form asks you to sign in with Google, so the screenshot can be uploaded.</li>
            <li>
              One form per team, filled by the captain. For every member: name, college, phone number, email and college
              register number.
            </li>
            <li>Buying a second pass? Enter the Team ID you got for the first one, so both passes join the same team and QR.</li>
            <li>
              Use the same Gmail addresses on the form that you will sign in with here: that is how you find your team and
              QR.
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
