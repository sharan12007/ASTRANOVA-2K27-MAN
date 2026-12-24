/**
 * The passes and their Google Forms (manual registration: UPI payment + form, checked by the organisers).
 *
 * EDIT HERE ONLY:
 *   price    the ORIGINAL fee PER PERSON (the early bird offer comes off it by itself: src/lib/offer.ts) (also change perPerson in the forms script and the
 *            amount in the database's pass_types table)
 *   formId   the id from the form's link: https://docs.google.com/forms/d/<formId>/edit
 *
 * Every REGISTER button on the site uses this file: an event's REGISTER opens its pass's form,
 * the other REGISTER buttons open the pass desk (/passes).
 */
import { EVENTS, type EventCategory } from './events';

export type PassId = 'tech' | 'non-tech' | 'tech-non-tech' | 'workshop-docker' | 'workshop-ai' | 'hackathon' | 'flagship';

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
    price: '₹249',
    formId: '1QTagGY9ZcmI_5TYCsb1PHYXeltXtmf6Ueo0rbYeHLu4',
    blurb: 'Every technical event on 8–9 January.',
    events: titlesOf('tech'),
  },
  {
    id: 'non-tech',
    title: 'NON-TECH PASS',
    code: 'NT',
    price: '₹199',
    formId: '1Bw_2L44hg8Gu2vDJIj7zDBrEarf98kO8wFjUl5PlPRA',
    blurb: 'Every non-technical event on 8–9 January.',
    events: titlesOf('non'),
  },
  {
    id: 'tech-non-tech',
    title: 'TECH + NON-TECH PASS',
    code: 'TN',
    price: '₹349',
    formId: '15Ax9K4LQEn4c7r47l2O1X3z4Rdd3e48l9brjS1dC41E',
    blurb: 'Every technical and every non-technical event on 8–9 January, in one pass.',
    events: [...titlesOf('tech'), ...titlesOf('non')],
  },
  {
    // the two workshops run at the same time: one per person. Pass id = event id.
    id: 'workshop-docker',
    title: 'DOCKER & KUBERNETES WORKSHOP PASS',
    code: 'WS1',
    price: '₹150',
    formId: '',
    blurb: 'Docker & Kubernetes – Containerization and Deployment. 9 January, 2:30–4:00 PM. One workshop per person.',
    events: ['DOCKER & KUBERNETES WORKSHOP'],
  },
  {
    id: 'workshop-ai',
    title: 'LLMS & AGENTIC AI WORKSHOP PASS',
    code: 'WS2',
    price: '₹150',
    formId: '',
    blurb: 'All About LLMs & Introduction to Agentic AI. 9 January, 2:30–4:00 PM. One workshop per person.',
    events: ['LLMS & AGENTIC AI WORKSHOP'],
  },
  {
    id: 'hackathon',
    title: 'HACKATHON PASS',
    code: 'HK',
    price: '₹249',
    formId: '11Py2aBLPlqkejWUTbQAUDy8ig7g3Lke8k4QgD1DtjsI',
    blurb: 'Round 1 online on 3 January. Top 10 teams play the final on campus on 9 January.',
    events: ['HACKATHON · ROUND 1 ONLINE', 'HACKATHON · FINAL ON CAMPUS'],
  },
  {
    id: 'flagship',
    title: 'FLAGSHIP PASS',
    code: 'FL',
    price: '₹200',
    formId: '1QMuVXg3AM2Pu190kJDzHclbI1G-h4kZtN8BJCetXm7Y',
    blurb: 'Survival Syndicate: survive The Oxygen Rush on 8 January, then the top 6 teams hunt the Imposter in Predator’s Pursuit on 9 January.',
    events: ['SURVIVAL SYNDICATE · R1 THE OXYGEN RUSH', 'SURVIVAL SYNDICATE · R2 PREDATOR’S PURSUIT (TOP 6)'],
  },
];

export const isWorkshop = (passId: string) => passId.startsWith('workshop');

/** Team rules shown with the passes. */
export const PASS_RULES = {
  per: 'PERSON',
  team: 'Captain + up to 3 members',
};

/**
 * WhatsApp groups. A pass's buyers see the links of its groups after they say they filled the form,
 * on their registration while it waits, and on their ticket once approved.
 * EDIT HERE ONLY to change a link.
 */
export interface Group {
  label: string;
  url: string;
}
export const GROUPS = {
  tech: { label: 'TECH EVENTS', url: 'https://chat.whatsapp.com/IkBcaRulXZRA7UXuWRlejm' },
  paper: { label: 'PAPER PRESENTATION', url: 'https://chat.whatsapp.com/LpKt1F02WbbLoUouALtpUn' },
  nontech: { label: 'NON-TECH EVENTS', url: 'https://chat.whatsapp.com/CSHg9K3y3nVHqWpVQvUfFO' },
  workshop: { label: 'WORKSHOP', url: 'https://chat.whatsapp.com/Fqf7QJTQ0kSGo3HP3RcvL1' },
  hackathon: { label: 'HACKATHON', url: 'https://chat.whatsapp.com/BwZMNjWCjO52ImHT7LvKmQ' },
  flagship: { label: 'FLAGSHIP', url: 'https://chat.whatsapp.com/KO8ym1iBof9JMg3e7mqBYL' },
} satisfies Record<string, Group>;

const GROUPS_OF: Record<PassId | 'workshop', Group[]> = {
  tech: [GROUPS.tech, GROUPS.paper],
  'non-tech': [GROUPS.nontech],
  'tech-non-tech': [GROUPS.tech, GROUPS.paper, GROUPS.nontech],
  'workshop-docker': [GROUPS.workshop],
  'workshop-ai': [GROUPS.workshop],
  workshop: [GROUPS.workshop], // the older single Workshop Pass (no longer sold)
  hackathon: [GROUPS.hackathon],
  flagship: [GROUPS.flagship],
};

/** The WhatsApp groups of one or more passes (by pass id), without repeats. */
export function groupsFor(ids: (string | null | undefined)[]): Group[] {
  const out: Group[] = [];
  for (const id of ids) {
    for (const g of GROUPS_OF[id as PassId] || []) if (!out.includes(g)) out.push(g);
  }
  return out;
}

export const formUrl = (p: Pass) => `https://docs.google.com/forms/d/${p.formId}/viewform`;

export const passById = (id: string | null | undefined) => PASSES.find((p) => p.id === id) || null;

const PASS_OF: Partial<Record<EventCategory, PassId>> = { tech: 'tech', non: 'non-tech', hack: 'hackathon', flag: 'flagship' };
const slug = (s: string) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** The pass an event needs (by id or title), or null (a general REGISTER button). */
export function passForEvent(name: string | null | undefined): Pass | null {
  if (!name) return null;
  const e = EVENTS.find((x) => x.t === name || x.id === name || x.id === slug(name));
  return e ? passById(e.c === 'ws' ? e.id : PASS_OF[e.c]) : null;
}
