import { TICKER } from '@/content/ticker';
import { OfferDrop } from './OfferDrop';

const COUNTDOWN = [
  ['cdD', 'DAYS'],
  ['cdH', 'HRS'],
  ['cdM', 'MIN'],
  ['cdS', 'SEC'],
] as const;

/** Launch pad: pixel-space canvas, title, countdown and calls to action. */
export function Hero() {
  return (
    <section className="hero" id="home">
      <canvas id="heroPx" aria-hidden="true" />
      <canvas id="heroGlow" aria-hidden="true" />
      <div className="hero-scan" aria-hidden="true" />
      <div className="hero-inner wrap">
        <div className="hero-copy">
          <p className="tag hi" id="heroTag" data-full="IT TECHNICAL SYMPOSIUM" />
          <h1 className="decode hi" id="heroTitle" aria-label="Astranova 2K27">
            ASTRANOVA
          </h1>
          <div className="h-sub">
            <span className="yr" data-perch="">
              2K27
            </span>
            <p>
              Two days. Twenty missions.
              <br />
              One cosmos to conquer.
            </p>
          </div>
          <p className="cd-label" id="cdLabel">
            <i aria-hidden="true" />
            <span id="cdLabelText">LAUNCH IN · 08 JAN · 8:30 AM IST</span>
          </p>
          <div className="countdown" id="countdown" aria-label="Countdown to the event">
            {COUNTDOWN.map(([id, label], i) => (
              <div className="cd" style={{ '--i': i }} key={id} id={id === 'cdS' ? 'cdSBox' : undefined}>
                <b id={id}>00</b>
                <span>{label}</span>
              </div>
            ))}
          </div>
          <div className="cd-done" id="cdDone" hidden>
            <b>MISSION COMPLETE</b>
            <span>THANK YOU FOR PLAYING · SEE YOU NEXT YEAR</span>
          </div>
          <div className="cta">
            <a className="pbtn mint" href="#events">
              ▶ PRESS START
            </a>
            <a className="pbtn ghost" href="#arcade">
              PLAY ARCADE
            </a>
          </div>
        </div>
        <OfferDrop />
      </div>
      <div className="hud">
        <div className="wrap">
          <span>
            <span className="lvl-txt">LVL 01 · </span>HP <span className="hearts">♥♥♥</span>
          </span>
          <span className="scroll-ind">
            SCROLL <i />
          </span>
        </div>
      </div>
    </section>
  );
}

/** Scrolling ticker; rendered twice so the loop is seamless. */
export function Ticker() {
  return (
    <div className="ticker" aria-hidden="true">
      <div className="ticker-track" id="ticker">
        {[...TICKER, ...TICKER].map((t, i) => (
          <span key={i}>{t}</span>
        ))}
      </div>
    </div>
  );
}
