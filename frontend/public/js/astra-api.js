/* ==================================================================
   ASTRANOVA API — calls to the backend for teams, the scanner, results and admin.
   Needs, loaded before it: js/config.js and js/auth.js.

   AstraApi.call(path, { method, body, auth })  → { ok, status, data }
       path like '/api/passes'; sends the Google sign-in token when auth is true (default)
   ================================================================== */
(function () {
  'use strict';

  var BASE = String((window.ASTRA_CONFIG && window.ASTRA_CONFIG.apiBase) || '').trim().replace(/\/+$/, '');
  if (BASE && !/^https?:\/\//i.test(BASE)) BASE = 'https://' + BASE; // an address typed without https:// still works

  async function token() {
    var c = window.AstraAuth && window.AstraAuth.client;
    if (!c) return null;
    var r = await c.auth.getSession();
    return r.data && r.data.session ? r.data.session.access_token : null;
  }

  // A fresh sign-in token (Supabase keeps a sign-in alive by swapping its token every hour).
  async function refreshed() {
    var c = window.AstraAuth && window.AstraAuth.client;
    if (!c) return null;
    try {
      var r = await c.auth.refreshSession();
      return r.data && r.data.session ? r.data.session.access_token : null;
    } catch (e) { return null; }
  }

  async function call(path, opts, retried) {
    opts = opts || {};
    var headers = { 'Content-Type': 'application/json' };
    if (opts.auth !== false) {
      var t = await token();
      if (!t) return { ok: false, status: 401, data: { error: 'please sign in first' } };
      headers.Authorization = 'Bearer ' + t;
    }
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, opts.timeoutMs || 20000);
    try {
      var res = await fetch(BASE + path, {
        method: opts.method || 'GET',
        headers: headers,
        body: opts.body ? JSON.stringify(opts.body) : undefined,
        signal: ctl.signal
      });
      var data = null;
      try { data = await res.json(); } catch (e) { /* not JSON */ }
      if (!data || typeof data !== 'object') {
        // Not an answer from the API: usually a wrong apiBase in config, or the backend is down.
        data = { error: 'the API at ' + (BASE || '(no address)') + ' did not answer (HTTP ' + res.status + '). Check NEXT_PUBLIC_API_BASE' };
      }
      // An expired token (a tab left open for hours, a laptop asleep): renew it once and ask again.
      if (res.status === 401 && opts.auth !== false && !retried && (await refreshed())) {
        clearTimeout(timer);
        return call(path, opts, true);
      }
      return { ok: res.ok, status: res.status, data: data };
    } catch (err) {
      return { ok: false, status: 0, data: { error: err.name === 'AbortError' ? 'request timed out' : 'cannot reach the API at ' + (BASE || '(no address)') + ' (network error, or this site is missing from ALLOWED_ORIGINS)' } };
    } finally {
      clearTimeout(timer);
    }
  }

  // A signed-in GET that answers with a file (e.g. a payment screenshot): → object URL, or throws.
  async function blob(path) {
    var t = await token();
    if (!t) throw new Error('please sign in first');
    var res = await fetch(BASE + path, { headers: { Authorization: 'Bearer ' + t } });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return URL.createObjectURL(await res.blob());
  }

  // Staff pages (admin, scanner, results) stay signed in while open: the token is renewed every
  // 20 minutes and whenever the tab comes back, so a shift of 6+ hours needs no new sign-in.
  if (/(admin|scanner|results)(\.html)?$/.test(location.pathname.replace(/\/$/, ''))) {
    setInterval(function () { token().then(function (t) { if (t) refreshed(); }); }, 20 * 60 * 1000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) token(); });
  }

  window.AstraApi = { call: call, blob: blob };
})();
