/** The schedule ("world map"): per day, separate tech and non-tech timelines; nodes open the event's briefing. */
export interface ScheduleNode {
  evd?: string;
  time: string;
  title: string;
  text: string;
  boss?: boolean;
}
export interface ScheduleDay {
  id: string;
  tab: string;
  tracks: Record<'tech' | 'non', ScheduleNode[]>;
}

/** The two separate timelines shown in the schedule. */
export type ScheduleTrack = 'tech' | 'non';
export const TRACKS: { id: ScheduleTrack; tab: string }[] = [
  { id: 'tech', tab: 'TECH EVENTS' },
  { id: 'non', tab: 'NON-TECH EVENTS' },
];

const n = (time: string, title: string, text: string, evd?: string, boss?: boolean): ScheduleNode => ({
  time,
  title,
  text,
  ...(evd ? { evd } : {}),
  ...(boss ? { boss } : {}),
});

/**
 * Timetable from the official ASTRANOVA 2K27 event timetable (all times IST, rooms to be announced).
 * Each day has a tech timeline and a non-tech timeline. `evd` opens that event's briefing.
 */
export const SCHEDULE: ScheduleDay[] = [
  {
    id: '1',
    tab: 'PRE · 03 JAN',
    tracks: {
      tech: [
        n(
          'ONLINE · 03 JAN 2027',
          'HACKATHON · ROUND 1',
          'Pick a problem statement from our sponsors and the organising team and build a working prototype from anywhere. The top 10 teams reach the offline final on Day 2.',
          'hackathon',
          true,
        ),
      ],
      non: [
        n(
          'DAY 01 · 08 JAN 2027',
          'NON-TECH EVENTS START ON DAY 01',
          'There are no non-technical events before the symposium. Pick Day 01 or Day 02 above to see them.',
        ),
      ],
    },
  },
  {
    id: '2',
    tab: 'DAY 01 · 08 JAN',
    tracks: {
      tech: [
        n(
          '8:30-9:15 AM',
          'CHECK-IN',
          'Participants are allowed in only during this check-in window. Check-in is strict so every event starts on time and everyone can attend the valedictory.',
        ),
        n('9:15-10:00 AM', 'INAUGURATION', 'Opening ceremony for all participants.'),
        n(
          'FROM 10:00 AM',
          'PAPER PRESENTATION',
          'Presentations run until every team has presented.',
          'paper-presentation',
        ),
        n(
          '10:00-11:15 AM',
          'COMPETITIVE PROGRAMMING · ROUND 1',
          'HackerRank Desktop app, 75 minutes. Top performers go to Round 2 on Day 02.',
          'competitive-programming',
        ),
        n('10:00-10:55 AM', 'CRAZIEST WEBSITE WINS · ROUND 1', 'Chaos Build.', 'craziest-website-wins'),
        n(
          '11:05 AM-12:05 PM',
          'CRAZIEST WEBSITE WINS · ROUND 2',
          'Final Twist for the finalists.',
          'craziest-website-wins',
        ),
        n('12:05-12:35 PM', 'LUNCH BREAK', '30 minutes.'),
        n('12:35-2:05 PM', 'SYNTAX SPEEDWAY · ROUND 1', 'Qualifying Lap. The Day 01 main event.', 'syntax-speedway'),
        n('2:15-3:45 PM', 'SYNTAX SPEEDWAY · GRAND FINAL', 'Grand Final Lap, then results.', 'syntax-speedway', true),
        n('2:15-2:54 PM', 'BOMB DIFFUSE · ROUND 1', 'Briefing, then Bombs 1 and 2.', 'bomb-diffuse'),
        n('3:05-3:45 PM', 'BOMB DIFFUSE · ROUND 2', 'Bombs 3 and 4, then results.', 'bomb-diffuse', true),
      ],
      non: [
        n(
          '8:30-9:15 AM',
          'CHECK-IN',
          'Participants are allowed in only during this check-in window. Check-in is strict so every event starts on time and everyone can attend the valedictory.',
        ),
        n('9:15-10:00 AM', 'INAUGURATION', 'Opening ceremony for all participants.'),
        n(
          '10:00 AM-12:00 PM',
          'ANIME QUIZ',
          'Opening Arc quiz, then the Character Reveal final and results.',
          'anime-quiz',
          true,
        ),
        n(
          '10:00-11:08 AM',
          'CARROM · ROUNDS 1 AND 2',
          'Singles and Doubles in parallel, with re-entry matches.',
          'carrom-challenge',
        ),
        n('11:08-11:40 AM', 'CARROM · QUARTER AND SEMI-FINALS', 'Singles and Doubles.', 'carrom-challenge'),
        n(
          '11:40 AM-12:00 PM',
          'CARROM · FINALS',
          'Singles and Doubles finals, then results.',
          'carrom-challenge',
          true,
        ),
        n('1:30-2:10 PM', 'IPL AUCTION · ROUND 1', 'Quiz in the auditorium.', 'ipl-auction'),
        n(
          '2:00-4:00 PM',
          'SYNC AND CONQUER',
          'Rubber-band cup pyramid, then the straw ball relay and results.',
          'rubber-band-mission',
          true,
        ),
        n(
          '2:10-4:00 PM',
          'IPL AUCTION · ROUND 2',
          'Live auction in Panel 1 and Panel 2, then results.',
          'ipl-auction',
          true,
        ),
      ],
    },
  },
  {
    id: '3',
    tab: 'DAY 02 · 09 JAN',
    tracks: {
      tech: [
        n(
          '8:30-10:00 AM',
          'CHECK-IN',
          'Check-in desk for Day 02 participants.',
        ),
        n(
          '9:00 AM-5:30 PM',
          'HACKATHON · OFFLINE FINAL',
          'Top 10 teams. Intermediate review 12:00-1:00 PM, final review 4:30-5:30 PM. Hackathon results are released after the final review, based on the review.',
          'hackathon',
          true,
        ),
        n(
          '10:00-11:15 AM',
          'COMPETITIVE PROGRAMMING · ROUND 2',
          'Top performers from Round 1.',
          'competitive-programming',
          true,
        ),
        n(
          '10:00-11:30 AM',
          'CAPTURE THE FLAG · ROUND 1',
          'Reverse engineering, forensics and binary exploitation.',
          'capture-the-flag',
        ),
        n('11:40 AM-1:10 PM', 'CAPTURE THE FLAG · ROUND 2', 'Top 10 teams, then results.', 'capture-the-flag', true),
        n('11:40-11:55 AM', 'IMPOSTER: CODE · BRIEFING', 'Briefing and practice round.', 'imposter-the-code'),
        n('11:55 AM-1:10 PM', 'IMPOSTER: CODE · ROUNDS 1-3', '25 minutes each.', 'imposter-the-code'),
        n('1:10-1:40 PM', 'LUNCH BREAK', '30 minutes.'),
        n(
          '1:40-2:30 PM',
          'IMPOSTER: CODE · ROUNDS 4-5',
          '25 minutes each, only if the team count needs them.',
          'imposter-the-code',
        ),
        n('2:15-3:45 PM', 'COMIC CODE', 'Chapters 1 to 5 with the Plot Twist, then results.', 'comic-codex', true),
        n(
          '2:30-3:05 PM',
          'IMPOSTER: CODE · REVEAL',
          'The Imposters are revealed, then results.',
          'imposter-the-code',
          true,
        ),
        n(
          '2:30-4:00 PM',
          'WORKSHOP · DOCKER & KUBERNETES',
          'Containerization and Deployment. Runs at the same time as the other workshop: pick one.',
          'workshop-docker',
        ),
        n(
          '2:30-4:00 PM',
          'WORKSHOP · LLMS & AGENTIC AI',
          'All About LLMs & Introduction to Agentic AI. Runs at the same time as the other workshop: pick one.',
          'workshop-ai',
        ),
        n('4:15 PM', 'VALEDICTORY', 'Prize distribution for all events.', undefined, true),
      ],
      non: [
        n(
          '8:30-10:00 AM',
          'CHECK-IN',
          'Check-in desk for Day 02 participants.',
        ),
        n('9:00 AM-12:30 PM', 'ESCAPE ROOM · SESSION 1', '12 teams. Three chambers, 25 minutes per team.', 'escape-room'),
        n(
          '9:00 AM-12:00 PM',
          'BLINDFOLD MAZE',
          'Briefing, then 10-minute games, then results.',
          'blindfold-maze',
          true,
        ),
        n('1:10-1:40 PM', 'LUNCH BREAK', '30 minutes.'),
        n('1:30-4:00 PM', 'ESCAPE ROOM · SESSION 2', '10 teams, then results.', 'escape-room', true),
        n(
          '2:00-4:00 PM',
          'GUESS THE OBJECT',
          'Touch Box, Shake and Weigh, then Describe and Draw, and results.',
          'guess-the-object',
          true,
        ),
        n('4:15 PM', 'VALEDICTORY', 'Prize distribution for all events.', undefined, true),
      ],
    },
  },
];
