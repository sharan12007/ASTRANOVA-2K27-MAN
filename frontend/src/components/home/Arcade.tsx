const LEADERS = [
  ['2. NOVA', '4200'],
  ['3. ORBIT', '3150'],
  ['4. QUASAR', '2080'],
] as const;

/** Bonus stage: the Astro Dodge cabinet and its leaderboard. */
export function Arcade() {
  return (
    <section className="sec arcade" id="arcade">
      <div className="wrap arcade-grid">
        <div className="cabinet" id="cabinet" data-fx="cab">
          <div className="marq">ASTRO DODGE</div>
          <div className="screen">
            <canvas id="game" width={160} height={200} aria-label="Astro Dodge game screen" />
          </div>
          <div className="g-hud">
            <span>
              SCORE <b id="gScore">0000</b>
            </span>
            <span>
              HI <b id="gBest">0000</b>
            </span>
          </div>
          <div className="pad">
            <button id="gL" aria-label="Move left">
              ◀
            </button>
            <button className="start" id="gStart">
              INSERT COIN
            </button>
            <button id="gR" aria-label="Move right">
              ▶
            </button>
          </div>
        </div>
        <div>
          <div className="kicker">BONUS STAGE</div>
          <h2 className="h2" data-fx="words">
            Warm up in the <em>arcade</em>
          </h2>
          <p className="lead" data-fx="wipe">
            Steer your ship through the asteroid belt, grab the mint stars for bonus points and dodge the silver rocks.
            Climb the leaderboard while you count down to launch day on 8 January.
          </p>
          <div className="keys" data-fx="pop">
            <span className="key">← → / A D</span>
            <span className="key">DRAG ON SCREEN</span>
            <span className="key">SPACE = START</span>
          </div>
          <div className="leader" aria-label="Leaderboard" data-fx="rows">
            <div>
              <span>1. YOU?</span>
              <span id="lbYou">----</span>
            </div>
            {LEADERS.map(([name, score]) => (
              <div key={name}>
                <span>{name}</span>
                <span>{score}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
