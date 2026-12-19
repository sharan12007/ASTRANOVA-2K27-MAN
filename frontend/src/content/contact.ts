/** Contact us page (participants only). Sponsors use the "Become a Sponsor" button instead. */
export const QUERIES_EMAIL = 'queries@astranova2k27.com';

/** Student coordinators shown in the footer and on the Contact us page. */
export const COORDINATORS = [
  { name: 'Viviyana', phone: '+91 82709 79321' },
  { name: 'Monasree', phone: '+91 79043 15248' },
] as const;

export const telHref = (phone: string) => 'tel:' + phone.replace(/[^+\d]/g, '');

/**
 * Where the form is delivered. FormSubmit (free, no account) emails each message to QUERIES_EMAIL.
 * The first message sends an activation email to that mailbox: open it and click "Activate Form" once.
 * After activation FormSubmit also gives a random alias you can use here instead of the address.
 */
export const CONTACT_ENDPOINT = `https://formsubmit.co/ajax/${QUERIES_EMAIL}`;
