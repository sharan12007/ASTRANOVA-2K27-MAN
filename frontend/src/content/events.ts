/**
 * Every event from the ASTRANOVA 2K27 event plan.
 * Tech details follow the technical events workflow; non-tech details follow the non-technical events workflow.
 * Card: `d` (short line) + foot. Detail view (ENTER): when, team, platform, about, rounds,
 * rules (strings, or [label, text]), judge, tests, split (how bigger teams play).
 */
import type { IconName } from './icons';

export type EventCategory = 'tech' | 'non' | 'ws' | 'hack' | 'flag';

export interface EventRound { n: string; when: string; p?: string }

export interface AstraEvent {
  id: string;
  /** category, drives the filter tabs */
  c: EventCategory;
  /** featured mission: its card gets its own glow (hackathon, flagship, paper presentation, workshop) */
  feat?: 'hack' | 'flag' | 'paper' | 'ws';
  /** pixel icon */
  i: IconName;
  /** title */
  t: string;
  /** one-line description on the card */
  d: string;
  foot?: string;
  team?: string;
  format?: string;
  tag?: string;
  note?: string;
  when?: string;
    platform?: string;
  about: string[];
  /** tracks a team can build in (hackathon) */
  domains?: string[];
  rounds?: EventRound[];
  rulesTitle?: string;
  rules?: (string | [string, string])[];
  example?: [string, string];
  judge?: string;
  tests?: string;
  split?: string;
  /** prize money in rupees: [1st, 2nd] or [1st, 2nd, 3rd] */
  prize?: [number, number] | [number, number, number];
}

/** Total prize pool shown on the home page. */
export const PRIZE_POOL = 100000;
/** "₹1,00,000" (Indian digit grouping) */
export const rupees = (n: number) => '₹' + n.toLocaleString('en-IN');

const FEWER = 'A team may play with fewer members on the day, but not with new ones.';
const WORKSHOP_RULES = ['Both workshops run at the same time, so each person can join only one.', 'Each workshop has its own pass, per person. It opens only that workshop.', 'In a team, different members can take different workshops.'];
/** Hackathon tracks, as on the AstraHack poster. Shown on the event card, in the briefing, the About page and the FAQ. */
export const HACK_DOMAINS = ['AI & Machine Learning', 'Web3 & Blockchain', 'Full Stack & Cloud', 'Cybersecurity', 'FinTech'];
export const EVENTS: AstraEvent[] = [
  {id:'hackathon', prize:[15000, 10000, 5000], c:'hack', feat:'hack', i:'bolt', t:'HACKATHON',
   d:'Pick a sponsor problem statement and build a working prototype online. The top 10 teams battle it out on campus.',
   team:'TEAM 3–4', foot:'TEAM 3–4 · TOP 10 → FINAL', when:'R1: 03 JAN 2027 (ONLINE) · FINAL: 09 JAN 2027',
   about:['The ASTRANOVA 2K27 Hackathon runs in two rounds: an online opening round that teams join from anywhere, and an offline final on campus for the ten strongest teams.'],
   domains: HACK_DOMAINS,
   rounds:[
     {n:'ROUND 1 · ONLINE', when:'PRE‑EVENT · 03 JAN 2027', p:'Teams select a problem statement from a curated set provided by our sponsors and the organising team, and develop a working prototype or solution within the given duration. Submissions are evaluated on innovation, technical feasibility and real‑world impact.'},
     {n:'ROUND 2 · OFFLINE FINAL', when:'DAY 2 · 09 JAN 2027 · 9:00 AM-5:30 PM', p:'Held on campus for the top 10 teams from Round 1. Teams receive a new problem statement on the day and build a complete solution within the event duration. Mentors are available to guide teams, and the final solutions are presented to a jury panel.'}
   ],
   rules:['Problem statements are contributed by our sponsors and the organising team.', 'Teams of 3 or 4 members (a captain and 2 or 3 members).', 'The top 10 teams from Round 1 qualify for the offline final.', 'A new problem statement is released on the day of the final.', 'Mentors guide the teams during the final round.'],
   judge:'Round 1: innovation, technical feasibility and real‑world impact. Final: judged by a jury on innovation, implementation and presentation.'},

  {id:'flagship', prize:[8000, 6000], c:'flag', feat:'flag', i:'crown', t:'SURVIVAL SYNDICATE',
   d:'Survive The Oxygen Rush, then unmask the secret Imposter team in a 2-hour game of trust, strategy and betrayal.',
   team:'TEAM 3–4', foot:'TEAM 3–4 · TOP 6 → FINAL', when:'ROUND 1: DAY 1 · 08 JAN 2027 | SESSION 1: 10:00 AM-12:30 PM | SESSION 2: 2:00-4:30 PM | ROUND 2 (FINAL): DAY 2 · 09 JAN 2027 · 1:30-4:15 PM', platform:'EVENT WEBSITE',
   about:['Survival Syndicate is the flagship of ASTRANOVA 2K27: a team-based strategy, survival and mystery game inspired by Among Us, played in two rounds: The Oxygen Rush and Predator’s Pursuit.', 'Round 1, The Oxygen Rush, is a survival race for up to 20 teams. The 6 strongest survivors reach Round 2, Predator’s Pursuit, where one team is secretly made the Imposter and the other five become Guardians.', 'The ultimate twist: Guardians must work together to catch the Imposter, but only one Guardian team can become the overall champion.'],
   rounds:[
     {n:'ROUND 1 · THE OXYGEN RUSH', when:'DAY 1 · 08 JAN 2027 · 10:00 AM-12:30 PM & 2:00-4:30 PM', p:'Every team gets a digital oxygen tank of 110 units that drops by 1 every minute, and a coin wallet. Earn coins in two online mini-games, buy one entry token per wave at the Continental Room, and play physical challenges to win up to 30 extra oxygen. Three 35-minute waves. A team at zero oxygen is out.'},
     {n:'ROUND 2 · PREDATOR’S PURSUIT (FINAL)', when:'DAY 2 · 09 JAN 2027 · 1:30-4:15 PM · 6 TEAMS', p:'One team is secretly the Imposter, five are Guardians. Through secret roles, strategic interactions, unexpected twists and elimination meetings, the Guardians hunt the Imposter while the Imposter creates confusion and survives. It ends with a final tribunal, the Imposter reveal and the winners.'}
   ],
   rules:[
     ['OXYGEN', 'Start with 110 units, lose 1 every minute, earn up to 30 more (140 max). Zero oxygen means instant elimination.'],
     ['COINS', 'Earned in the two online mini-games, each with its own cooldown. Coins buy tokens; only physical games give oxygen.'],
     ['CONTINENTAL ROOM', 'Open 5 minutes each wave. Scan an Easy, Medium or Hard booth QR, pick a game and pay with coins to get a physical token.'],
     ['TOKENS', 'One token per team per wave. Each game session takes exactly 4 teams; a full session closes.'],
     ['WAVES', '5 min buying, 5 min to read your token and reach the station, 20 min physical game, 5 min rest and return.'],
     ['FINAL', 'Guardians catch the Imposter before time runs out; the Imposter hides its identity and survives. Guardians also compete with each other for the top score.']
   ],
   judge:'Round 1: the 6 teams with the most oxygen left at the end of the game reach the final. Final: the Imposter wins by surviving the tribunal; otherwise the Guardian team with the highest score is champion.',
   split:FEWER},

  {id:'workshop-docker', c:'ws', feat:'ws', i:'bulb', t:'DOCKER & KUBERNETES WORKSHOP',
   d:'Containerization and Deployment: a hands‑on workshop on Docker and Kubernetes.',
   foot:'HANDS-ON', when:'DAY 2 · 09 JAN 2027 · 2:30-4:00 PM',
   about:['Docker & Kubernetes – Containerization and Deployment.', 'A hands‑on workshop on packaging applications in containers with Docker and deploying them with Kubernetes.'],
   rules:WORKSHOP_RULES},

  {id:'workshop-ai', c:'ws', feat:'ws', i:'bulb', t:'LLMS & AGENTIC AI WORKSHOP',
   d:'All About LLMs & Introduction to Agentic AI: build a basic AI‑powered chatbot and see how AI agents work.',
   foot:'HANDS-ON', when:'DAY 2 · 09 JAN 2027 · 2:30-4:00 PM',
   about:['All About LLMs & Introduction to Agentic AI.', 'Explore the fundamentals of Large Language Models (LLMs), understanding what they are, how they work, and how they power modern AI applications.', 'The session will include a hands‑on demonstration of integrating an LLM into an application and building a basic AI‑powered chatbot. It will then introduce the concepts of Agentic AI, exploring how AI agents work, interact with tools, and perform tasks autonomously.', 'The workshop aims to provide participants with a practical foundation in LLMs and an introductory understanding of building intelligent, AI‑driven applications.'],
   rules:WORKSHOP_RULES},

  {id:'paper-presentation', prize:[2500, 1000], c:'tech', feat:'paper', i:'doc', t:'PAPER PRESENTATION',
   d:'Present original research and technical ideas to a panel of evaluators, then take their questions.',
   team:'TEAM 1–4', when:'DAY 1 · 08 JAN 2027 · FROM 10:00 AM',
   about:['A platform for students to present original research and technical ideas across emerging areas of engineering and technology.', 'Each team presents its paper before a panel of evaluators, followed by a short question‑and‑answer session. Presentations continue until every registered participant has presented.'],
   rules:['One presentation per team, followed by a short Q&A with the panel.', 'Presentations continue until every registered team has presented.', 'Resource persons for the evaluation panel will be announced in due course.'],
   judge:'Originality, technical depth, clarity and presentation.'},

  {id:'competitive-programming', prize:[3500, 2000], c:'tech', i:'code', t:'COMPETITIVE PROGRAMMING',
   d:'Algorithmic problems of rising difficulty on the HackerRank Desktop app, with a live leaderboard. Two rounds across both days.',
   team:'SOLO', foot:'SOLO · 2 ROUNDS', when:'ROUND 1: DAY 1 · 08 JAN · 10:00–11:15 AM | ROUND 2: DAY 2 · 09 JAN · 10:00–11:15 AM', platform:'HACKERRANK DESKTOP APP',
   about:['A test of algorithmic thinking and coding speed in two rounds on the HackerRank Desktop app: an open Round 1 on Day 1 and a harder Round 2 on Day 2 for the top performers. HackerRank judges every submission automatically.'],
   rounds:[
     {n:'ROUND 1 · 75 MIN', when:'DAY 1 · 08 JAN 2027 · 10:00–11:15 AM', p:'5 problems such as arrays, strings, sorting, greedy and simple maths. Partial-score test cases, so a half-working solution still earns marks. The top performers advance.'},
     {n:'ROUND 2 · FINAL · 75 MIN', when:'DAY 2 · 09 JAN 2027 · 10:00–11:15 AM', p:'4 problems on recursion, dynamic programming, graphs and data structures. The last problem is the hardest and decides close finishes.'}
   ],
   rules:['One system and one HackerRank account per participant, using the email registered on the website.', 'The contest runs in the HackerRank Desktop app, which is installed on the lab systems. No other apps, websites, AI tools, notes or phones.', 'Leaving the HackerRank Desktop app, opening another window or using a phone is a violation. A third violation means disqualification.', 'HackerRank’s plagiarism check flags copied code, and flagged solutions score zero.'],
   judge:'Total HackerRank score, then the time of the last score-improving submission. Round 2 starts from zero and decides 1st and 2nd.',
   split:'Individual event: every member of your team enters on their own.'},

  {id:'craziest-website-wins', prize:[2000, 1000], c:'tech', i:'web', t:'CRAZIEST WEBSITE WINS',
   d:'Build the most unusual website you can, where everyday interactions behave in unexpected ways.',
   team:'TEAM 2–3', when:'DAY 1 · 08 JAN 2027 · 10:00 AM-12:05 PM',
   about:['A creative web development event that rewards imagination over convention: everyday interactions behave in unexpected ways, for example a Submit button that scrolls the page instead of submitting.', 'The site must still let a user finish its task, so the event tests real front-end skill, not only humour.'],
   rounds:[
     {n:'ROUND 1 · CHAOS BUILD', when:'10:00-10:55 AM', p:'Each team draws a theme card and 2 twist cards that must appear in the site, then has 50 minutes to build.'},
     {n:'ROUND 2 · FINAL TWIST', when:'11:05 AM-12:05 PM · TOP 8', p:'Finalists draw one new twist card, add it in 30 minutes, then give a 3-minute live demo.'}
   ],
   rules:['HTML, CSS and JavaScript; any library loaded from a CDN.', 'The site must be built during the event. No starter templates.', 'Both twist cards must work, and a user must still be able to complete the task.', 'Submit a live link and a GitHub repo through the Google Form before the deadline.'],
   judge:'Creativity 30, originality 20, usability despite the chaos 20, technical execution 20, demo 10.'},

  {id:'imposter-the-code', prize:[2500, 1500], c:'tech', i:'mask', t:'IMPOSTER: CODE',
   d:'A silent deduction game: solve the same code, then vote out the secret Imposter teams whose numbers don’t add up.',
   team:'TEAM 4', when:'DAY 2 · 09 JAN 2027 · 11:40 AM-3:05 PM', platform:'EVENT PORTAL',
   about:['Every team solves the same short code each round. A few teams are secretly made Imposters and shown on the board with a fake answer, and the rest vote out the teams whose numbers do not add up.', 'Imposters are redrawn every round, so every team plays both sides.'],
   rounds:[{n:'PRACTICE ROUND', when:'11:40-11:55 AM'}, {n:'GAME ROUNDS · 25 MIN EACH', when:'3 TO 5 ROUNDS', p:'Secret role, 10 minutes to solve, read the board, vote, then the reveal.'}],
   rules:['Stay silent. No talking or signalling to other teams.', 'Solve in 10 minutes and type both checkpoints and your answer.', 'Read the board: honest numbers fit together, fake numbers do not.', 'Vote once per round. The most-voted teams are out.', 'One audit per game. No AI, compilers or websites.'],
   judge:'Finalists with the most points across all rounds win.',
   split:FEWER},

  {id:'syntax-speedway', prize:[3000, 1500], c:'tech', i:'car', t:'SYNTAX SPEEDWAY',
   d:'The Day 1 main event. Your team is a race car: answer 30 checkpoints a lap, earn coins and buy power-up cards.',
   team:'TEAM 2–4', when:'DAY 1 · 08 JAN 2027 · 12:35-3:45 PM',
   about:['A coding race: each team is a car, clears checkpoints by answering short questions on code, logic, numbers and tech, and earns coins to buy cards that speed it up or slow rivals down.', 'No other tech event runs during the Qualifying Lap, so every Day 1 participant can race.'],
   rounds:[
     {n:'QUALIFYING LAP', when:'12:35-2:05 PM · ALL TEAMS', p:'One 70-minute lap of 30 checkpoints: code, logic, numbers, pictures and tech.'},
     {n:'GRAND FINAL LAP', when:'2:15-3:45 PM · TOP TEAMS', p:'A new 70-minute lap of 30 harder checkpoints for the best teams.'}
   ],
   rules:['All cars wait in the pits and start together after 3, 2, 1.', 'Right answer: 10, 20 or 30 points and as many coins. Wrong answer: a patrol car takes you to the pit shop for 30 seconds.', 'Buy cards with coins, 15 each: Boost, Double, Shield, Reverse, Freeze, Oil Slick and Steal. Every card also has its own cost.', 'Hold at most 2 cards and play at most 1 between checkpoints. You choose the team an attack hits.', 'Stuck for 90 seconds? The Crossroads sells a clue, an easier question or a gamble for coins.'],
   judge:'Points only; coins do not count at the end. The first three to finish a lap get 15, 10 and 5 bonus points. Qualifying Lap points carry into the Grand Final.'},

  {id:'bomb-diffuse', prize:[2000, 1000], c:'tech', i:'bomb', t:'BOMB DIFFUSE',
   d:'Defuse a virtual bomb before the countdown ends. Every correct answer reveals the next wire to cut.',
   team:'TEAM 3', when:'DAY 1 · 08 JAN 2027 · 2:15-3:45 PM',
   about:['A technical quiz dressed as a bomb defusal: teams answer Computer Networks, Operating Systems, DBMS and aptitude questions, and each answer names the next wire to cut before a 6-minute countdown ends.'],
   rounds:[{n:'ROUND 1', when:'ALL TEAMS', p:'Bomb 1 (easy), then Bomb 2 (medium).'}, {n:'ROUND 2', when:'TOP TEAMS', p:'Bomb 3 (hard), then Bomb 4 (expert).'}],
   rules:['Solve together and hand your answer slip to the marshal.', 'Theory question: the option number is the wire. Aptitude question: the last digit of the answer is the wire.', 'Wrong answer: 30 seconds lost.', 'Cut all 6 wires before time runs out. The faster you finish, the more points you get.'],
   judge:'Defused: 100 + 10 per second left. Exploded: 10 per wire cut.',
   split:FEWER},

  {id:'capture-the-flag', prize:[3000, 1500], c:'tech', i:'flag', t:'CAPTURE THE FLAG',
   d:'Solve security puzzles across 12 categories, from web and cryptography to forensics and reverse engineering, to uncover hidden flags.',
   team:'TEAM OF 2 ONLY', when:'DAY 2 · 09 JAN 2027 · 10:00 AM-1:10 PM', platform:'CTFd',
   about:['A jeopardy-style cybersecurity contest: teams solve security puzzles across 12 categories to uncover hidden flags.', 'It runs on a campus CTFd server, in a safe and controlled environment.'],
   rounds:[{n:'ROUND 1 · 1.5 HOURS', when:'10:00-11:30 AM · ALL TEAMS'}, {n:'ROUND 2 · 1.5 HOURS', when:'11:40 AM-1:10 PM · TOP 20 TEAMS'}],
   rules:[['Team size', 'Only teams of exactly 2 people are allowed.'], ['Categories', 'Web, Cryptography, Forensics, Steganography, Network, Reverse Engineering, Binary Exploitation, OSINT, Linux, Programming, Mobile and Miscellaneous.'], 'The top 20 teams from Round 1 play Round 2.', 'Flag format: ASTRA{...}. No hints are given in either round.', 'Attack only the challenge files and servers. Do not share flags or solutions.', 'No AI of any kind is allowed: no chatbots, coding assistants or other AI tools. The internet is allowed for documentation and for tools that do not use AI.'],
   judge:'Ranked on points, with ties broken by the time of the last correct flag. Round 2 starts from zero.',
   split:'Teams of exactly 2 people only. A team of 3 or 4 must pick 2 players for the CTF.'},

  {id:'comic-codex', prize:[2000, 1000], c:'tech', i:'book', t:'COMIC CODE',
   d:'A technical treasure hunt told through a comic book. The answers hide in the dialogue, panels and background.',
   team:'TEAM 3', when:'DAY 2 · 09 JAN 2027 · 2:15-3:45 PM',
   about:['A technical treasure hunt told through an original comic book. Each team gets the story chapter by chapter, and the answers to the technical questions are hidden in the panels: in dialogue, code fragments drawn into the art, background details and visual clues.', '5 chapters, 3 questions each, on C, Python, data structures, networks, DBMS and logic. No phones or internet.'],
   rulesTitle:'HOUSE RULES',
   rules:[
     ['Chapter Lock', 'A team moves to the next chapter only after a coordinator verifies the current one.'],
     ['Cipher Panels', 'Some answers are written in binary, hexadecimal or a simple cipher and must be decoded first.'],
     ['Hidden Easter Eggs', '5 bonus symbols are hidden across the booklet, worth 15 points each.'],
     ['Plot Twist Card', 'Midway through, a Plot Twist card changes one rule of play.'],
     ['Rotating Roles', 'Reader, Decoder and Recorder rotate at every chapter.'],
     ['Hint Tokens', 'Three hint tokens per team, each costing 10 points.'],
     ['Final Panel', 'The last page is blank. Teams that clear Chapter 5 draw the ending; the best ending breaks ties.']
   ],
   judge:'+10 per correct answer, +20 per chapter cleared, −5 per wrong answer. Ranked by points, then by the time Chapter 5 was cleared.',
   split:FEWER},

  /* ---- NON-TECHNICAL EVENTS (from the non-technical events workflow) ---- */
  {id:'anime-quiz', prize:[1500, 500], c:'non', i:'smile', t:'ANIME QUIZ', format:'TEAM OF 3', foot:'TEAM 3 · 2 ROUNDS',
   tag:'Name that character!',
   when:'DAY 1 · 08 JAN 2027 · 10:00 AM-12:00 PM',
   d:'A projected anime quiz, then a Character Reveal final where the earliest correct guess scores the most.',
   about:['A projected anime quiz for teams of 3, then a Character Reveal final where characters appear bit by bit and the earliest correct guess earns the most points.'],
   rounds:[
     {n:'ROUND 1 · OPENING ARC', when:'EVERY TEAM · 30 MIN', p:'30 questions in 3 sets: anime facts, studios and quotes, and opening songs. One Power-Up card scores double on a set.'},
     {n:'ROUND 2 · CHARACTER REVEAL', when:'TOP 8 TEAMS · 30 MIN', p:'16 characters shown in 4 stages, from silhouette to clear picture. Raise your paddle as soon as you know.'}
   ],
   rules:['One member writes or speaks the answer.', 'No phones on the table.', 'English or Japanese names are both accepted.', 'In Round 2 a wrong answer locks your team out of that character.']},

  {id:'carrom-challenge', prize:[1000, 500], c:'non', i:'board', t:'CARROM', format:'SINGLES AND DOUBLES', foot:'SINGLES · DOUBLES',
   tag:'Aim sharp. Strike smart. Win.',
   when:'DAY 1 · 08 JAN 2027 · 10:00 AM-12:00 PM',
   d:'Two knockout tournaments, Singles and Doubles, side by side. Lose early and you can re-enter once.',
   about:['Two knockout tournaments, Singles and Doubles, played side by side on boards we provide. Matches last 10 to 15 minutes.', 'A player or pair who loses in Round 1 or Round 2 may pay once to re-enter. There is no re-entry from the quarter-finals onward.'],
   rounds:[{n:'ROUNDS 1 AND 2', when:'10 MIN MATCHES', p:'Re-entry allowed once.'}, {n:'QUARTER-FINALS', when:'10 MIN'}, {n:'SEMI-FINALS AND FINAL', when:'15 MIN'}],
   rules:['Standard carrom rules; the queen counts only when covered.', 'Pocketing the striker is a foul: one pocketed coin goes back.', 'A side 3 minutes late loses the match.', 'In both finals the covered queen is worth 5 points.']},

  {id:'rubber-band-mission', prize:[1500, 1000], c:'non', i:'cups', t:'SYNC AND CONQUER', format:'TEAM OF 3', foot:'TEAM 3 · 2 ROUNDS',
   tag:'Coordinate. Communicate. Conquer.',
   when:'DAY 1 · 08 JAN 2027 · 2:00-4:00 PM',
   d:'Build a cup pyramid with a rubber band pulled by three strings, then race a straw ball relay.',
   about:['A two-round coordination game for teams of 3. First, the team builds a 15-cup pyramid using only a rubber band pulled by three strings. Then the fastest teams race a straw relay, moving light balls into a container using only straws and airflow.'],
   rounds:[
     {n:'ROUND 1 · RUBBER BAND PYRAMID', when:'EVERY TEAM · 1.5-2 MIN', p:'Build a 5-4-3-2-1 paper-cup pyramid without touching the cups. The fastest teams qualify.'},
     {n:'ROUND 2 · STRAW BALL RELAY', when:'FASTEST TEAMS · 5 MIN', p:'Take turns moving balls into your container with straws. Most balls wins.'}
   ],
   rules:['Each member holds only their own string. Cups may not be touched with hands.', 'A team must complete the full pyramid to qualify.', 'In Round 2, all three members take part in turn, and hands may not be used.']},

  {id:'ipl-auction', prize:[1500, 1000], c:'non', i:'ball', t:'IPL AUCTION', format:'TEAM OF 3', foot:'TEAM 3 · 3 ROUNDS',
   tag:'Bid smart. Build the best XI.',
   when:'DAY 1 · 08 JAN 2027 · 1:30-4:00 PM',
   d:'A cricket quiz picks the top 20 teams, who then build a franchise in a live auction with a ₹100 crore purse.',
   about:['A cricket quiz picks the top 20 teams, who then build a franchise in a live auction with a fake ₹100 crore purse.', 'Hidden player ratings and a surprise Pitch Card decide the best squad.'],
   rounds:[
     {n:'ROUND 1 · QUIZ', when:'EVERY TEAM · 20 MIN', p:'25 questions on IPL and cricket. The top 20 teams go to two auction panels.'},
     {n:'ROUND 2 · LIVE AUCTION', when:'TOP 20 · 60 MIN', p:'Marquee Hammer, Mystery Envelopes, Blind Bid Rush and a Lightning Round.'},
     {n:'ROUND 3 · MATCH DAY', when:'30 MIN', p:'Pick your Playing XI. The Pitch Card is drawn and the hidden ratings are revealed.'}
   ],
   rules:['Buy 11 to 14 players within your purse.', 'At least 1 wicket-keeper, 4 batters, 4 bowlers and 2 all-rounders; at most 4 overseas players in the XI.', 'Only the paddle holder bids. No phones during the quiz or the auction.']},

  {id:'escape-room', prize:[2000, 1000], c:'non', i:'lock', t:'ESCAPE ROOM', format:'TEAM OF 3–4', foot:'25 MIN · 3 CHAMBERS',
   tag:'Three chambers. Two keys. One Escape Card.',
   when:'DAY 2 · 09 JAN 2027 · 9:00 AM-4:00 PM (2 SESSIONS)',
   d:'Get through three chambers in 25 minutes: find the two hidden keys, then the Escape Card.',
   about:['An escape room of three chambers. The first two chambers hold challenges, and a key is hidden inside each of them. The third chamber holds the Escape Card.', 'Each team has 25 minutes. The first team to find both keys and the Escape Card wins.'],
   rounds:[
     {n:'SESSION 1', when:'9:00 AM-12:30 PM · 12 TEAMS'},
     {n:'SESSION 2', when:'1:30-4:00 PM · 10 TEAMS'}
   ],
   rules:['3 chambers, 25 minutes per team.', 'Challenges in the first two chambers: one key is hidden in each.', 'The third chamber holds the Escape Card.', '22 teams in all, in two sessions.', 'Do not share clues with other teams or damage any equipment.'],
   judge:'The winner and runner-up are decided by the time taken to find both keys and the Escape Card.'},

  {id:'guess-the-object', prize:[1000, 500], c:'non', i:'q', t:'GUESS THE OBJECT', format:'TEAM OF 2–3', foot:'TOUCH ONLY · 3 ROUNDS',
   tag:'Feel the mystery. Name the object.',
   when:'DAY 2 · 09 JAN 2027 · 2:00-4:00 PM',
   d:'Name everyday objects hidden in closed boxes: by touch, then by shaking and weighing, then by describing.',
   about:['Everyday objects are hidden in closed boxes, and teams must name them without looking: first by touch, then by shaking and weighing, and finally by describing them to teammates without saying the name.'],
   rounds:[
     {n:'ROUND 1 · TOUCH BOX', when:'EVERY TEAM · 20 MIN', p:'Feel each object through the arm holes and write your guess.'},
     {n:'ROUND 2 · SHAKE AND WEIGH', when:'TOP 10 · 15 MIN', p:'Sealed boxes: shake, listen and check the weight.'},
     {n:'ROUND 3 · DESCRIBE AND DRAW', when:'TOP 4 · ON STAGE', p:'One member feels and describes, the others guess or sketch.'}
   ],
   rules:['No peeking: a peek scores zero for that box.', 'Only the member with hands in the box touches it.', 'In Round 3, saying the object’s name or use loses that object.']},

  {id:'blindfold-maze', prize:[1500, 1000], c:'non', i:'eye', t:'BLINDFOLD MAZE', format:'TEAM OF 3', foot:'DECODE AND CONQUER',
   tag:'Decode and Conquer.',
   when:'DAY 2 · 09 JAN 2027 · 9:00 AM-12:00 PM',
   d:'One blindfolded player crosses an obstacle room, guided only by two teammates speaking in secret code words.',
   about:['One blindfolded player from each team crosses an obstacle-filled room to collect a target object, guided only by two teammates outside who watch a live camera feed and speak in secret code words.'],
   rules:['Only one member per team inside the room; the other two navigate from the live feed.', 'Only the assigned code words are allowed, not words like “left” or “forward”.', 'The blindfold stays on throughout. Removing it means disqualification.', 'No running or unsafe movement.'],
   judge:'+20 for collecting the object, +10 for finishing in time, −5 for each direct direction word.'}
];
export const LABEL: Record<EventCategory, string> = {tech:'TECH', non:'NON-TECH', ws:'WORKSHOP', hack:'HACKATHON', flag:'FLAGSHIP'};
