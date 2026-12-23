/**
 * ==================================================================
 *  ASTRANOVA 2K27 – Registration forms (manual / Google Sheets version)
 * ==================================================================
 *  RUN ORDER (script.google.com → New project → paste this file):
 *   1. Edit CONFIG below (UPI ID, prices per person, flagship event).
 *   2. Run createAllForms()  – or createTechForm(), createNonTechForm(),
 *      createHackathonForm(), createFlagshipForm(), createWorkshopForm(),
 *      createTechNonTechForm() one at a time. Forms that already exist
 *      are skipped, so createAllForms() only makes the missing ones.
 *      Allow the permissions it asks for. The links are in the log.
 *   3. In EACH form, add the "Payment screenshot" File upload question
 *      by hand (Apps Script cannot create File upload questions).
 *   4. Run setupSheets() ONCE, after step 3. It adds the organiser
 *      columns (Team ID, Payment status, …) and the Team ID trigger.
 *   listForms() prints all links again at any time.
 *   PRICES: change perPerson below, then run updateFormPrices()
 *   (file update_prices.gs). The live forms change at once.
 * ==================================================================
 */

const TECH_EVENTS = [
  'Paper Presentation (1-4 players)',
  'Competitive Programming (solo: each ticked member plays alone)',
  'Craziest Website Wins (2-3 players)',
  'Imposter: Code (4 players)',
  'Syntax Speedway (2-4 players)',
  'Bomb Diffuse (3 players)',
  'Capture the Flag (2-3 players)',
  'Comic Code (3 players)'
];
const NONTECH_EVENTS = [
  'Anime Quiz (3 players)',
  'Carrom (1-2 players)',
  'Sync and Conquer (3 players)',
  'IPL Auction (3 players)',
  'Escape Room (3-4 players)',
  'Guess the Object (2-3 players)',
  'Blindfold Maze (3 players)'
];

const CONFIG = {
  EVENT_NAME: 'ASTRANOVA 2K27',
  SHEET_NAME: 'ASTRANOVA 2K27 - Registrations',
  UPI_ID: 'EDIT-ME@upi',                       // EDIT: the UPI ID teams pay to
  PASSES: {
    // perPerson = rupees per person (the captain counts). Change it, then run updateFormPrices().
    tech: {
      title: 'TECH PASS', perPerson: 249, tab: 'FR_TECH', prefix: 'TP',
      events: TECH_EVENTS
    },
    nontech: {
      title: 'NON-TECH PASS', perPerson: 199, tab: 'FR_NONTECH', prefix: 'NT',
      events: NONTECH_EVENTS
    },
    hackathon: {
      title: 'HACKATHON PASS', perPerson: 249, tab: 'FR_HACKATHON', prefix: 'HK',
      events: [] // the whole team (1-4) plays the hackathon: no line-up question
    },
    flagship: {
      title: 'FLAGSHIP PASS', perPerson: 200, tab: 'FR_FLAGSHIP', prefix: 'FL',
      events: ['Survival Syndicate (Round 1 The Oxygen Rush + Round 2 Predator’s Pursuit for the top 6)']
    },
    workshop: {
      title: 'WORKSHOP PASS', perPerson: 149, tab: 'FR_WORKSHOP', prefix: 'WS',
      events: [] // every member added attends the workshop: no line-up question
    },
    technontech: {
      title: 'TECH + NON-TECH PASS', perPerson: 349, tab: 'FR_TECHNONTECH', prefix: 'TN',
      events: TECH_EVENTS.concat(NONTECH_EVENTS)
    }
  }
};

// Question titles that the sheet code looks for. Keep them in step with the form.
const Q = {
  EXISTING_ID: 'Existing Team ID (only if your team already registered for another pass)',
  CAPTAIN_EMAIL: 'Captain - Email ID',
  TXN: 'Transaction ID / UTR'
};
const ORG_COLS = ['Team ID', 'Payment status', 'Verified by', 'Verified on', 'Remarks'];
const STATUSES = ['Pending', 'Verified', 'Rejected'];
const GRID_COLUMNS = ['Captain', 'Member 2', 'Member 3', 'Member 4'];

/* ---------------- 1. creating the forms ---------------- */

function createAllForms() {
  Object.keys(CONFIG.PASSES).forEach(function (key) {
    try {
      createPassForm_(key);
    } catch (err) {
      Logger.log('SKIPPED ' + CONFIG.PASSES[key].title + ': ' + err.message);
    }
  });
  listForms();
}
function createTechForm() { createPassForm_('tech'); }
function createNonTechForm() { createPassForm_('nontech'); }
function createHackathonForm() { createPassForm_('hackathon'); }
function createFlagshipForm() { createPassForm_('flagship'); }
function createWorkshopForm() { createPassForm_('workshop'); }
function createTechNonTechForm() { createPassForm_('technontech'); }

function createPassForm_(key) {
  const pass = CONFIG.PASSES[key];
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('FORM_' + key)) {
    throw new Error('this form already exists. To make it again, delete the script property FORM_' + key +
      ' (Project Settings → Script Properties) and the tab ' + pass.tab + ' in the sheet.');
  }

  const form = FormApp.create(CONFIG.EVENT_NAME + ' – ' + pass.title + ' Registration');
  form.setDescription(
    CONFIG.EVENT_NAME + ' · 8–9 January 2027 · Coimbatore Institute of Technology\n\n' +
    pass.title + ' registration. One form per team, filled by the captain.\n' +
    'A team has the captain and up to 3 more members. Give every member\'s details correctly: ' +
    'they are used for entry and certificates.\n\n' +
    'Fee: ₹' + pass.perPerson + ' per person. Pay to UPI ID ' + CONFIG.UPI_ID + ' before filling the payment section.');
  try {
    form.setEmailCollectionType(FormApp.EmailCollectionType.VERIFIED);
  } catch (e) {
    form.setCollectEmail(true); // older API
  }
  form.setAllowResponseEdits(true);
  form.setProgressBar(true);
  form.setShowLinkToRespondAgain(false);
  form.setConfirmationMessage(
    'Registration received. The organisers will verify your payment and send your Team ID. ' +
    'Keep your transaction ID and screenshot until then.');

  // Section 1: team and captain
  form.addSectionHeaderItem().setTitle('TEAM');
  form.addTextItem().setTitle('Team name').setRequired(true)
    .setValidation(maxLen_(40, 'At most 40 characters'));
  form.addTextItem().setTitle(Q.EXISTING_ID)
    .setHelpText('For example TP-004. Leave this empty if this is your team\'s first pass.')
    .setValidation(pattern_('^(TP|NT|HK|FL|WS|TN|tp|nt|hk|fl|ws|tn)-[0-9]{3}$', 'Format: TP-004'));
  form.addSectionHeaderItem().setTitle('CAPTAIN');
  addPerson_(form, 'Captain');
  const askM2 = form.addMultipleChoiceItem().setTitle('Add Member 2?').setRequired(true);

  // Sections 2–4: members (each one optional, chosen with the Yes/No question)
  const m2 = form.addPageBreakItem().setTitle('MEMBER 2');
  addPerson_(form, 'Member 2');
  const askM3 = form.addMultipleChoiceItem().setTitle('Add Member 3?').setRequired(true);

  const m3 = form.addPageBreakItem().setTitle('MEMBER 3');
  addPerson_(form, 'Member 3');
  const askM4 = form.addMultipleChoiceItem().setTitle('Add Member 4?').setRequired(true);

  const m4 = form.addPageBreakItem().setTitle('MEMBER 4');
  addPerson_(form, 'Member 4');

  // Section 5: who plays which event (not for the hackathon: the whole team plays)
  let eventsPage = null;
  if (pass.events.length) {
    eventsPage = form.addPageBreakItem().setTitle('EVENTS')
      .setHelpText('Tick who plays each event. Leave a row empty if your team will not play that event. ' +
        'Player limits are in brackets. Tick only members you added.');
    form.addCheckboxGridItem().setTitle('Event line-up')
      .setRows(pass.events)
      .setColumns(GRID_COLUMNS);
  }

  // Section 6: payment
  const payPage = form.addPageBreakItem().setTitle('PAYMENT')
    .setHelpText('Pay ₹' + pass.perPerson + ' per person to UPI ID ' + CONFIG.UPI_ID + '. Then enter the transaction ID (UTR) ' +
      'and upload the payment screenshot.');
  form.addTextItem().setTitle(Q.TXN).setRequired(true)
    .setHelpText('The 12-digit UPI reference / UTR number shown in your payment app.')
    .setValidation(pattern_('^[A-Za-z0-9]{6,35}$', 'Letters and numbers only, no spaces'));
  // ← Add the "Payment screenshot" File upload question here by hand (step 3).
  form.addCheckboxItem().setTitle('Declaration').setRequired(true)
    .setChoiceValues(['The details above are correct, and every member listed has agreed to join this team.']);

  // Branching: "No" skips the remaining member sections.
  const after = eventsPage || payPage;
  askM2.setChoices([askM2.createChoice('Yes', m2), askM2.createChoice('No, continue', after)]);
  askM3.setChoices([askM3.createChoice('Yes', m3), askM3.createChoice('No, continue', after)]);
  askM4.setChoices([askM4.createChoice('Yes', m4), askM4.createChoice('No, continue', after)]);
  // Member 4's section flows straight on to the next section (events or payment).

  applyPrice_(form, pass); // price table + "Team size and amount to pay" (update_prices.gs)
  linkToSheet_(form, pass.tab);
  props.setProperty('FORM_' + key, form.getId());
  Logger.log(pass.title + '\n  Share: ' + form.getPublishedUrl() + '\n  Edit:  ' + form.getEditUrl());
  return form;
}

// Name, email, phone, college, register number for one person.
function addPerson_(form, who) {
  const t = function (s) { return who + ' - ' + s; };
  form.addTextItem().setTitle(t('Full name')).setRequired(true)
    .setValidation(maxLen_(60, 'At most 60 characters'));
  form.addTextItem().setTitle(t('Email ID')).setRequired(true)
    .setValidation(FormApp.createTextValidation().requireTextIsEmail().setHelpText('Enter a valid email ID').build());
  form.addTextItem().setTitle(t('Phone number')).setRequired(true)
    .setHelpText('10-digit mobile number, without +91')
    .setValidation(pattern_('^[6-9][0-9]{9}$', 'Enter a 10-digit mobile number without +91'));
  form.addTextItem().setTitle(t('College name')).setRequired(true)
    .setValidation(maxLen_(100, 'At most 100 characters'));
  form.addTextItem().setTitle(t('College register number')).setRequired(true)
    .setValidation(pattern_('^[A-Za-z0-9/-]{3,30}$', 'Letters, numbers, / and - only'));
}

function pattern_(re, help) {
  return FormApp.createTextValidation().requireTextMatchesPattern(re).setHelpText(help).build();
}
function maxLen_(n, help) {
  return FormApp.createTextValidation().requireTextLengthLessThanOrEqualTo(n).setHelpText(help).build();
}

/* ---------------- the spreadsheet ---------------- */

function getSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('SHEET_ID');
  if (id) {
    try { return SpreadsheetApp.openById(id); } catch (e) { /* deleted: make a new one */ }
  }
  const ss = SpreadsheetApp.create(CONFIG.SHEET_NAME);
  props.setProperty('SHEET_ID', ss.getId());
  Logger.log('Spreadsheet: ' + ss.getUrl());
  return ss;
}

// Sends the form's answers to the shared spreadsheet and renames the new tab (FR_TECH …).
function linkToSheet_(form, tab) {
  const ssId = getSpreadsheet_().getId();
  form.setDestination(FormApp.DestinationType.SPREADSHEET, ssId);
  for (let i = 0; i < 10; i++) {
    SpreadsheetApp.flush();
    const sheet = SpreadsheetApp.openById(ssId).getSheets().find(function (s) {
      const url = s.getFormUrl();
      if (!url) return false;
      try { return FormApp.openByUrl(url).getId() === form.getId(); } catch (e) { return false; }
    });
    if (sheet) {
      sheet.setName(tab);
      return;
    }
    Utilities.sleep(1500);
  }
  Logger.log('Could not find the response tab for ' + tab + ': please rename it by hand.');
}

function listForms() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('SHEET_ID');
  if (id) Logger.log('Spreadsheet: ' + SpreadsheetApp.openById(id).getUrl());
  Object.keys(CONFIG.PASSES).forEach(function (key) {
    const fid = props.getProperty('FORM_' + key);
    if (!fid) return Logger.log(CONFIG.PASSES[key].title + ': not created yet');
    const f = FormApp.openById(fid);
    Logger.log(CONFIG.PASSES[key].title + '\n  Share: ' + f.getPublishedUrl() + '\n  Edit:  ' + f.getEditUrl());
  });
}

/* ---------------- 4. organiser columns + Team ID trigger ---------------- */

function setupSheets() {
  const ss = getSpreadsheet_();
  Object.keys(CONFIG.PASSES).forEach(function (key) {
    const tab = CONFIG.PASSES[key].tab;
    const sh = ss.getSheetByName(tab);
    if (!sh) return Logger.log('No tab ' + tab + ': create that form first.');
    if (headers_(sh).indexOf('Team ID') !== -1) return Logger.log(tab + ': columns already added.');

    const start = sh.getLastColumn() + 1;
    sh.getRange(1, start, 1, ORG_COLS.length).setValues([ORG_COLS])
      .setFontWeight('bold').setBackground('#fff2cc');
    const rows = Math.max(1, sh.getMaxRows() - 1);
    const status = sh.getRange(2, start + 1, rows, 1);
    status.setDataValidation(SpreadsheetApp.newDataValidation()
      .requireValueInList(STATUSES, true).setAllowInvalid(false).build());
    sh.getRange(2, start + 3, rows, 1).setNumberFormat('dd-mmm-yyyy hh:mm');

    const rules = sh.getConditionalFormatRules();
    rules.push(
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Verified').setBackground('#d9ead3').setRanges([status]).build(),
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Rejected').setBackground('#f4cccc').setRanges([status]).build(),
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Pending').setBackground('#fce5cd').setRanges([status]).build());
    sh.setConditionalFormatRules(rules);
    sh.setFrozenRows(1);
    Logger.log(tab + ': organiser columns added.');
  });

  // The blank first tab of a new spreadsheet is not needed.
  const blank = ss.getSheetByName('Sheet1');
  if (blank && ss.getSheets().length > 1 && blank.getLastRow() === 0) ss.deleteSheet(blank);

  const has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'handleFormSubmit'; });
  if (!has) {
    ScriptApp.newTrigger('handleFormSubmit').forSpreadsheet(ss).onFormSubmit().create();
    Logger.log('Team ID trigger created.');
  }
}

/**
 * Runs on every new (or edited) response.
 * Team ID: the existing ID the team typed (if it exists) → else the same captain email
 * in any pass → else a new ID (TP-001, NT-001, HK-001, FL-001 …).
 * Also flags a transaction ID that was already used, and repeat forms from the same captain.
 */
function handleFormSubmit(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sh = e.range.getSheet();
    const key = Object.keys(CONFIG.PASSES).find(function (k) { return CONFIG.PASSES[k].tab === sh.getName(); });
    if (!key) return;
    const row = e.range.getRow();
    const head = headers_(sh);
    const col = function (name) { return head.indexOf(name) + 1; };
    const idCol = col('Team ID');
    if (!idCol) return; // setupSheets() not run yet
    if (String(sh.getRange(row, idCol).getValue()).trim()) return; // an edited response keeps its ID

    const read = function (name) { const c = col(name); return c ? String(sh.getRange(row, c).getValue()).trim() : ''; };
    const given = read(Q.EXISTING_ID).toUpperCase();
    const email = read(Q.CAPTAIN_EMAIL).toLowerCase();
    const txn = read(Q.TXN).toUpperCase();

    const all = allRows_(sh.getParent());
    const others = all.filter(function (r) { return !(r.tab === sh.getName() && r.row === row); });
    const notes = [];
    let id = '';

    if (given) {
      if (others.some(function (r) { return r.id === given; })) id = given;
      else notes.push('Team ID ' + given + ' given but not found');
    }
    if (!id && email) {
      const m = others.find(function (r) { return r.id && r.email === email; });
      if (m) {
        id = m.id;
        notes.push(m.tab === sh.getName()
          ? 'REPEAT form from this captain (also row ' + m.row + '): keep the latest'
          : 'Same captain email as ' + m.tab + ' row ' + m.row);
      }
    }
    if (!id) {
      const prefix = CONFIG.PASSES[key].prefix;
      let max = 0;
      all.forEach(function (r) {
        const mm = /^([A-Z]{2})-(\d+)$/.exec(r.id);
        if (mm && mm[1] === prefix) max = Math.max(max, Number(mm[2]));
      });
      id = prefix + '-' + String(max + 1).padStart(3, '0');
    }
    if (txn) {
      const d = others.find(function (r) { return r.txn === txn; });
      if (d) notes.push('DUPLICATE transaction ID: same as ' + d.tab + ' row ' + d.row);
    }

    sh.getRange(row, idCol).setValue(id);
    const st = col('Payment status');
    if (st && !sh.getRange(row, st).getValue()) sh.getRange(row, st).setValue('Pending');
    const rm = col('Remarks');
    if (rm && notes.length) sh.getRange(row, rm).setValue(notes.join(' · '));
  } catch (err) {
    console.error('handleFormSubmit failed: ' + err.message);
  } finally {
    lock.releaseLock();
  }
}

function headers_(sh) {
  if (sh.getLastColumn() < 1) return [];
  return sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
}

// Every response row of the four tabs: { tab, row, id, email, txn }
function allRows_(ss) {
  const out = [];
  Object.keys(CONFIG.PASSES).forEach(function (k) {
    const sh = ss.getSheetByName(CONFIG.PASSES[k].tab);
    if (!sh || sh.getLastRow() < 2) return;
    const data = sh.getDataRange().getValues();
    const h = data[0].map(function (x) { return String(x).trim(); });
    const iId = h.indexOf('Team ID'), iEm = h.indexOf(Q.CAPTAIN_EMAIL), iTx = h.indexOf(Q.TXN);
    for (let r = 1; r < data.length; r++) {
      out.push({
        tab: sh.getName(),
        row: r + 1,
        id: iId >= 0 ? String(data[r][iId]).trim().toUpperCase() : '',
        email: iEm >= 0 ? String(data[r][iEm]).trim().toLowerCase() : '',
        txn: iTx >= 0 ? String(data[r][iTx]).trim().toUpperCase() : ''
      });
    }
  });
  return out;
}
