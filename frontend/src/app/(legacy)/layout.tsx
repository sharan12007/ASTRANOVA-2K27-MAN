import type { ReactNode } from 'react';

/** Bare layout for legacy URLs that only redirect. */
export default function LegacyLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
