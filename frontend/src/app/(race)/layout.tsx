import type { ReactNode } from 'react';
import { Analytics } from '@/components/shared/Analytics';
import '@/styles/speedway.css';

export { viewport } from '@/lib/seo';

/** Root layout for the Syntax Speedway race: its own look, its own fonts. */
export default function RaceLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font -- drawn on a canvas by family name too */}
        <link href="https://fonts.googleapis.com/css2?family=Bungee&family=JetBrains+Mono:wght@500;600;800&family=Lexend:wght@400;500;600;700&display=swap" rel="stylesheet" />
        <Analytics />
      </head>
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
