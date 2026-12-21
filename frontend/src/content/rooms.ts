/**
 * Rooms for "My schedule" on the team page. EDIT HERE ONLY: event id → where it happens.
 * Events not listed here show "ROOM TO BE ANNOUNCED".
 * (Event ids are the ones in events.ts, e.g. 'escape-room', 'hackathon'.)
 */
export const ROOMS: Record<string, string> = {
  hackathon: 'ROUND 1 ONLINE · FINAL: ROOM TO BE ANNOUNCED',
};

export const roomOf = (eventId: string) => ROOMS[eventId] || 'ROOM TO BE ANNOUNCED';
