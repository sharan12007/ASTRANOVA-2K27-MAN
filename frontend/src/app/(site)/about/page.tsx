import { pageMetadata } from '@/lib/seo';
import { SimpleHeader } from '@/components/shared/SimpleHeader';
import { PageFx } from '@/components/shared/PageFx';
import { ABOUT } from '@/content/about';
import { HACK_DOMAINS } from '@/content/events';
import '@/styles/about.css';

export const metadata = pageMetadata({
  title: 'About · Astranova 2K27',
  description:
    'About Astranova 2K27, a two-day national level technical symposium at Coimbatore Institute of Technology, Coimbatore, on 8–9 January 2027, and its president Mohamed Shaheeth.',
  path: '/about',
  ogTitle: 'About Astranova 2K27',
  ogDescription: 'A two-day national level IT technical symposium. Dream it, code it, launch it.',
});

export default function AboutPage() {
  return (
    <>
      <SimpleHeader current="about" />
      <PageFx selector="main .lead, main .stat, main .box, main .track, main .day, main section > h2, main .cta" />
      <main>
        <section>
          <p className="kicker">{'// PLAYER BRIEFING'}</p>
          <h1>
            About <em>Astranova</em> 2K27
          </h1>
          <p className="lead">
            Astranova 2K27 is a national level technical symposium: a two‑day launchpad for builders, coders, tinkerers
            and dreamers. Students from colleges across the country come together to compete in technical and
            non‑technical events, learn in hands‑on workshops, and meet people who love building things as much as they
            do.
          </p>
        </section>

        <section className="stats" aria-label="Astranova at a glance">
          {ABOUT.facts.map((f) => (
            <div className="stat" key={f.k}>
              <span>{f.k}</span>
              <b>{f.v}</b>
              <small>{f.s}</small>
            </div>
          ))}
        </section>

        <section>
          <p className="kicker">{'// THE LEADER'}</p>
          <h2>
            Our <em>president</em>
          </h2>
          <div className="box pres">
            <div className="badge-id">
              {/* eslint-disable-next-line @next/next/no-img-element -- static export */}
              <img
                className="ph"
                src="/img/president-shaheeth.jpg"
                alt="Mohamed Shaheeth, President of Astranova 2K27"
                width="480"
                height="480"
              />
              <small>ASTRANOVA 2K27</small>
            </div>
            <div>
              <span className="role">PRESIDENT</span>
              <h3>MOHAMED SHAHEETH</h3>
              <p>
                Mohamed Shaheeth is the President of Astranova 2K27. He leads the organizing committee and is
                responsible for the event as a whole, from planning the missions and bringing in sponsors to making sure
                every player has a great two days.
              </p>
              <p>
                Working with the vice president, the technical and non‑technical leads, the web, design and social media teams and the
                treasurers, he guides the team that turns Astranova from an idea into a symposium for thousands of
                students.
              </p>
            </div>
          </div>
        </section>

        <section>
          <p className="kicker">{'// LEVEL SELECT'}</p>
          <h2>
            Five kinds of <em>missions</em>
          </h2>
          <div className="tracks">
            <div className="track t-tech">
              <h3>TECH</h3>
              <p>Code, security, research and game-style challenges.</p>
              <ul>
                <li>Paper Presentation</li>
                <li>Competitive Programming</li>
                <li>Capture The Flag</li>
                <li>Syntax Speedway</li>
                <li>Imposter: Code</li>
                <li>Bomb Diffuse</li>
                <li>Comic Code</li>
                <li>Craziest Website Wins</li>
              </ul>
            </div>
            <div className="track t-non">
              <h3>NON-TECH</h3>
              <p>Games, quizzes and team challenges.</p>
              <ul>
                <li>Anime Quiz</li>
                <li>Carrom</li>
                <li>Sync And Conquer</li>
                <li>IPL Auction</li>
                <li>Escape Room</li>
                <li>Guess The Object</li>
                <li>Blindfold Maze</li>
              </ul>
            </div>
            <div className="track t-hack">
              <h3>HACKATHON</h3>
              <p>Build a working prototype for a real problem.</p>
              <ul>
                <li>Round 1 online, 3 January</li>
                <li>Top 10 teams: final on campus, 9 January</li>
                <li>Teams of 3 or 4</li>
                <li>Domains: {HACK_DOMAINS.join(', ')}</li>
              </ul>
            </div>
            <div className="track t-ws">
              <h3>WORKSHOPS</h3>
              <p>Learn by building, with an expert.</p>
              <ul>
                <li>Docker &amp; Kubernetes – Containerization and Deployment</li>
                <li>All About LLMs &amp; Introduction to Agentic AI</li>
                <li>Day 2, 2:30 to 4:00 PM, both at the same time: pick one</li>
              </ul>
            </div>
            <div className="track t-flag">
              <h3>FLAGSHIP</h3>
              <p>Survival Syndicate: survive, then unmask the Imposter.</p>
              <ul>
                <li>Its own Flagship Pass</li>
                <li>Teams of 3 or 4</li>
                <li>Round 1 The Oxygen Rush, Day 1; Round 2 Predator’s Pursuit for the top 6, Day 2</li>
              </ul>
            </div>
          </div>
        </section>

        <section>
          <p className="kicker">{'// WORLD MAP'}</p>
          <h2>
            When it <em>happens</em>
          </h2>
          <p style={{ color: 'var(--silver2)' }}>
            Astranova 2K27 runs on <b style={{ color: 'var(--ink)' }}>8 and 9 January 2027</b> at Coimbatore Institute
            of Technology. Check-in opens at 8:30 AM on Day 1.
          </p>
          <div className="days">
            <div className="day">
              <b>PRE · 03 JAN</b>
              <span>Hackathon Round 1, online. Shortlisted teams go to the offline final.</span>
            </div>
            <div className="day">
              <b>DAY 01 · 08 JAN</b>
              <span>
                Check-in and inauguration, Paper Presentation, Competitive Programming Round 1, Craziest Website Wins,
                Syntax Speedway, Bomb Diffuse, Anime Quiz, Carrom, Sync And Conquer and IPL Auction.
              </span>
            </div>
            <div className="day">
              <b>DAY 02 · 09 JAN</b>
              <span>
                Competitive Programming Round 2, Capture The Flag, Imposter: Code, Comic Code, the Workshops, Escape Room,
                Guess The Object, Blindfold Maze, the Hackathon final and the valedictory at 4:15 PM.
              </span>
            </div>
          </div>
          <div className="cta">
            <a className="pbtn" href="/#events">
              ▶ SEE ALL EVENTS
            </a>
            <a className="pbtn ghost" href="/committee">
              MEET THE CREW
            </a>
          </div>
        </section>
      </main>

      <footer>© 2027 ASTRANOVA · DREAM IT. CODE IT. LAUNCH IT.</footer>
    </>
  );
}
