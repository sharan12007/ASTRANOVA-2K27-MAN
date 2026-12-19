/**
 * The four passes and their Google Forms (manual registration: UPI payment + form, checked by the organisers).
 *
 * EDIT HERE ONLY:
 *   price    the fee shown on the site (DUMMY amounts for now; also change them in the forms)
 *   formId   the id from the form's link: https://docs.google.com/forms/d/<formId>/edit
 *
 * Every REGISTER button on the site uses this file: an event's REGISTER opens its pass's form,
 * the other REGISTER buttons open the pass desk (/passes).
 */
import { EVENTS, type EventCategory } from './events';

export type PassId = 'tech' | 'non-tech' | 'hackathon' | 'flagship';

export interface Pass {
  id: PassId;
  title: string;
  /** shown on the ticket stub */
  code: string;
  price: string;
  formId: string;
  blurb: string;
  /** event titles this pass covers */
  events: string[];
}

const titlesOf = (c: EventCategory) => EVENTS.filter((e) => e.c === c).map((e) => e.t);

export const PASSES: Pass[] = [
  {
    id: 'tech',
    title: 'TECH PASS',
    code: 'TP',
    price: '₹300', // DUMMY
    formId: '1QTagGY9ZcmI_5TYCsb1PHYXeltXtmf6Ueo0rbYeHLu4',
    blurb: 'Every technical event on 8–9 January.',
    events: titlesOf('tech'),
  },
  {
    id: 'non-tech',
    title: 'NON-TECH PASS',
    code: 'NT',
    price: '₹200', // DUMMY
    formId: '1Bw_2L44hg8Gu2vDJIj7zDBrEarf98kO8wFjUl5PlPRA',
    blurb: 'Every non-technical event on 8–9 January.',
    events: titlesOf('non'),
  },
  {
    id: 'hackathon',
    title: 'HACKATHON PASS',
    code: 'HK',
    price: '₹400', // DUMMY
    formId: '11Py2aBLPlqkejWUTbQAUDy8ig7g3Lke8k4QgD1DtjsI',
    blurb: 'Round 1 online on 3 January. Top 10 teams play the final on campus on 9 January.',
    events: ['HACKATHON · ROUND 1 ONLINE', 'HACKATHON · FINAL ON CAMPUS'],
  },
  {
    id: 'flagship',
    title: 'FLAGSHIP PASS',
    code: 'FL',
    price: '₹500', // DUMMY
    formId: '1QMuVXg3AM2Pu190kJDzHclbI1G-h4kZtN8BJCetXm7Y',
    blurb: 'Our flagship event. Full details are coming soon.',
    events: ['FLAGSHIP EVENT · DETAILS SOON'],
  },
];

/** Team rules shown with the passes. */
export const PASS_RULES = {
  per: 'TEAM',
  team: 'Captain + up to 3 members',
};

export const formUrl = (p: Pass) => `https://docs.google.com/forms/d/${p.formId}/viewform`;

export const passById = (id: string | null | undefined) => PASSES.find((p) => p.id === id) || null;

const PASS_OF: Partial<Record<EventCategory, PassId>> = { tech: 'tech', non: 'non-tech', hack: 'hackathon', flag: 'flagship' };
const slug = (s: string) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** The pass an event needs (by id or title), or null (e.g. the workshop, or a general REGISTER button). */
export function passForEvent(name: string | null | undefined): Pass | null {
  if (!name) return null;
  const e = EVENTS.find((x) => x.t === name || x.id === name || x.id === slug(name));
  return e ? passById(PASS_OF[e.c]) : null;
}
