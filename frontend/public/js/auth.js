/* ==================================================================
   ASTRANOVA AUTH — Google sign-in through Supabase (browser side)

   Needs, loaded before it: js/vendor/supabase-*.js and js/config.js.

   window.AstraAuth.ready          true when Supabase is configured
   window.AstraAuth.client         the Supabase client (or null)
   window.AstraAuth.signIn(next)   sends the visitor to Google, back to profile.html,
                                   then on to `next` (a page of this site) if given
   window.AstraAuth.signOut()
   window.AstraAuth.getUser()      → the signed-in user, or null
   window.AstraAuth.staffInfo()    → { role, … } for staff/admin accounts, or null
   window.AstraAuth.staffHome(s)   → 'admin.html' for admins, 'scanner.html' for other staff
   window.AstraAuth.takeNext()     → the page to go to after sign-in (once), or ''

   Any link with data-auth-link reads SIGN IN, PROFILE, or ADMIN/STAFF for staff.

   Note: a sign-in belongs to ONE web address. astranova2k27.com and
   the railway.app address keep separate sign-ins; use one address.
   ================================================================== */
(function () {
  'use strict';

  var cfg = window.ASTRA_CONFIG || {};
  var client = null;
  if (window.supabase && cfg.supabaseUrl && cfg.supabaseKey) {
    client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
      auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
  }

  var store = {
    get: function (s, k) { try { return window[s].getItem(k); } catch (e) { return null; } },
    set: function (s, k, v) { try { window[s].setItem(k, v); } catch (e) {} },
    del: function (s, k) { try { window[s].removeItem(k); } catch (e) {} }
  };

  // Where Google sends the visitor back to: profile.html on the site's one address
  // (astranova2k27.com), so the sign-in is never left on another address.
  function profileUrl() {
    if (cfg.siteOrigin) return String(cfg.siteOrigin).replace(/\/+$/, '') + '/profile.html';
    var u = new URL('profile.html', location.href);
    u.search = ''; u.hash = '';
    return u.href;
  }

  // Only plain pages of this site may be a "next" page.
  function safeNext(p) {
    return /^[a-z0-9-]+\.html(\?[A-Za-z0-9_=&%.-]*)?$/.test(String(p || '')) ? String(p) : '';
  }

  async function signIn(next) {
    if (!client) throw new Error('SIGN-IN IS NOT SET UP');
    var n = safeNext(next);
    if (n) store.set('localStorage', 'astra_next', n); else store.del('localStorage', 'astra_next');
    var r = await client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: profileUrl(), queryParams: { prompt: 'select_account' } }
    });
    if (r.error) throw r.error;
  }

  function takeNext() {
    var n = safeNext(store.get('localStorage', 'astra_next'));
    store.del('localStorage', 'astra_next');
    return n;
  }

  async function signOut() {
    store.del('sessionStorage', 'astra_staff');
    store.del('localStorage', 'astra_next');
    if (client) await client.auth.signOut();
  }

  async function getSession() {
    if (!client) return null;
    var r = await client.auth.getSession();
    return r.data && r.data.session ? r.data.session : null;
  }

  async function getUser() {
    var s = await getSession();
    return s ? s.user : null;
  }

  // Asks the backend whether this account is staff. Cached for 10 minutes per account.
  async function staffInfo() {
    var s = await getSession();
    if (!s) return null;
    var cached = null;
    try { cached = JSON.parse(store.get('sessionStorage', 'astra_staff') || 'null'); } catch (e) {}
    if (cached && cached.staff && cached.uid === s.user.id && Date.now() - cached.t < 600000) return cached.staff;
    var base = String(cfg.apiBase || '').replace(/\/+$/, '');
    var staff = null;
    try {
      var res = await fetch(base + '/api/staff/me', { headers: { Authorization: 'Bearer ' + s.access_token } });
      if (res.ok) staff = await res.json();
      else if (res.status !== 403 && res.status !== 401) return null; // server trouble: do not cache
    } catch (e) { return null; }
    // Only a staff answer is kept; "not staff" is asked again, so someone added later is recognised at once.
    if (staff) store.set('sessionStorage', 'astra_staff', JSON.stringify({ uid: s.user.id, t: Date.now(), staff: staff }));
    else store.del('sessionStorage', 'astra_staff');
    return staff;
  }

  function staffHome(staff) {
    return staff && staff.role === 'admin' ? 'admin.html' : 'scanner.html';
  }

  function updateLinks(user) {
    var links = document.querySelectorAll('[data-auth-link]');
    links.forEach(function (a) { a.textContent = user ? 'PROFILE' : 'SIGN IN'; a.setAttribute('href', 'profile.html'); });
    if (!user || !links.length) return;
    // outside the auth callback (supabase-js must not be awaited inside it)
    setTimeout(function () { staffInfo().then(function (st) {
      if (!st) return;
      links.forEach(function (a) { a.textContent = st.role === 'admin' ? 'ADMIN' : 'STAFF'; a.setAttribute('href', staffHome(st)); });
    }); }, 0);
  }

  if (client) {
    client.auth.onAuthStateChange(function (event, session) {
      if (event === 'SIGNED_OUT') store.del('sessionStorage', 'astra_staff');
      updateLinks(session && session.user);
    });
  }

  window.AstraAuth = {
    ready: !!client, client: client, signIn: signIn, signOut: signOut, getUser: getUser,
    staffInfo: staffInfo, staffHome: staffHome, takeNext: takeNext
  };
})();
