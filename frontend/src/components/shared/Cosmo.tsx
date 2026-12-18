/** Markup for Cosmo the pixel cat; the cat engine (src/engine/shared/cat.js) brings it to life. */
export function Cosmo() {
  return (
    <div id="cat" hidden>
      <div id="catFlip">
        <canvas id="catCv" width={16} height={12} role="img" aria-label="Cosmo the pixel cat. Click to pet." />
      </div>
      <div className="cat-say" id="catSay" role="status" aria-live="polite" />
      <div id="catFx" />
    </div>
  );
}
