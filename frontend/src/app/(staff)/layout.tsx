import type { ReactNode } from 'react';
import { Fonts } from '@/components/shared/Fonts';
import { Analytics } from '@/components/shared/Analytics';
import '@/styles/app.css';

export { viewport } from '@/lib/seo';

/**
 * Root layout for the team, scanner, results and admin pages. These pages update by themselves:
 * every change saved anywhere (a payment approved, a check-in, a result) shows within a second.
 */
export default function StaffLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <Fonts />
        <Analytics />
      </head>
      <body>{children}</body>
    </html>
  );
}
