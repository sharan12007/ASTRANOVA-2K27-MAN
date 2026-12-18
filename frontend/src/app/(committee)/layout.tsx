import type { ReactNode } from 'react';
import { Fonts } from '@/components/shared/Fonts';
import '@/styles/committee.css';
import { MARK_VISIT } from '@/lib/visit';

export { viewport } from '@/lib/seo';

/** Root layout for the committee page (no loader, so the body starts as "started"). */
export default function CommitteeLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <script dangerouslySetInnerHTML={{ __html: MARK_VISIT }} />
        <Fonts />
      </head>
      <body className="started">{children}</body>
    </html>
  );
}
