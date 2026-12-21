import { SITE, abs } from '@/content/site';
import { FAQS } from '@/content/faq';

/** 'WHO CAN PARTICIPATE?' → 'Who can participate?' (each sentence capitalised). */
const sentenceCase = (s: string) =>
  s.toLowerCase().replace(/(^|[.?!]\s+)([a-z])/g, (_m, p: string, c: string) => p + c.toUpperCase());

/** schema.org data for the home page: WebSite, Organization, the EducationEvent and its FAQ. */
export function homeStructuredData() {
  const place = {
    '@type': 'Place',
    name: SITE.venue.name,
    address: {
      '@type': 'PostalAddress',
      streetAddress: SITE.venue.streetAddress,
      addressLocality: SITE.venue.locality,
      postalCode: SITE.venue.postalCode,
      addressRegion: SITE.venue.region,
      addressCountry: SITE.venue.country,
    },
  };
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: SITE.name,
      alternateName: ['Astranova', 'ASTRANOVA 2K27', 'Astranova CIT'],
      url: abs('/'),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      '@id': abs('/#org'),
      name: SITE.name,
      alternateName: 'Astranova',
      url: abs('/'),
      logo: { '@type': 'ImageObject', url: abs(SITE.logo), width: 600, height: 600 },
      image: abs(SITE.logo),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'EducationEvent',
      name: SITE.name,
      alternateName: 'Astranova 2K27 National Level Technical Symposium',
      description:
        'A two-day national level technical symposium for UG and PG students at Coimbatore Institute of Technology, Coimbatore, with a hackathon, capture the flag, competitive programming, paper presentation, a hands-on workshop and non-technical games.',
      startDate: SITE.startDate,
      endDate: SITE.endDate,
      eventStatus: 'https://schema.org/EventScheduled',
      eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      location: place,
      image: [abs(SITE.ogImage.url), abs(SITE.logo)],
      organizer: { '@type': 'Organization', name: `${SITE.name}, ${SITE.venue.name}`, url: abs('/') },
      url: abs('/'),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: FAQS.map((f) => ({
        '@type': 'Question',
        name: sentenceCase(f.q),
        acceptedAnswer: { '@type': 'Answer', text: f.a.join(' ') },
      })),
    },
  ];
}
