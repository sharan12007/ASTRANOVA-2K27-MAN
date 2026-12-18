import { mailLinks } from '@/lib/mail';

/**
 * Sponsor slots shown as holographic profile cards.
 * Put a real logo URL in `logo` and it replaces the placeholder.
 */
export interface Sponsor {
  tier: string;
  name: string;
  handle: string;
  status: string;
  logo: string;
}

export const SPONSORS: Sponsor[] = [
  { tier: 'TITLE SPONSOR', name: 'YOUR BRAND', handle: 'yourbrand', status: 'SLOT OPEN', logo: '' },
  { tier: 'HACKATHON PARTNER', name: 'YOUR BRAND', handle: 'yourbrand', status: 'SLOT OPEN', logo: '' },
  { tier: 'PRIZE PARTNER', name: 'YOUR BRAND', handle: 'yourbrand', status: 'SLOT OPEN', logo: '' },
  { tier: 'WORKSHOP PARTNER', name: 'YOUR BRAND', handle: 'yourbrand', status: 'SLOT OPEN', logo: '' },
  { tier: 'BRAND PARTNER', name: 'YOUR BRAND', handle: 'yourbrand', status: 'SLOT OPEN', logo: '' },
  { tier: 'YOUR LOGO HERE', name: 'BECOME A SPONSOR', handle: 'astranova2k27', status: 'NOW ACCEPTING', logo: '' },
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
