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
 *      and adds pullDecisions every 10 minutes.
 *   3. Run sendAllToSite() once to send the responses you already have.
 *
 *  What happens then:
 *   - every new or edited response gets its Team ID (as before) and is sent to the site
 *     as a PENDING registration; the "Site sync" column says SENT or the error;
 *   - an admin approves or rejects it on astranova2k27.com/admin.html;
 *   - every 10 minutes pullDecisions writes the decision back here:
 *     Payment status (Verified / Rejected), Verified by, Verified on, Site sync (site team id).
 *  The website is where payments are approved. Do not change Payment status by hand any more.
 * ==================================================================
 */

const SITE_PASS = { FR_TECH: 'tech', FR_NONTECH: 'non-tech', FR_HACKATHON: 'hackathon', FR_FLAGSHIP: 'flagship' };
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
  ScriptApp.newTrigger('pullDecisions').timeBased().everyMinutes(10).create();
  Logger.log('Site sync is on. Now run sendAllToSite() once.');
}

/* ---------------- sending ---------------- */

// Form-submit trigger (new and edited responses).
function onResponse(e) {
  handleFormSubmit(e); // Team ID, Payment status = Pending, duplicate checks (forms script)
  const sh = e.range.getSheet();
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

// Time trigger (every 10 minutes): writes approvals / rejections made on the website into the sheet.
function pullDecisions() {
  const cfg = siteConfig_();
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
    set(SITE_COL, d.status === 'approved' ? 'APPROVED · site team ' + d.team_id : 'REJECTED · ' + (d.reason || ''));
  });
}
