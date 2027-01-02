import { mailLinks } from '@/lib/mail';

/**
 * Confirmed sponsors, shown as cards under the Become a Sponsor button.
 * Details are as each sponsor gave them; leave out what a sponsor has not given and its row is not shown.
 * Logos live in `public/img/sponsors/`.
 */
export interface Sponsor {
  name: string;
  /** What they do, in their own words. */
  line: string;
  logo: { src: string; width: number; height: number };
  address?: string[];
  phones?: string[];
  /** The first one is where the CONTACT button writes. */
  emails: [string, ...string[]];
  /** Web addresses without https://. The first one is also shown beside the CONTACT button. */
  sites: [string, ...string[]];
}

export const SPONSORS: Sponsor[] = [
  {
    name: 'Rhythm Car Decors',
    line: 'Car Decors | Alignment | Body Shop | Service Station',
    logo: { src: '/img/sponsors/rhythm.webp', width: 720, height: 299 },
    address: ['No.93-1/2, Vidhya Nagar,', 'Near Bharat Petrol Punk,', 'Perundurai Road, Thindal Medu,', 'Erode - 638 009.'],
    emails: ['erodebranch@rhythmgroup.in'],
    sites: ['www.rhythmgroup.in', 'www.webastosunroof.in'],
  },
  {
    name: 'Dare2Roam Holidays',
    line: 'We take care of your trip',
    logo: { src: '/img/sponsors/dare2roam.webp', width: 760, height: 625 },
    address: ['818, VKK Menon Rd, Siddhapudur,', 'New Siddhapudur, Coimbatore,', 'Tamil Nadu 641044'],
    phones: ['+91 83000 82588', '+91 63824 47297', '+91 63827 22325'],
    emails: ['d2rholidays@gmail.com', 'ops.dare2roamholidays@gmail.com'],
    sites: ['www.d2rholidays.com'],
  },
  {
    name: 'Data & AI Pros',
    line: 'Structured, mentor-led training for real careers in Data & AI',
    logo: { src: '/img/sponsors/data-ai-pros.webp', width: 640, height: 528 },
    emails: ['chozhan@data-and-ai.pro'],
    sites: ['data-and-ai.pro'],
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
