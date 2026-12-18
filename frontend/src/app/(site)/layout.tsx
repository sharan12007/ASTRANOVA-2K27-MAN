import type { ReactNode } from 'react';
import { Fonts } from '@/components/shared/Fonts';
import { MARK_VISIT } from '@/lib/visit';

export { viewport } from '@/lib/seo';

/** Root layout for the simple content pages (About, Privacy Policy, Profile). Each page imports its own stylesheet. */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <script dangerouslySetInnerHTML={{ __html: MARK_VISIT }} />
        <Fonts />
      </head>
      <body>{children}</body>
    </html>
  );
}
