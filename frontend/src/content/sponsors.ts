import { mailLinks } from '@/lib/mail';

/**
 * Confirmed sponsors, shown as cards under the Become a Sponsor button. Kept minimal on purpose: logo, name, one short
 * line, website and one contact email. Logos live in `public/img/sponsors/`.
 */
export interface Sponsor {
  name: string;
  /** Area and city, or what they do when they have not given an address. */
  line: string;
  logo: { src: string; width: number; height: number };
  /** Web address without https:// and www. */
  site: string;
  /** Where the CONTACT button writes. */
  email: string;
}

export const SPONSORS: Sponsor[] = [
  {
    name: 'Rhythm Car Decors',
    line: 'Thindal Medu, Erode',
    logo: { src: '/img/sponsors/rhythm.webp', width: 720, height: 299 },
    site: 'rhythmgroup.in',
    email: 'erodebranch@rhythmgroup.in',
  },
  {
    name: 'Dare2Roam Holidays',
    line: 'Siddhapudur, Coimbatore',
    logo: { src: '/img/sponsors/dare2roam.webp', width: 760, height: 625 },
    site: 'd2rholidays.com',
    email: 'd2rholidays@gmail.com',
  },
  {
    name: 'Meticulo.AI',
    line: 'Data & AI consulting',
    logo: { src: '/img/sponsors/meticulo.webp', width: 640, height: 528 },
    site: 'meticulo.ai',
    email: 'chozhan@data-and-ai.pro',
  },
];

/** Mailbox that sponsor enquiries go to. */
export const SPONSOR_EMAIL = 'sponsors@astranova2k27.com';

/** Ready-made enquiry email for a sponsor card (subject + body). */
export function sponsorMail(tier: string) {
  const general = tier === 'YOUR LOGO HERE';
  const role = general ? 'a sponsor' : `the ${tier.toLowerCase().replace(/\b\w/g, c => c.toUpperCase())}`;
  const subject = `Sponsorship enquiry: ASTRANOVA 2K27${general ? '' : ` (${tier})`}`;
  const body = [
    'Hello ASTRANOVA 2K27 team,',
    '',
    `We are interested in partnering with ASTRANOVA 2K27 (8-9 January 2027, Coimbatore Institute of Technology) as ${role}.`,
    '',
    'Company / brand name:',
    'Contact person:',
    'Phone:',
    'Website:',
    '',
    'Please share the sponsorship details and the next steps.',
    '',
    'Thank you.',
  ].join('\n');
  return { subject, body, ...mailLinks(SPONSOR_EMAIL, subject, body) };
}
