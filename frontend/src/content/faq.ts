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
      'Day 1 is on 8 January 2027 and Day 2 on 9 January 2027, at Coimbatore Institute of Technology, Coimbatore. The Hackathon is on Day 1, 8 January.',
    ],
  },
  {
    q: 'I BOUGHT A PASS. DO I PAY AGAIN FOR EACH EVENT?',
    a: [
      'No. You pay only once, for the pass. There is no separate fee for any event in it.',
      'Tech Pass: every technical event. Non-Tech Pass: every non-technical event. Tech + Non-Tech Pass: both. Hackathon Pass: the Hackathon.',
      'Some events run at the same time, so check the schedule before you choose.',
    ],
  },
  {
    q: 'I PAID FOR MY PASS. AM I REGISTERED FOR THE EVENTS?',
    a: [
      'Not yet. One free but compulsory step is left: choosing your players.',
      'Once your payment is approved, the captain opens the team page, selects each event you want and ticks which teammates play. Until then, you are not in the event.',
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
      'There is only one round: 8 January, 9:00 AM to 5:00 PM. Pick a problem statement from our sponsors and the organising team, build a working prototype with mentors to guide you, and present it to a jury. Problem statements are released between 9:00 and 9:15 AM that day.',
      'Domains: ' + HACK_DOMAINS.join(', ') + '.',
    ],
  },
  {
    q: 'WHAT ARE THE WORKSHOPS ABOUT?',
    a: [
      'There are two workshops on Day 2 (9 January), 2:30 to 4:00 PM, both at the same time:',
      '1. Docker & Kubernetes – Containerization and Deployment.',
      '2. All About LLMs & Introduction to Agentic AI, with a hands‑on demonstration of building a basic AI‑powered chatbot.',
      'Each workshop has its own pass, ₹150 per person, and each person can join only one. In a team, different members can take different workshops.',
    ],
  },
];
