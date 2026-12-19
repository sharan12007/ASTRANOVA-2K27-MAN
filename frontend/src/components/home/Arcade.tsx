/**
 * Bonus stage: the Astro Dodge cabinet. Anyone can play (best score kept on the device).
 * Registered players who are signed in also get the shared leaderboard (the arcade engine fills it).
 */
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
            Register for any event and sign in to climb the leaderboard against every registered player.
          </p>
          <div className="keys" data-fx="pop">
            <span className="key">← → / A D</span>
            <span className="key">DRAG ON SCREEN</span>
            <span className="key">SPACE = START</span>
          </div>
          <div className="leader" id="leader" aria-label="Leaderboard" aria-live="polite">
            <div className="lb-head">
              <span id="lbTitle">YOUR BEST</span>
              <span id="lbYou">----</span>
            </div>
            <div className="lb-rows" id="lbRows" hidden />
            <p className="lb-note" id="lbNote">
              Playing for fun. <a href="/passes">Register for any event</a> and{' '}
              <a href="/profile?next=index.html" id="lbSignIn">
                sign in
              </a>{' '}
              to compete on the leaderboard with all registered players.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
