/**
 * ==================================================================
 *  ASTRANOVA 2K27 – the ONE payment form (payment_form.gs)
 * ==================================================================
 *  Teams now form and choose their passes on the website. The captain
 *  pays by UPI, then fills THIS form, which the website opens already
 *  filled with the payment id, Team ID, passes and amount. The captain
 *  adds the UTR and the payment screenshot. The response goes to the
 *  website as "under review"; admins approve or reject it on 7 January
 *  on astranova2k27.com/admin.html (PAYMENTS tab).
 *
 *  Add this as another file in the same Apps Script project as
 *  astranova_forms.gs and site-sync.gs (it uses getSpreadsheet_, siteConfig_,
 *  headers_ and SITE_COL from them).
 *
 *  SET UP (once):
 *   1. Run createPaymentForm() and allow the permissions. The log shows the
 *      form's links and a PRE-FILLED LINK.
 *   2. Open the form's Edit link and add a "File upload" question titled
 *      exactly:  Payment screenshot
 *      (Apps Script cannot create upload questions.) Make it required, 1 file,
 *      images only. Put it after "UPI reference (UTR)".
 *   3. Run setupPaymentSheet(): it adds the organiser columns to the PAYMENTS tab.
 *   4. On astranova2k27.com/admin.html → PAYMENTS → SETTINGS, paste the PRE-FILLED
 *      LINK from step 1 and your UPI ID, and save. Payments open on the site.
 *   5. In site-sync.gs, onResponse already sends PAYMENTS responses to the site
 *      (paste the new site-sync.gs too). Run setupSiteSync() again once.
 *  printPaymentFormLinks() prints the links again at any time.
 * ==================================================================
 */

const PAY_TAB = 'PAYMENTS';
const PQ = {
  PAYMENT: 'Payment ID',
  TEAM: 'Team ID',
  PASSES: 'Passes',
  AMOUNT: 'Amount (₹)',
  UTR: 'UPI reference (UTR)',
  SHOT: 'Payment screenshot'
};
const PAY_ORG_COLS = ['Payment status', 'Verified by', 'Verified on'];
const SITE_ADDRESS = 'https://astranova2k27.com';

function createPaymentForm() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('FORM_payment')) {
    throw new Error('the payment form already exists (script property FORM_payment). Run printPaymentFormLinks().');
  }
  const form = FormApp.create('ASTRANOVA 2K27 – Payment');
  form.setDescription(
    'ASTRANOVA 2K27 · 8–9 January 2027 · Coimbatore Institute of Technology\n\n' +
    'Open this form from your team page on ' + SITE_ADDRESS + ' (PAY → FILL THE PAYMENT FORM): ' +
    'the payment id, Team ID, passes and amount are filled in for you. Do not change them.\n\n' +
    'Pay the exact amount (paise included) by UPI first. Then give the 12-digit UPI reference (UTR) ' +
    'and upload the screenshot of the successful payment. Reused or edited screenshots disqualify the team.');
  try {
    form.setEmailCollectionType(FormApp.EmailCollectionType.VERIFIED);
  } catch (e) {
    form.setCollectEmail(true);
  }
  form.setAllowResponseEdits(true);
  form.setShowLinkToRespondAgain(false);
  form.setConfirmationMessage(
    'Payment details received. Go back to your team page: ' + SITE_ADDRESS + '/passes\n' +
    'Your passes show UNDER REVIEW within a minute and you can register for your events. ' +
    'The organisers check every payment on 7 January; your team QR appears after that.');

  form.addTextItem().setTitle(PQ.PAYMENT).setRequired(true)
    .setHelpText('Filled in by the website, like AN27P-ABCD2345. Do not change it.');
  form.addTextItem().setTitle(PQ.TEAM).setRequired(true).setHelpText('Filled in by the website.');
  form.addTextItem().setTitle(PQ.PASSES).setRequired(true).setHelpText('Filled in by the website.');
  form.addTextItem().setTitle(PQ.AMOUNT).setRequired(true).setHelpText('Filled in by the website. Pay exactly this amount.');
  form.addTextItem().setTitle(PQ.UTR).setRequired(true)
    .setHelpText('The 12-digit UPI reference number from your payment app (GPay: "UPI transaction ID").')
    .setValidation(FormApp.createTextValidation().requireTextMatchesPattern('^[0-9]{12}$')
      .setHelpText('Enter the 12 digits, no spaces').build());
  // ← add the "Payment screenshot" File upload question here by hand (step 2)
  form.addCheckboxItem().setTitle('Declaration').setRequired(true)
    .setChoiceValues(['I paid the amount above by UPI, and the screenshot is of this payment.']);

  linkToSheet_(form, PAY_TAB);
  props.setProperty('FORM_payment', form.getId());
  printPaymentFormLinks();
}

// The form's links, and the PRE-FILLED LINK for the admin page ({PAYMENT} {TEAM} {PASSES} {AMOUNT}).
function printPaymentFormLinks() {
  const id = PropertiesService.getScriptProperties().getProperty('FORM_payment');
  if (!id) throw new Error('run createPaymentForm() first');
  const form = FormApp.openById(id);
  const r = form.createResponse();
  const put = function (title, value) {
    const item = form.getItems(FormApp.ItemType.TEXT).find(function (i) { return i.getTitle() === title; });
    if (!item) throw new Error('question not found: ' + title);
    r.withItemResponse(item.asTextItem().createResponse(value));
  };
  put(PQ.PAYMENT, 'PAYMENTX');
  put(PQ.TEAM, 'TEAMX');
  put(PQ.PASSES, 'PASSESX');
  put(PQ.AMOUNT, 'AMOUNTX');
  const link = r.toPrefilledUrl()
    .replace('PAYMENTX', '{PAYMENT}').replace('TEAMX', '{TEAM}')
    .replace('PASSESX', '{PASSES}').replace('AMOUNTX', '{AMOUNT}');
  Logger.log('PAYMENT FORM\n  Share: ' + form.getPublishedUrl() + '\n  Edit:  ' + form.getEditUrl() +
    '\n\nPRE-FILLED LINK (paste this on the admin page → PAYMENTS → SETTINGS):\n' + link);
  return link;
}

// The organiser columns and "Site sync" on the PAYMENTS tab (run after adding the upload question).
function setupPaymentSheet() {
  const sh = getSpreadsheet_().getSheetByName(PAY_TAB);
  if (!sh) throw new Error('no ' + PAY_TAB + ' tab: run createPaymentForm() first');
  PAY_ORG_COLS.concat([SITE_COL]).forEach(function (name) {
    if (headers_(sh).indexOf(name) === -1) {
      sh.getRange(1, sh.getLastColumn() + 1).setValue(name).setFontWeight('bold').setBackground('#d9ead3');
    }
  });
  Logger.log('PAYMENTS tab ready.');
}

// One PAYMENTS response → the website. Called by onResponse (site-sync.gs).
function sendPaymentRow_(sh, row) {
  const head = headers_(sh);
  const values = sh.getRange(row, 1, 1, head.length).getValues()[0];
  const text = function (name) { const i = head.indexOf(name); return i === -1 ? '' : String(values[i] == null ? '' : values[i]).trim(); };
  const shotCol = head.find(function (h) { return /payment screenshot/i.test(h); });
  const emailCol = head.find(function (h) { return /^email address$/i.test(h); });
  const shotUrl = shotCol ? text(shotCol).split(',')[0].trim() : '';

  // A fingerprint of the screenshot file, so the same picture sent twice is flagged on the admin page.
  let fileHash = '';
  try {
    const m = /[?&]id=([\w-]+)/.exec(shotUrl) || /\/d\/([\w-]+)/.exec(shotUrl);
    if (m) {
      const bytes = DriveApp.getFileById(m[1]).getBlob().getBytes();
      fileHash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes)
        .map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
    }
  } catch (e) { /* no access to the file: no fingerprint */ }

  const payload = {
    source: PAY_TAB + '#' + row,
    payment_id: text(PQ.PAYMENT).toUpperCase(),
    team_id: text(PQ.TEAM),
    utr: text(PQ.UTR),
    screenshot_url: shotUrl,
    file_hash: fileHash,
    form_email: emailCol ? text(emailCol) : ''
  };

  let status;
  try {
    const cfg = siteConfig_();
    const res = UrlFetchApp.fetch(cfg.url + '/api/forms/payment', {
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
  const st = head.indexOf('Payment status') + 1;
  if (st && !sh.getRange(row, st).getValue() && status.indexOf('SENT') === 0) sh.getRange(row, st).setValue('Pending');
  return status.indexOf('SENT') === 0;
}

// Sends every PAYMENTS response again (safe: the site keeps one payment per row).
function sendAllPaymentsToSite() {
  const sh = getSpreadsheet_().getSheetByName(PAY_TAB);
  if (!sh || sh.getLastRow() < 2) return Logger.log('no payment responses yet');
  let sent = 0, failed = 0;
  for (let row = 2; row <= sh.getLastRow(); row++) {
    if (!String(sh.getRange(row, 1).getValue()).trim()) continue;
    if (sendPaymentRow_(sh, row)) sent++; else failed++;
  }
  Logger.log('Sent ' + sent + ', failed ' + failed + '. Failed rows say why in the "' + SITE_COL + '" column.');
}
