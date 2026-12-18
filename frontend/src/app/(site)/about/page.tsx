import { pageMetadata } from '@/lib/seo';
import { SimpleHeader } from '@/components/shared/SimpleHeader';
import { PageFx } from '@/components/shared/PageFx';
import '@/styles/about.css';

export const metadata = pageMetadata({
  title: 'About · Astranova 2K27',
  description:
    'About Astranova 2K27, a two-day national level technical symposium at Coimbatore Institute of Technology, Coimbatore, on 8–9 January 2027, and its president Prasanna Adithyaa R.',
  path: '/about.html',
  ogTitle: 'About Astranova 2K27',
  ogDescription: 'A two-day national level technical symposium. Built by students, for players everywhere.',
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

        <section className="stats" aria-label="Astranova in numbers">
          <div className="stat">
            <b>1,200+</b>
            <span>PLAYERS</span>
          </div>
          <div className="stat">
            <b>20</b>
            <span>EVENTS</span>
          </div>
          <div className="stat">
            <b>2</b>
            <span>DAYS OF PLAY</span>
          </div>
          <div className="stat">
            <b>10</b>
            <span>HACKATHON FINALISTS</span>
          </div>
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
                src="/img/president-prasanna.jpg"
                alt="Prasanna Adithyaa R, President of Astranova 2K27"
                width="480"
                height="480"
              />
              <small>ASTRANOVA 2K27</small>
            </div>
            <div>
              <span className="role">PRESIDENT</span>
              <h3>PRASANNA ADITHYAA R</h3>
              <p>
                Prasanna Adithyaa R is the President of Astranova 2K27. He leads the organizing committee and is
                responsible for the event as a whole, from planning the missions and bringing in sponsors to making sure
                every player has a great two days.
              </p>
              <p>
                Working with the vice president, the technical and non‑technical leads, the web and design teams and the
                treasurers, he guides the team that turns Astranova from an idea into a symposium for thousands of
                students.
              </p>
            </div>
          </div>
        </section>

        <section>
          <p className="kicker">{'// LEVEL SELECT'}</p>
          <h2>
            Three kinds of <em>missions</em>
          </h2>
          <div className="tracks">
            <div className="track">
              <h3>TECHNICAL</h3>
              <p>Code, security, research and game-style challenges.</p>
              <ul>
                <li>Hackathon</li>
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
            <div className="track">
              <h3>NON-TECHNICAL</h3>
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
            <div className="track">
              <h3>WORKSHOP</h3>
              <p>Learn by building, with an expert.</p>
              <ul>
                <li>Hands-on workshop, Day 2, 2:30 to 4:00 PM</li>
                <li>Topic and resource person announced soon</li>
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
                Competitive Programming Round 2, Capture The Flag, Imposter: Code, Comic Code, the Workshop, Escape Room,
                Guess The Object, Blindfold Maze, the Hackathon final and the valedictory at 4:15 PM.
              </span>
            </div>
          </div>
          <div className="cta">
            <a className="pbtn" href="/#events">
              ▶ SEE ALL EVENTS
            </a>
            <a className="pbtn ghost" href="/committee.html">
              MEET THE CREW
            </a>
          </div>
        </section>
      </main>

      <footer>© 2027 ASTRANOVA. BUILT BY STUDENTS, FOR PLAYERS EVERYWHERE.</footer>
    </>
  );
}
