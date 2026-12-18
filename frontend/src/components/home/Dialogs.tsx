/** Event briefing dialog. The engines open, fill and close it. (REGISTER goes to /passes.html.) */
export function EventDetailDialog() {
  return (
    <div className="reg evd" id="evd" role="dialog" aria-modal="true" aria-labelledby="evdName" hidden>
      <div className="reg-bg" data-evd-close="" />
      <div className="reg-box evd-box" id="evdBox">
        <div className="reg-top">
          <span>MISSION BRIEFING</span>
          <button className="reg-x" type="button" data-evd-close="" aria-label="Close">
            ✕
          </button>
        </div>
        <div className="evd-body" id="evdBody" />
      </div>
    </div>
  );
}
