/**
 * ==================================================================
 *  ASTRANOVA 2K27 – per-person prices on the registration forms
 *  (update_prices.gs)
 * ==================================================================
 *  Add this as ANOTHER file in the SAME Apps Script project as
 *  astranova_forms.gs. It reads the prices from CONFIG.PASSES there
 *  (perPerson) and works on all 6 forms. It never touches the answers.
 *
 *  TO CHANGE A PRICE
 *   1. Change perPerson in CONFIG.PASSES (astranova_forms.gs). Save (Ctrl+S).
 *   2. Run updateFormPrices(). The live forms change at once.
 *      No "Deploy" is needed. Answers already sent keep the amount the
 *      team picked at that time.
 *
 *  WHAT IT SETS ON EACH FORM
 *   - the form description: price per person + a table of totals;
 *   - the PAYMENT section text: the same table;
 *   - a required question at the top of PAYMENT, "Team size and amount to pay",
 *     with one choice per team size and its total (1 member – ₹249,
 *     2 members – ₹498 …). The pick lands in the sheet as its own column;
 *   - a warning text just above the "Payment screenshot" upload question
 *     (SHOT_WARNING_TEXT below: change the words there and run again).
 *  Google Forms cannot add up a total by itself while someone fills it,
 *  so the team picks its size and the form shows the matching amount.
 *  New forms made by createPassForm_ get all of this automatically.
 * ==================================================================
 */

const MAX_MEMBERS = 4;   // captain + up to 3 members
const TEAM_SIZE_Q = 'Team size and amount to pay';
const SHOT_WARNING_TITLE = '⚠ PAYMENT SCREENSHOT: READ BEFORE YOU UPLOAD';
const SHOT_WARNING_TEXT =
  'Upload a clear screenshot of YOUR OWN payment for this team, showing the correct amount, UPI ID, ' +
  'transaction ID (UTR), date and time.\n' +
  'Make sure every detail in this form is correct.\n' +
  'Uploading a screenshot that was already sent (by your team or by any other team), or an edited or fake ' +
  'screenshot, will lead to the DISQUALIFICATION of the team.';

function updateFormPrices() {
  const props = PropertiesService.getScriptProperties();
  Object.keys(CONFIG.PASSES).forEach(function (key) {
    const pass = CONFIG.PASSES[key];
    const id = props.getProperty('FORM_' + key);
    if (!id) return Logger.log(pass.title + ': form not created yet (run create...Form first). Skipped.');
    try {
      applyPrice_(FormApp.openById(id), pass);
    } catch (err) {
      Logger.log(pass.title + ': FAILED – ' + err.message);
    }
  });
}

function priceTable_(pass) {
  const rows = [];
  for (let n = 1; n <= MAX_MEMBERS; n++) {
    rows.push((n === 1 ? '1 member (captain only)' : n + ' members') + ' – ₹' + n * pass.perPerson);
  }
  return rows;
}

function applyPrice_(form, pass) {
  const table = priceTable_(pass);
  const tableText = table.join('\n');
  const fee = '₹' + pass.perPerson;

  // 1. Description
  form.setDescription(
    CONFIG.EVENT_NAME + ' · 8–9 January 2027 · Coimbatore Institute of Technology\n\n' +
    pass.title + ' registration. One form per team, filled by the captain.\n' +
    'A team has the captain and up to 3 more members. Give every member\'s details correctly: ' +
    'they are used for entry and certificates.\n\n' +
    'Fee: ' + fee + ' per person. Amount to pay:\n' + tableText + '\n\n' +
    'Pay to UPI ID ' + CONFIG.UPI_ID + ' before filling the payment section.');

  // 2. PAYMENT section text
  const pay = form.getItems(FormApp.ItemType.PAGE_BREAK).filter(function (it) {
    return it.getTitle().trim().toUpperCase() === 'PAYMENT';
  })[0];
  if (!pay) throw new Error('no section called PAYMENT');
  pay.asPageBreakItem().setHelpText(
    'Fee: ' + fee + ' per person, counting the captain.\n' + tableText + '\n\n' +
    'Pay the amount for your team size to UPI ID ' + CONFIG.UPI_ID + '. Then pick your team size below, ' +
    'enter the transaction ID (UTR) and upload the payment screenshot.');

  // 3. Team size question at the top of PAYMENT (made once, updated on later runs)
  let q = form.getItems(FormApp.ItemType.MULTIPLE_CHOICE).filter(function (it) {
    return it.getTitle() === TEAM_SIZE_Q;
  })[0];
  const made = !q;
  if (made) {
    const added = form.addMultipleChoiceItem().setTitle(TEAM_SIZE_Q);
    q = form.getItemById(added.getId());
  }
  // always at the top of PAYMENT (also fixes one left at the end of the form by an earlier run)
  const qFrom = q.getIndex(), qTo = pay.getIndex() + 1;
  if (qFrom !== qTo) form.moveItem(qFrom, qFrom < qTo ? qTo - 1 : qTo);
  q.asMultipleChoiceItem()
    .setRequired(true)
    .setHelpText('Count the captain too. Pay exactly this amount. It must match the members you added.')
    .setChoiceValues(table);

  // 4. Existing Team ID: also accept the new WS-/TN- IDs on the older forms
  form.getItems(FormApp.ItemType.TEXT).forEach(function (it) {
    if (it.getTitle() === Q.EXISTING_ID) {
      it.asTextItem().setValidation(pattern_('^(TP|NT|HK|FL|WS|TN|tp|nt|hk|fl|ws|tn)-[0-9]{3}$', 'Format: TP-004'));
    }
  });

  // 5. Warning just above the "Payment screenshot" upload question (made once, updated on later runs)
  const warn = form.getItems(FormApp.ItemType.SECTION_HEADER).filter(function (it) {
    return it.getTitle() === SHOT_WARNING_TITLE;
  })[0];
  const shot = form.getItems(FormApp.ItemType.FILE_UPLOAD)[0];
  const txn = form.getItems(FormApp.ItemType.TEXT).filter(function (it) { return it.getTitle() === Q.TXN; })[0];
  let w = warn;
  if (!w) {
    const added = form.addSectionHeaderItem().setTitle(SHOT_WARNING_TITLE);
    w = form.getItemById(added.getId());
  }
  w.asSectionHeaderItem().setHelpText(SHOT_WARNING_TEXT);
  // keep it right before the upload question (or after the transaction ID while there is no upload question yet)
  const target = shot ? shot.getIndex() : (txn ? txn.getIndex() + 1 : pay.getIndex() + 1);
  const from = w.getIndex();
  if (from !== target - 1) form.moveItem(from, from < target ? target - 1 : target);
  if (!shot) Logger.log(pass.title + ': no Payment screenshot question yet: the warning is after the transaction ID. Run again after adding it.');

  Logger.log(pass.title + ': ' + fee + ' per person. ' +
    (made ? 'Team size question added.' : 'Team size question updated.') + '\n  ' + table.join(' | '));
}
