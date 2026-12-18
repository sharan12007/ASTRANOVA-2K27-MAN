import type { MetadataRoute } from 'next';
import { SITE } from '@/content/site';

export const dynamic = 'force-static';

/** Public pages, at the same URLs the site has always used. */
export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return [
    { url: `${SITE.url}/`, lastModified, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE.url}/about.html`, lastModified, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${SITE.url}/passes.html`, lastModified, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${SITE.url}/committee.html`, lastModified, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${SITE.url}/contact.html`, lastModified, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${SITE.url}/privacy-policy/`, lastModified, changeFrequency: 'yearly', priority: 0.3 },
  ];
}
