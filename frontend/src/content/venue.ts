/** Venue details for the footer map block. Address checked against cit.edu.in (21 Dec 2026). */
const QUERY = 'Coimbatore Institute of Technology, Coimbatore';

export const VENUE = {
  name: 'Coimbatore Institute of Technology',
  lines: ['Avinashi Road, Civil Aerodrome Post', 'Coimbatore, Tamil Nadu 641014'],
  /** Opens the place in Google Maps (app on phones, new tab on desktop). */
  mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(QUERY)}`,
  /** Keyless Google Maps embed, used only as a preview. */
  embedUrl: `https://www.google.com/maps?q=${encodeURIComponent(QUERY)}&z=15&output=embed`,
} as const;
