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
      if (!t) t = await refreshed(); // a token lost while the laptop slept: try once to renew it
      if (!t) { showEnded(); return { ok: false, status: 401, data: { error: 'please sign in first' } }; }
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
        // The details go to the browser console only; visitors see a plain message.
        console.warn('[api] no JSON from ' + (BASE || '(no address)') + path + ' (HTTP ' + res.status + ')');
        data = { error: 'the server is not answering right now (error ' + res.status + '). Please try again in a minute' };
      }
      // An expired token (a tab left open for hours, a laptop asleep): renew it once and ask again.
      if (res.status === 401 && opts.auth !== false && !retried && (await refreshed())) {
        clearTimeout(timer);
        return call(path, opts, true);
      }
      if (res.status === 401 && opts.auth !== false) showEnded();
      return { ok: res.ok, status: res.status, data: data };
    } catch (err) {
      if (err.name !== 'AbortError') console.warn('[api] cannot reach ' + (BASE || '(no address)') + ': network error or blocked origin');
      return { ok: false, status: 0, data: { error: err.name === 'AbortError' ? 'the server took too long to answer. Please try again' : 'cannot reach the server. Check your internet connection and try again' } };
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

  // Staff pages (admin, scanner, results) stay signed in while open, all day: the sign-in token
  // (valid about an hour) is renewed well before it runs out, checked every 5 minutes and whenever
  // the tab comes back, the window gets focus or the network returns (a laptop waking from sleep).
  var STAFF = /(admin|scanner|results)(\.html)?$/.test(location.pathname.replace(/\/$/, ''));
  var RENEW_BEFORE = 20 * 60; // seconds left on the token when it is renewed

  async function keepAlive() {
    var c = window.AstraAuth && window.AstraAuth.client;
    if (!c) return;
    try {
      var r = await c.auth.getSession(); // renews an expired token by itself
      var s = r.data && r.data.session;
      if (!s) return;
      var left = (s.expires_at || 0) - Math.floor(Date.now() / 1000);
      if (left < RENEW_BEFORE) await refreshed();
      hideEnded();
    } catch (e) { /* offline: tried again on the next tick */ }
  }

  // The sign-in really ended (signed out in another tab, or the account was removed):
  // a bar with one button to sign in again and come straight back to this page.
  function showEnded() {
    if (!STAFF || document.getElementById('astraSessionBar')) return;
    var bar = document.createElement('div');
    bar.id = 'astraSessionBar';
    bar.setAttribute('role', 'alert');
    bar.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:9999;display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap;padding:10px 14px;background:#3a1414;border-bottom:3px solid #ff6b6b;color:#fff;font:18px VT323,monospace';
    bar.innerHTML = '<span>YOUR SIGN-IN HAS ENDED. SIGN IN AGAIN TO KEEP WORKING (YOU COME BACK TO THIS PAGE).</span>';
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'pbtn mint';
    b.textContent = '▶ SIGN IN AGAIN';
    b.onclick = function () {
      var page = (location.pathname.split('/').pop() || 'admin').replace(/(\.html)?$/, '.html');
      if (window.AstraAuth && window.AstraAuth.signIn) window.AstraAuth.signIn(page);
      else location.href = 'profile.html?next=' + page;
    };
    bar.appendChild(b);
    document.body.appendChild(bar);
  }
  function hideEnded() {
    var bar = document.getElementById('astraSessionBar');
    if (bar) bar.remove();
  }

  if (STAFF) {
    setInterval(keepAlive, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) keepAlive(); });
    window.addEventListener('focus', keepAlive);
    window.addEventListener('online', keepAlive);
    keepAlive();
  }

  window.AstraApi = { call: call, blob: blob };
})();
