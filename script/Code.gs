// goto: the Google script behind your short links. Paste this into Extensions > Apps Script of an empty Google Sheet.
// Set one script property, PASSWORD (12 characters or more), then deploy as a web app. The README has the steps.
// The sheet's columns are: code, address, title, public.

var MAX_TRIES = 5;          // wrong passwords allowed before a pause
var PAUSE_SECONDS = 15 * 60;
var RESERVED = ['admin'];

function doGet(e) {
  var params = (e && e.parameter) || {};
  if (params.list === 'public') {
    return reply({ ok: true, links: rows().filter(function (r) { return r.isPublic; })
      .map(function (r) { return { code: r.code, url: r.url, title: r.title }; }) });
  }
  var code = String(params.code || '').toLowerCase();
  var found = rows().filter(function (r) { return r.code === code; })[0];
  return reply(found ? { ok: true, url: found.url } : { ok: false, error: 'not-found' });
}

function doPost(e) {
  var body;
  try { body = JSON.parse(e.postData.contents); } catch (error) { return reply({ ok: false, error: 'bad-request' }); }
  if (!body || typeof body !== 'object') return reply({ ok: false, error: 'bad-request' });

  var cache = CacheService.getScriptCache();
  var tries = Number(cache.get('tries') || 0);
  if (tries >= MAX_TRIES) return reply({ ok: false, error: 'locked' });
  var password = PropertiesService.getScriptProperties().getProperty('PASSWORD') || '';
  if (password.length < 12) return reply({ ok: false, error: 'no-password-set' });
  if (body.password !== password) {
    cache.put('tries', String(tries + 1), PAUSE_SECONDS);
    return reply({ ok: false, error: 'wrong-password' });
  }
  cache.remove('tries');
  if (body.action === 'list') {
    return reply({ ok: true, links: rows().map(function (r) { return { code: r.code, url: r.url, title: r.title, public: r.isPublic }; }) });
  }
  if (body.action === 'delete') return remove(String(body.code || '').toLowerCase());
  if (body.action !== 'add') return reply({ ok: false, error: 'bad-request' });

  var code = String(body.code || '').trim().toLowerCase();
  var url = String(body.url || '').trim();
  var title = String(body.title || '').trim().slice(0, 120).replace(/^[=+\-@\s]+/, ''); // never a sheet formula
  if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(code) || RESERVED.indexOf(code) >= 0) return reply({ ok: false, error: 'bad-code' });
  if (!/^https?:\/\/[^\s<>"]+$/i.test(url) || url.length > 2000) return reply({ ok: false, error: 'bad-url' });

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = linkSheet();
    var existing = rows().filter(function (r) { return r.code === code; })[0];
    if (existing && !body.replace) return reply({ ok: false, error: 'exists', url: existing.url });
    // The quote keeps a code such as "1-2" from turning into a date.
    var values = [["'" + code, url, title, body.public === true]];
    sheet.getRange(existing ? existing.row : sheet.getLastRow() + 1, 1, 1, 4).setValues(values);
    return reply({ ok: true, code: code });
  } finally {
    lock.releaseLock();
  }
}

function remove(code) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var found = rows().filter(function (r) { return r.code === code; })[0];
    if (!found) return reply({ ok: false, error: 'not-found' });
    linkSheet().deleteRow(found.row);
    return reply({ ok: true, code: code });
  } finally {
    lock.releaseLock();
  }
}

function linkSheet() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  if (sheet.getLastRow() === 0) sheet.getRange(1, 1, 1, 4).setValues([['code', 'address', 'title', 'public']]);
  return sheet;
}

function rows() {
  var sheet = linkSheet();
  return sheet.getDataRange().getValues().slice(1).map(function (v, i) {
    return { row: i + 2, code: String(v[0]).toLowerCase(), url: String(v[1]), title: String(v[2] || ''), isPublic: v[3] === true };
  }).filter(function (r) { return r.code && /^https?:\/\//i.test(r.url); });
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
