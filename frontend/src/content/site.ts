/** Site-wide facts used by metadata, structured data and the sitemap. */
export const SITE = {
  name: 'Astranova 2K27',
  url: 'https://astranova2k27.com',
  /** Event opens 8 Jan 2027, 8:30 AM IST and closes 9 Jan 2027, 7:00 PM IST */
  startDate: '2027-01-08T08:30:00+05:30',
  endDate: '2027-01-09T19:00:00+05:30',
  venue: {
    name: 'Coimbatore Institute of Technology',
    streetAddress: 'Civil Aerodrome Post, Avinashi Road',
    locality: 'Coimbatore',
    postalCode: '641014',
    region: 'Tamil Nadu',
    country: 'IN',
  },
  ogImage: {
    url: '/img/og-image.jpg',
    width: 1200,
    height: 630,
    alt: 'Astranova 2K27 logo. National level technical symposium, 8–9 January 2027, Coimbatore Institute of Technology.',
  },
  logo: '/img/logo.png',
  themeColor: '#04070a',
} as const;

export const abs = (path: string) => SITE.url + path;
