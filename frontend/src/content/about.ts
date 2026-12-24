/** "Player briefing" section on the home page (between the ticker and the events). */
export const ABOUT = {
  kicker: 'PLAYER BRIEFING',
  lead:
    'ASTRANOVA 2K27 is a two-day IT technical symposium at Coimbatore Institute of Technology, ' +
    'welcoming UG and PG students from all disciplines and from colleges across Tamil Nadu. ' +
    'Compete, collaborate and learn through technical competitions, game-based coding challenges, a hackathon, ' +
    'a paper presentation and two hands-on workshops, plus non-technical events and our flagship event.',
  /** Quick facts shown as tiles under the text. */
  facts: [
    { k: 'WHEN', v: '08–09 JAN 2027', s: 'Check-in opens 8:30 AM on Day 1' },
    { k: 'WHERE', v: 'CIT COIMBATORE', s: 'Coimbatore Institute of Technology' },
    { k: 'MISSIONS', v: '5 TRACKS', s: 'Tech · Non-tech · Hackathon · Workshop · Flagship' },
    { k: 'ENTRY', v: 'ONE TEAM PASS', s: 'Captain + up to 3 members, one QR for the team' },
  ],
} as const;
