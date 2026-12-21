import type { Metadata, Viewport } from 'next';
import { SITE, abs } from '@/content/site';

/** Metadata shared by every page: favicons, manifest, Open Graph image and Twitter card. */
export function pageMetadata(opts: {
  title: string;
  description: string;
  path: string;
  ogTitle?: string;
  ogDescription?: string;
  noindex?: boolean;
}): Metadata {
  const ogTitle = opts.ogTitle ?? opts.title;
  const ogDescription = opts.ogDescription ?? opts.description;
  return {
    metadataBase: new URL(SITE.url),
    title: opts.title,
    description: opts.description,
    applicationName: SITE.name,
    alternates: { canonical: opts.path },
    robots: opts.noindex ? { index: false, follow: true } : { index: true, follow: true },
    icons: {
      // Google Search shows the first rel="icon" it can use: square, a multiple of 48px.
      icon: [
        { url: '/favicon-48x48.png', sizes: '48x48', type: 'image/png' },
        { url: '/favicon-96x96.png', sizes: '96x96', type: 'image/png' },
        { url: '/favicon-192x192.png', sizes: '192x192', type: 'image/png' },
        { url: '/favicon.ico', sizes: '16x16 32x32 48x48' },
        { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
        { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      ],
      apple: '/apple-touch-icon.png',
    },
    manifest: '/site.webmanifest',
    openGraph: {
      type: 'website',
      url: opts.path,
      siteName: SITE.name,
      locale: 'en_IN',
      title: ogTitle,
      description: ogDescription,
      images: [
        { url: SITE.ogImage.url, width: SITE.ogImage.width, height: SITE.ogImage.height, alt: SITE.ogImage.alt },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: ogTitle,
      description: ogDescription,
      images: [abs(SITE.ogImage.url)],
    },
  };
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: SITE.themeColor };
