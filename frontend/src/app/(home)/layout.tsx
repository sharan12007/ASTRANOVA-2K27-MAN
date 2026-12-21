import type { ReactNode } from 'react';
import { Fonts } from '@/components/shared/Fonts';
import { Analytics } from '@/components/shared/Analytics';
import '@/styles/home.css';
import { SKIP_LOADER } from '@/lib/visit';

export { viewport } from '@/lib/seo';

/**
 * The boot loader plays when someone opens the site from a link (or types the address) and on every
 * refresh. It is skipped when they reach the home page from inside the site (Home link, logo, any
 * page link, back button). See src/lib/visit.ts. The class is set before the first paint, so no flash.
 */
/** Root layout for the home page. The body starts "locked" until the loader hands over. */
export default function HomeLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <Fonts />
        <Analytics />
        <script dangerouslySetInnerHTML={{ __html: SKIP_LOADER }} />
      </head>
      <body className="locked">{children}</body>
    </html>
  );
}
