/** Boot screen. The loader engine draws the emblem, progress and star-portal reveal into this markup. */
export function Loader() {
  return (
    <div id="loader" role="status" aria-label="Loading Astranova 2K27">
      <canvas id="ldCanvas" aria-hidden="true" />
      <div className="crt" id="ldCrt" />
      <div className="ld-ui" id="ldUi">
        <div className="ld-title" id="ldTitle" aria-label="Astranova 2K27" />
        <div className="ld-bar" id="ldBar" />
        <div className="ld-meta">
          <b id="ldPct">000%</b>
        </div>
        <div className="press" id="ldPress">
          PRESS START
        </div>
      </div>
      <div className="ld-hint" id="ldHint">
        TAP TO SKIP
      </div>
      <svg id="ldMask" aria-hidden="true">
        <defs>
          <mask id="ldHole" maskUnits="userSpaceOnUse">
            <rect id="mR1" fill="#fff" />
            <path id="mStar" fill="#000" />
          </mask>
        </defs>
        <rect id="mR2" fill="#04070a" mask="url(#ldHole)" />
        <path
          id="mRim"
          fill="none"
          stroke="#4ef0b4"
          strokeWidth="3"
          vectorEffect="non-scaling-stroke"
          style={{ filter: 'drop-shadow(0 0 8px #4ef0b4)' }}
        />
      </svg>
    </div>
  );
}
