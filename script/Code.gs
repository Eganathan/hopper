// Hopper: the Google script behind your short links. It lives in your Google Sheet: Extensions > Apps Script.
// Add this file and Admin.html, then deploy it twice as a web app, both running as you:
//   1. "Anyone"       the public address: it only reads (open a code, list the public links)
//   2. "Only myself"  your admin page: add, edit and delete
// The README has the steps. The sheet's columns are: code, address, title, public. The "audit" tab records changes.
// Optional script property SITE_URL (for example https://go.example.com/) is shown in the admin page.
//
// Every function whose name does not end in "_" can be called from a page this script serves.
// So: only the admin page functions are without it, and each of them checks for the owner first.

var CODE_ = /^[a-z0-9][a-z0-9-]{0,39}$/;
var RESERVED_ = ['admin'];
var AUDIT_ROWS_ = 500;

// ---- public: reading only ----

function doGet(e) {
  var params = (e && e.parameter) || {};
  if (params.list === 'public') {
    var all = rows_();
    return reply_({ ok: true, version: versionOf_(all), links: all.filter(function (r) { return r.isPublic; })
      .map(function (r) { return { code: r.code, url: r.url, title: r.title }; }) });
  }
  if (params.code !== undefined) {
    var code = String(params.code).toLowerCase();
    if (!CODE_.test(code)) return reply_({ ok: false, error: 'not-found' }); // not worth reading the sheet for
    var links = rows_();
    var found = links.filter(function (r) { return r.code === code; })[0];
    return reply_(found ? { ok: true, url: found.url, version: versionOf_(links) } : { ok: false, error: 'not-found', version: versionOf_(links) });
  }
  if (!isOwner_()) return reply_({ ok: false, error: 'owner-only' });
  return HtmlService.createHtmlOutputFromFile('Admin').setTitle('Hopper: your links').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// ---- the admin page: the owner only ----

function listLinks() {
  requireOwner_();
  return {
    site: PropertiesService.getScriptProperties().getProperty('SITE_URL') || '',
    sheet: SpreadsheetApp.getActiveSpreadsheet().getUrl(),
    links: rows_().map(function (r) { return { code: r.code, url: r.url, title: r.title, public: r.isPublic }; }),
  };
}

function saveLink(link) {
  requireOwner_();
  link = link || {};
  var code = String(link.code || '').trim().toLowerCase();
  var url = String(link.url || '').trim();
  var title = String(link.title || '').trim().slice(0, 120).replace(/^[=+\-@\s]+/, ''); // never a sheet formula
  if (!CODE_.test(code) || RESERVED_.indexOf(code) >= 0) return { ok: false, error: 'bad-code' };
  if (!/^https?:\/\/[^\s<>"]+$/i.test(url) || url.length > 2000) return { ok: false, error: 'bad-url' };

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = linkSheet_();
    var existing = rows_().filter(function (r) { return r.code === code; })[0];
    if (existing && link.replace !== true) return { ok: false, error: 'exists', url: existing.url };
    // The quote keeps a code such as "1-2" from turning into a date.
    sheet.getRange(existing ? existing.row : sheet.getLastRow() + 1, 1, 1, 4).setValues([["'" + code, url, title, link.public === true]]);
    audit_((existing ? 'changed ' : 'added ') + code);
    return { ok: true, code: code };
  } finally {
    lock.releaseLock();
  }
}

function deleteLink(code) {
  requireOwner_();
  code = String(code || '').toLowerCase();
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var found = rows_().filter(function (r) { return r.code === code; })[0];
    if (!found) return { ok: false, error: 'not-found' };
    linkSheet_().deleteRow(found.row);
    audit_('deleted ' + code);
    return { ok: true, code: code };
  } finally {
    lock.releaseLock();
  }
}

// ---- inside ----

// Google says who is asking. For a stranger the address is empty. Both deployments must be "Execute as: Me": the
// check compares the caller with the account the script runs as.
function isOwner_() {
  var caller = Session.getActiveUser().getEmail();
  return caller !== '' && caller === Session.getEffectiveUser().getEmail();
}

function requireOwner_() {
  if (!isOwner_()) throw new Error('Only the owner of these links can do that.');
}

function linkSheet_() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets().filter(function (s) { return s.getName() !== 'audit'; })[0];
  if (sheet.getLastRow() === 0) sheet.getRange(1, 1, 1, 4).setValues([['code', 'address', 'title', 'public']]);
  return sheet;
}

function rows_() {
  return linkSheet_().getDataRange().getValues().slice(1).map(function (v, i) {
    return { row: i + 2, code: String(v[0]).toLowerCase(), url: String(v[1]), title: String(v[2] || ''), isPublic: v[3] === true };
  }).filter(function (r) { return r.code && /^https?:\/\//i.test(r.url); });
}

function audit_(what) {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book.getSheetByName('audit');
  if (!sheet) {
    sheet = book.insertSheet('audit', book.getSheets().length);
    sheet.appendRow(['when', 'what']);
  }
  sheet.appendRow([new Date(), what]);
  if (sheet.getLastRow() > AUDIT_ROWS_ + 1) sheet.deleteRows(2, sheet.getLastRow() - AUDIT_ROWS_ - 1);
}

// Changes whenever any link does, also after editing the sheet by hand. A device compares it to know its copy is old.
function versionOf_(links) {
  var text = JSON.stringify(links.map(function (r) { return [r.code, r.url, r.title, r.isPublic]; }));
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8)).slice(0, 12);
}

function reply_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
