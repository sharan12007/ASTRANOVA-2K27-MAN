/** "Player briefing" section on the home page (between the ticker and the events). */
export const ABOUT = {
  kicker: 'PLAYER BRIEFING',
  lead:
    'ASTRANOVA 2K27 is a two-day student technical symposium at Coimbatore Institute of Technology, ' +
    'welcoming more than 1,200 UG and PG students from all disciplines and from colleges across Tamil Nadu. ' +
    'Compete, collaborate and learn through technical competitions, game-based coding challenges, a hackathon, ' +
    'a paper presentation and a hands-on workshop, plus non-technical events and Golden Byte, one of the ' +
    'biggest crowd-pullers of the symposium.',
  stats: [
    { count: 1200, suffix: '+', label: 'PLAYERS' },
    { count: 20, suffix: '', label: 'EVENTS' },
    { count: 2, suffix: '', label: 'DAYS OF PLAY' },
    { count: 10, suffix: '', label: 'HACKATHON FINALISTS' },
  ],
} as const;
