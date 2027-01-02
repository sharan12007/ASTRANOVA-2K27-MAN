/**
 * Home page engine. React renders all markup (so it is in the static HTML for search engines);
 * this module adds the animation and interaction layer in the same order as the original site,
 * because several features depend on listener order (e.g. the event briefing closes before
 * the registration dialog opens).
 */
import { createCat, exposeCat } from '../shared/cat';
import { initLoader } from './loader';
import { initNav } from './nav';
import { initHeroText } from './hero-text';
import { initCountdown } from './countdown';
import { initTicker } from './ticker';
import { initEvents } from './events';
import { initSchedule } from './schedule';
import { initFaq } from './faq';
import { initSplitWords } from './split-words';
import { initSponsors } from './sponsors';
import { initReveals } from './reveals';
import { initZones } from './zones';
import { initHeroPixel } from './hero-pixel';
import { initArcade } from './arcade';
import { initRegistration } from './registration';
import { initExtras } from './extras';
import { initAboutCrt } from './crt-warp';

let booted = false;

export function initHome(){
  if (booted) return; // React StrictMode runs effects twice in development
  booted = true;

  const Cat = createCat();
  exposeCat(Cat);
  /** @type {import('./types').HomeContext} */
  const ctx = { Cat, state: { started: false }, fireStart, hero: { spans: [], text: '' } };
  function fireStart(){
    if (ctx.state.started) return; ctx.state.started = true;
    document.body.classList.remove('locked'); document.body.classList.add('started');
    dispatchEvent(new Event('astra:start'));
  }

  initLoader(ctx);
  initNav(ctx);
  ctx.hero = initHeroText(ctx);
  initCountdown(ctx);
  initTicker(ctx);
  initEvents(ctx);
  initSchedule(ctx);
  initFaq(ctx);
  initSplitWords(ctx);
  initSponsors(ctx);
  initReveals(ctx);
  initZones(ctx);
  initHeroPixel(ctx);
  initArcade(ctx);
  initRegistration(ctx);
  initExtras(ctx);
  initAboutCrt(ctx);
}
