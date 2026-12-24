/**
 * ==================================================================
 *  ASTRANOVA 2K27 – send form responses to the website (site-sync.gs)
 * ==================================================================
 *  Add this as a SECOND file in the same Apps Script project as the
 *  forms script (it uses its CONFIG, Q and handleFormSubmit).
 *
 *  SET UP (once):
 *   1. Apps Script → Project Settings (gear) → Script Properties → add:
 *        SITE_API_URL = the backend's address, e.g. https://astranova-api.up.railway.app
 *        SITE_SECRET  = a long random password (the SAME value as FORM_SECRET on the backend)
 *      Never write the secret in this code, and never send it in chat.
 *   2. Run setupSiteSync() and allow the permissions (it may ask for "connect to an external service").
 *      It replaces the old Team ID trigger with onResponse (Team ID + send to site)
 *      and adds pullDecisions every 5 minutes.
 *   3. Run sendAllToSite() once to send the responses you already have.
 *   4. INSTANT UPDATES: Deploy → New deployment → type "Web app" → Execute as: Me,
 *      Who has access: Anyone → Deploy, and copy the Web app URL (ends in /exec).
 *      Put that URL on the backend as SHEET_WEBHOOK_URL (Railway → Variables).
 *      The backend then calls doPost a few seconds after any payment is approved
 *      or rejected, so the sheet no longer waits for the 5-minute timer.
 *      After editing this code later: Deploy → Manage deployments → edit (pencil) →
 *      Version: New version → Deploy (the /exec URL stays the same).
 *
 *  What happens then:
 *   - every new or edited response gets its Team ID (as before) and is sent to the site
 *     as a PENDING registration; the "Site sync" column says SENT or the error;
 *   - an admin approves or rejects it on astranova2k27.com/admin.html;
 *   - seconds after the decision (and every minute) pullDecisions writes it back here:
 *     Payment status (Verified / Rejected), Verified by, Verified on, Site sync (site team id);
 *   - right after that, syncEventTabs rewrites one tab per event ("EV · PAPER PRESENTATION" …)
 *     with every team whose pass for that event is APPROVED (one row per team: who is
 *     registered to play, or NOT REGISTERED YET; teams still under review are left out).
 *     Hackathon is left out (it has its own sheet).
 *   - and syncSitePayments rewrites the SITE PAYMENTS tab: every payment a captain sent on the
 *     team page (team, captain, members, passes, amount, UTR, status), and saves each new
 *     payment screenshot in Google Drive (the Screenshot column links to it).
 *     Drive folder: the SAME folder that pass's Google Form saves its screenshots in (found by
 *     itself; a payment for several passes goes to its first pass's folder). To use one folder
 *     for everything instead, set SCREENSHOT_FOLDER_ID in Script Properties (the part after
 *     /folders/ in the folder's link).
 *     These tabs are rewritten each time: do not type in them. The form tabs stay as they are.
 *  The website is where payments are approved. Do not change Payment status by hand any more.
 * ==================================================================
 */

const SITE_PASS = {
  FR_TECH: 'tech', FR_NONTECH: 'non-tech', FR_HACKATHON: 'hackathon', FR_FLAGSHIP: 'flagship',
  FR_WORKSHOP: 'workshop', FR_TECHNONTECH: 'tech-non-tech'
};
const SITE_COL = 'Site sync';
const SLOT_NAMES = ['Captain', 'Member 2', 'Member 3', 'Member 4'];
const isDate_ = v => Object.prototype.toString.call(v) === '[object Date]';

function siteConfig_() {
  const p = PropertiesService.getScriptProperties();
  const url = String(p.getProperty('SITE_API_URL') || '').replace(/\/+$/, '');
  const secret = String(p.getProperty('SITE_SECRET') || '');
  if (!url || !secret) throw new Error('Set SITE_API_URL and SITE_SECRET in Project Settings → Script Properties first.');
  return { url: url, secret: secret };
}

/* ---------------- set up ---------------- */

function setupSiteSync() {
  siteConfig_();
  const ss = getSpreadsheet_();
  // the response tabs get a "Site sync" column after the organiser columns
  Object.keys(SITE_PASS).forEach(function (tab) {
    const sh = ss.getSheetByName(tab);
    if (!sh) return;
    if (headers_(sh).indexOf(SITE_COL) === -1) {
      sh.getRange(1, sh.getLastColumn() + 1).setValue(SITE_COL).setFontWeight('bold').setBackground('#d9ead3');
    }
  });
  // one form-submit trigger: Team ID first, then send to the site
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (['handleFormSubmit', 'onResponse', 'pullDecisions'].indexOf(t.getHandlerFunction()) !== -1) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('onResponse').forSpreadsheet(ss).onFormSubmit().create();
  ScriptApp.newTrigger('pullDecisions').timeBased().everyMinutes(SYNC_MINUTES).create();
  Logger.log('Site sync is on. Now run sendAllToSite() once, then deploy this project as a Web app (step 4).');
}

// Fallback timer. The backend push (doPost) is what makes it fast; Google allows 1, 5, 10, 15 or 30.
// 1 = every minute. On a free Gmail account triggers may run 90 minutes a day in total.
const SYNC_MINUTES = 1;

/* ---------------- instant updates: the backend calls this right after a change ---------------- */

// Web app entry (Deploy → Web app). The body is {"secret": FORM_SECRET, "action": "sync"}.
function doPost(e) {
  let body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { /* not JSON */ }
  const out = function (o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); };
  let secret = '';
  try { secret = siteConfig_().secret; } catch (err) { return out({ ok: false, error: 'script not set up' }); }
  if (!body.secret || body.secret !== secret) return out({ ok: false, error: 'wrong secret' });
  try {
    pullDecisions();
    return out({ ok: true });
  } catch (err) {
    return out({ ok: false, error: String(err.message || err).slice(0, 200) });
  }
}

/* ---------------- sending ---------------- */

// Form-submit trigger (new and edited responses).
function onResponse(e) {
  const sh = e.range.getSheet();
  handleFormSubmit(e); // Team ID, Payment status = Pending, duplicate checks (forms script)
  if (SITE_PASS[sh.getName()]) sendRow_(sh, e.range.getRow());
}

// Sends every response of the four tabs (safe to run again: the site updates the same registration).
function sendAllToSite() {
  const ss = getSpreadsheet_();
  let sent = 0, failed = 0;
  Object.keys(SITE_PASS).forEach(function (tab) {
    const sh = ss.getSheetByName(tab);
    if (!sh || sh.getLastRow() < 2) return;
    for (let row = 2; row <= sh.getLastRow(); row++) {
      if (!String(sh.getRange(row, 1).getValue()).trim()) continue; // empty row
      if (sendRow_(sh, row)) sent++; else failed++;
    }
  });
  Logger.log('Sent ' + sent + ', failed ' + failed + '. Failed rows say why in the "' + SITE_COL + '" column.');
}

function sendRow_(sh, row) {
  const head = headers_(sh);
  const values = sh.getRange(row, 1, 1, head.length).getValues()[0];
  const get = function (name) { const i = head.indexOf(name); return i === -1 ? '' : values[i]; };
  const text = function (name) { const v = get(name); return isDate_(v) ? v.toISOString() : String(v == null ? '' : v).trim(); };

  const people = SLOT_NAMES.map(function (who) {
    return {
      slot: who,
      name: text(who + ' - Full name'),
      email: text(who + ' - Email ID'),
      phone: text(who + ' - Phone number'),
      college: text(who + ' - College name'),
      reg_no: text(who + ' - College register number')
    };
  }).filter(function (p) { return p.name || p.email; });

  const lineup = {};
  head.forEach(function (h, i) {
    const m = /^Event line-up \[(.+)\]$/.exec(h);
    if (m && String(values[i]).trim()) lineup[m[1]] = String(values[i]).split(',').map(function (s) { return s.trim(); });
  });

  const emailCol = head.find(function (h) { return /^email address$/i.test(h); });
  const shotCol = head.find(function (h) { return /payment screenshot/i.test(h); });
  const ts = get('Timestamp');
  const payload = {
    source: sh.getName() + '#' + row,
    pass: SITE_PASS[sh.getName()],
    form_team_id: text('Team ID'),
    existing_team_id: text(Q.EXISTING_ID),
    team_name: text('Team name'),
    people: people,
    lineup: lineup,
    utr: text(Q.TXN),
    screenshot_url: shotCol ? String(get(shotCol)).split(',')[0].trim() : '',
    form_email: emailCol ? text(emailCol) : '',
    submitted_at: isDate_(ts) ? ts.toISOString() : ''
  };

  let status;
  try {
    const cfg = siteConfig_();
    const res = UrlFetchApp.fetch(cfg.url + '/api/forms/submission', {
      method: 'post',
      contentType: 'application/json',
      headers: { 'X-Form-Secret': cfg.secret },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
    let body = {};
    try { body = JSON.parse(res.getContentText()); } catch (e) { /* not JSON */ }
    status = res.getResponseCode() === 200
      ? 'SENT · ' + String(body.status || '').toUpperCase() + ' · ' + body.id
      : 'ERROR ' + res.getResponseCode() + ': ' + (body.error || 'no answer');
  } catch (err) {
    status = 'ERROR: ' + err.message;
  }
  const c = head.indexOf(SITE_COL) + 1;
  if (c) sh.getRange(row, c).setValue(status + ' · ' + Utilities.formatDate(new Date(), 'Asia/Kolkata', 'dd-MMM HH:mm'));
  return status.indexOf('SENT') === 0;
}

/* ---------------- decisions back from the site ---------------- */

// Time trigger (every 5 minutes) and doPost (seconds after a change on the website).
// One run at a time: a call that arrives during a run makes that run go once more at its end.
function pullDecisions() {
  const props = PropertiesService.getScriptProperties();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) { props.setProperty('SYNC_AGAIN', '1'); return; }
  try {
    for (let i = 0; i < 3; i++) {
      props.deleteProperty('SYNC_AGAIN');
      pullDecisionsNow_();
      if (props.getProperty('SYNC_AGAIN') !== '1') break;
    }
  } finally {
    lock.releaseLock();
  }
}

// Reads the three lists at once; if they are exactly as at the last run, nothing in the sheet would
// change, so the run stops here (about a second). This keeps a 1-minute timer inside Google's daily limit.
function siteUnchanged_(cfg) {
  const opt = { headers: { 'X-Form-Secret': cfg.secret }, muteHttpExceptions: true };
  const res = UrlFetchApp.fetchAll(['/api/forms/decisions', '/api/forms/event-teams', '/api/forms/site-payments']
    .map(function (path) { return Object.assign({ url: cfg.url + path }, opt); }));
  if (res.some(function (r) { return r.getResponseCode() !== 200; })) return { same: false, hash: '' };
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
    res.map(function (r) { return r.getContentText().replace(/"updated_at":"[^"]*"/, ''); }).join('\n')); // the time it was read is not a change
  const hash = Utilities.base64Encode(bytes);
  return { same: hash === PropertiesService.getScriptProperties().getProperty('LAST_SYNC_HASH'), hash: hash };
}

// Run this by hand to rewrite every tab even if nothing changed.
function forceSync() {
  PropertiesService.getScriptProperties().deleteProperty('LAST_SYNC_HASH');
  pullDecisions();
}

function pullDecisionsNow_() {
  const cfg = siteConfig_();
  const check = siteUnchanged_(cfg);
  if (check.same) return;
  const res = UrlFetchApp.fetch(cfg.url + '/api/forms/decisions', {
    headers: { 'X-Form-Secret': cfg.secret }, muteHttpExceptions: true
  });
  if (res.getResponseCode() !== 200) throw new Error('site answered ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 200));
  const list = JSON.parse(res.getContentText()).decisions || [];
  const ss = getSpreadsheet_();
  const sheets = {};
  list.forEach(function (d) {
    const m = /^(.+)#(\d+)$/.exec(d.source || '');
    if (!m) return;
    const sh = sheets[m[1]] || (sheets[m[1]] = ss.getSheetByName(m[1]));
    if (!sh) return;
    const row = Number(m[2]);
    const head = headers_(sh);
    const set = function (name, v) { const c = head.indexOf(name) + 1; if (c) sh.getRange(row, c).setValue(v); };
    const want = d.status === 'approved' ? 'Verified' : 'Rejected';
    const cur = head.indexOf('Payment status') + 1;
    if (cur && sh.getRange(row, cur).getValue() === want) return; // already written
    set('Payment status', want);
    set('Verified by', d.decided_by || '');
    set('Verified on', d.decided_at ? new Date(d.decided_at) : '');
    set(SITE_COL, (d.status === 'approved' ? 'APPROVED · site team ' + d.team_id : 'REJECTED · ' + (d.reason || ''))
      + ' · ' + Utilities.formatDate(new Date(), 'Asia/Kolkata', 'dd-MMM HH:mm'));
  });
  syncEventTabs();
  syncSitePayments();
  // a run that saved new screenshot links changed the payments list: compare against it next time
  if (check.hash) PropertiesService.getScriptProperties().setProperty('LAST_SYNC_HASH', siteUnchanged_(cfg).hash);
}

/* ---------------- per-event tabs (teams with an approved pass for the event) ---------------- */

const EV_PREFIX = 'EV · ';
const EV_HEAD = ['#', 'Team ID', 'Team name', 'Players', 'Player names', 'Captain', 'Mobile', 'Email', 'Pass',
                 'Payment', 'Verified by', 'Verified on', 'Site team ID'];
// Text the sheet would read as a formula or a number (=…, +91…) is kept as text.
const asText_ = function (v) { const s = String(v == null ? '' : v); return /^[=+\-@]/.test(s) ? "'" + s : s; };

// Runs after pullDecisions (every 5 minutes). Can also be run by hand.
function syncEventTabs() {
  const cfg = siteConfig_();
  const res = UrlFetchApp.fetch(cfg.url + '/api/forms/event-teams', {
    headers: { 'X-Form-Secret': cfg.secret }, muteHttpExceptions: true
  });
  if (res.getResponseCode() !== 200) throw new Error('site answered ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 200));
  const data = JSON.parse(res.getContentText());
  const ss = getSpreadsheet_();
  const stamp = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'dd-MMM HH:mm');
  const wanted = {};

  (data.lists || []).forEach(function (l) {
    const name = (EV_PREFIX + l.title).replace(/[:\\\/?*\[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 95);
    wanted[name] = true;
    const sh = ss.getSheetByName(name) || ss.insertSheet(name, ss.getSheets().length);
    const rows = (l.teams || []).map(function (t, i) {
      return [i + 1, t.form_team_id || '', t.team_name, t.players || '', t.player_names || '', t.bought_by, t.phone, t.email,
              t.pass_title, t.status || '', t.verified_by, t.verified_at ? new Date(t.verified_at) : '', t.team_id]
        .map(function (v) { return typeof v === 'string' ? asText_(v) : v; });
    });
    sh.clear();
    sh.getRange(1, 1, 1, EV_HEAD.length).setValues([EV_HEAD]).setFontWeight('bold').setBackground('#d9ead3');
    if (rows.length) {
      sh.getRange(2, 7, rows.length, 1).setNumberFormat('@'); // mobile numbers stay as typed
      sh.getRange(2, 1, rows.length, EV_HEAD.length).setValues(rows);
      sh.getRange(2, 12, rows.length, 1).setNumberFormat('dd-MMM-yyyy HH:mm');
    }
    sh.setFrozenRows(1);
    sh.getRange(1, 1).setNote(l.title + ' · ' + rows.length + ' registered entr' + (rows.length === 1 ? 'y' : 'ies') + ' · ' + (l.pass_titles || []).join(' + ')
      + '\nUpdated from the website ' + stamp + '. Rewritten after every change on the website: do not type here.');
    sh.setTabColor('#0b8043');
  });

  // An event no longer on the site (e.g. the Flagship placeholder once its event is decided): remove its old tab.
  ss.getSheets().forEach(function (sh) {
    if (sh.getName().indexOf(EV_PREFIX) === 0 && !wanted[sh.getName()] && ss.getSheets().length > 1) ss.deleteSheet(sh);
  });
}

/* ---------------- SITE PAYMENTS tab + screenshots in Drive ---------------- */

const SP_TAB = 'SITE PAYMENTS';
const SP_HEAD = ['#', 'Payment ID', 'Team ID', 'Team name', 'Passes', 'People paid for', 'Amount (₹)', 'UTR',
                 'Captain', 'Captain mobile', 'Captain email', 'College', 'Members paid for (name · email · mobile · college)',
                 'Screenshot', 'Sent on', 'Status', 'Verified by', 'Verified on', 'Reason'];
const SP_STATUS = { review: 'Under review', approved: 'Verified', rejected: 'Rejected' };

// Where a payment's screenshot goes:
//  1. SCREENSHOT_FOLDER_ID in Script Properties, if set (one folder for all);
//  2. otherwise the folder where that pass's Google Form already keeps its screenshots
//     (found from a screenshot link in the form's tab; a payment with several passes uses its first pass);
//  3. otherwise a folder "ASTRANOVA site payment screenshots".
const folderCache_ = {};
function screenshotFolder_(passIds) {
  const id = String(PropertiesService.getScriptProperties().getProperty('SCREENSHOT_FOLDER_ID') || '').trim();
  if (id) return folderCache_[''] || (folderCache_[''] = DriveApp.getFolderById(id));
  const passId = (passIds || [])[0] || '';
  if (passId && folderCache_[passId] === undefined) folderCache_[passId] = formFolder_(passId);
  if (passId && folderCache_[passId]) return folderCache_[passId];
  if (!folderCache_['*']) {
    const name = 'ASTRANOVA site payment screenshots';
    const it = DriveApp.getFoldersByName(name);
    folderCache_['*'] = it.hasNext() ? it.next() : DriveApp.createFolder(name);
  }
  return folderCache_['*'];
}

// The Drive folder of the first screenshot uploaded through this pass's form, or null.
function formFolder_(passId) {
  if (/^workshop-/.test(passId)) passId = 'workshop'; // both workshops: the Workshop form's folder
  const tab = Object.keys(SITE_PASS).filter(function (k) { return SITE_PASS[k] === passId; })[0];
  const sh = tab && getSpreadsheet_().getSheetByName(tab);
  if (!sh || sh.getLastRow() < 2) return null;
  const values = sh.getRange(2, 1, Math.min(sh.getLastRow() - 1, 200), sh.getLastColumn()).getValues();
  for (let r = 0; r < values.length; r++) {
    for (let c = 0; c < values[r].length; c++) {
      const m = /drive\.google\.com\/(?:open\?id=|file\/d\/)([A-Za-z0-9_-]{10,})/.exec(String(values[r][c]));
      if (!m) continue;
      try {
        const parents = DriveApp.getFileById(m[1]).getParents();
        if (parents.hasNext()) return parents.next();
      } catch (err) { /* no access to that file: try the next */ }
    }
  }
  return null;
}

// Runs after pullDecisions (every 5 minutes). Can also be run by hand.
function syncSitePayments() {
  const cfg = siteConfig_();
  const get = function (path) {
    const r = UrlFetchApp.fetch(cfg.url + path, { headers: { 'X-Form-Secret': cfg.secret }, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('site answered ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 200));
    return JSON.parse(r.getContentText());
  };
  const list = get('/api/forms/site-payments').payments || [];

  // new screenshots go to Drive (a few per run, so one run never takes too long)
  let saved = 0;
  list.forEach(function (p) {
    if (p.screenshot_url || !p.has_screenshot || saved >= 25) return;
    try {
      const shot = get('/api/forms/site-payments/' + encodeURIComponent(p.id) + '/screenshot');
      const ext = { 'image/png': 'png', 'image/webp': 'webp' }[shot.type] || 'jpg';
      const folder = screenshotFolder_(p.pass_ids);
      const file = folder.createFile(Utilities.newBlob(Utilities.base64Decode(shot.base64), shot.type,
        p.id + ' · ' + p.team_name + ' · UTR ' + p.utr + '.' + ext));
      p.screenshot_url = file.getUrl();
      UrlFetchApp.fetch(cfg.url + '/api/forms/site-payments/' + encodeURIComponent(p.id) + '/saved', {
        method: 'post', contentType: 'application/json', payload: JSON.stringify({ drive_url: p.screenshot_url }),
        headers: { 'X-Form-Secret': cfg.secret }, muteHttpExceptions: true
      });
      saved++;
    } catch (err) {
      Logger.log('screenshot for ' + p.id + ' not saved: ' + err);
    }
  });

  const rows = list.map(function (p, i) {
    const people = p.people || [];
    const cap = p.captain || {};
    const members = people.filter(function (x) { return x.role !== 'captain'; })
      .map(function (x) { return [x.name || '', x.email, x.phone || '', x.college || ''].join(' · '); }).join('\n');
    return [i + 1, p.id, p.team_id, p.team_name, (p.passes || '') + (p.kind === 'members' ? ' (new members)' : ''),
            people.length, Number(p.amount), p.utr || '', cap.name || '', cap.phone || '', cap.email || '', cap.college || '',
            members, p.screenshot_url || (p.has_screenshot ? 'saving…' : ''), p.submitted_at ? new Date(p.submitted_at) : '',
            SP_STATUS[p.status] || p.status, p.decided_by || '', p.decided_at ? new Date(p.decided_at) : '', p.reason || '']
      .map(function (v) { return typeof v === 'string' ? asText_(v) : v; });
  });
  const ss = getSpreadsheet_();
  const sh = ss.getSheetByName(SP_TAB) || ss.insertSheet(SP_TAB, 0);
  sh.clear();
  sh.getRange(1, 1, 1, SP_HEAD.length).setValues([SP_HEAD]).setFontWeight('bold').setBackground('#d9ead3');
  if (rows.length) {
    sh.getRange(2, 8, rows.length, 1).setNumberFormat('@');   // UTR stays as typed
    sh.getRange(2, 10, rows.length, 1).setNumberFormat('@');  // mobile
    sh.getRange(2, 1, rows.length, SP_HEAD.length).setValues(rows);
    sh.getRange(2, 7, rows.length, 1).setNumberFormat('0.00');
    sh.getRange(2, 15, rows.length, 1).setNumberFormat('dd-MMM-yyyy HH:mm');
    sh.getRange(2, 18, rows.length, 1).setNumberFormat('dd-MMM-yyyy HH:mm');
    sh.getRange(2, 13, rows.length, 1).setWrap(true);
  }
  sh.setFrozenRows(1);
  sh.getRange(1, 1).setNote('Payments sent on the website team pages · ' + rows.length + ' · updated '
    + Utilities.formatDate(new Date(), 'Asia/Kolkata', 'dd-MMM HH:mm') + '. Rewritten after every change on the website: do not type here. Approve or reject on the admin page.');
  sh.setTabColor('#1155cc');
}
