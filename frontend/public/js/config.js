/* ==================================================================
   FRONTEND CONFIG — where the backend (teams, QR, staff) and Supabase live.
   Put your deployed backend URL in apiBase (no trailing slash), e.g.
     apiBase: 'https://astranova-api.up.railway.app'
   On localhost it defaults to the backend running on port 4000.

   supabaseUrl / supabaseKey are the project URL and the PUBLISHABLE
   key (safe in the browser; Row Level Security protects the data).
   Never put the sb_secret_… key here.
   ================================================================== */
(function () {
  var local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  // The website lives at ONE address. Sign-ins are per address, so the Railway and www
  // addresses are sent to it (each page also does this first thing in <head>).
  var SITE = 'https://astranova2k27.com';
  if (!local && location.origin !== SITE && /^(astranova2k27-production\.up\.railway\.app|www\.astranova2k27\.com)$/.test(location.hostname)) {
    location.replace(SITE + location.pathname + location.search + location.hash);
  }
  window.ASTRA_CONFIG = {
    siteOrigin: location.origin, // sign-in comes back to the address the visitor is on
    // Hackathon Round 1 submission site (its own Railway service). Shown only to Hackathon Pass teams.
    hackathonUrl: 'https://astrahack-27-master-production.up.railway.app',
    apiBase: local ? 'http://localhost:4000' : 'https://lucky-vibrancy-production-d01a0fc2.up.railway.app',
    supabaseUrl: 'https://nasvvqpfdhkjzovettlv.supabase.co',
    supabaseKey: 'sb_publishable_y04IyRa4G5uK9K2YIdtqKg_b0X2knnD'
  };
})();
