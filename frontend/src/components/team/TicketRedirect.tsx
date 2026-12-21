'use client';

import { useEffect } from 'react';

/** Old ticket links now open the team page (one team QR). */
export function TicketRedirect() {
  useEffect(() => {
    location.replace('/team' + location.search);
  }, []);
  return (
    <p>
      <a href="/team">Open your team</a>
    </p>
  );
}
