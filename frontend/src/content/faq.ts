import { HACK_DOMAINS } from './events';

/** Frequently asked questions. Each answer is a list of lines (rendered with <br>). Also used for FAQPage structured data. */
export interface Faq {
  q: string;
  a: string[];
}

export const FAQS: Faq[] = [
  {
    q: 'WHO CAN PARTICIPATE?',
    a: [
      'Undergraduate (UG) and postgraduate (PG) students from all disciplines. We expect more than 1,200 students from colleges across Tamil Nadu.',
    ],
  },
  {
    q: 'WHEN AND WHERE IS IT?',
    a: [
      'Day 1 is on 8 January 2027 and Day 2 on 9 January 2027, at Coimbatore Institute of Technology, Coimbatore. Hackathon Round 1 runs online on 3 January 2027, so you can take part from anywhere.',
    ],
  },
  {
    q: 'WHAT TEAM SIZES ARE ALLOWED?',
    a: [
      'Paper Presentation: 1 to 4.',
      'Imposter: Code: 4. Syntax Speedway: 2 to 4.',
      'Craziest Website Wins: 2 to 3. Capture The Flag: exactly 2.',
      'Hackathon: 3 to 4. Flagship (Survival Syndicate): 3 to 4.',
      'Bomb Diffuse and Comic Code: 3.',
      'Competitive Programming: individual, every member enters on their own.',
      'Non-tech: Anime Quiz, Sync And Conquer, IPL Auction and Blindfold Maze: 3. Escape Room: 3 to 4. Guess The Object: 2 to 3. Carrom: Singles or Doubles.',
    ],
  },
  {
    q: 'MY TEAM SIZE DOES NOT MATCH AN EVENT. HOW DO WE PLAY?',
    a: [
      'When you register, you pick which members of your team play each event, up to that event’s team size.',
      'A team may play with fewer members on the day, but not with new ones.',
    ],
  },
  {
    q: 'HOW DOES THE HACKATHON WORK?',
    a: [
      'Round 1 is online on 3 January: pick a problem statement from our sponsors and the organising team and build a working prototype. The top 10 teams come to campus on 9 January for the final, where they get a new problem statement, mentors to guide them, and a jury to present to.',
      'Domains: ' + HACK_DOMAINS.join(', ') + '.',
    ],
  },
  {
    q: 'WHAT IS THE WORKSHOP ABOUT?',
    a: [
      'A hands‑on session on Day 2, led by an industry or academic expert, on a current technology. The topic and resource person will be announced in due course.',
    ],
  },
];
