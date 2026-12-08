// goto: the Google script behind your short links. Paste this into Extensions > Apps Script of an empty Google Sheet.
// Set one script property, PASSWORD (12 characters or more), then deploy as a web app. The README has the steps.
// The sheet's columns are: code, address, title, public.

var MAX_TRIES = 5;          // wrong passwords allowed before a pause
var PAUSE_SECONDS = 15 * 60;
var RESERVED = ['admin'];
var CODE = /^[a-z0-9][a-z0-9-]{0,39}$/;
var HOURS_SHORT = 12;       // a sign-in on a device you do not keep
var HOURS_KEPT = 7 * 24;    // "keep me signed in"
var MAX_SESSIONS = 10;

function doGet(e) {
  var params = (e && e.parameter) || {};
  if (params.list === 'public') {
    var all = rows();
    return reply({ ok: true, version: versionOf(all), links: all.filter(function (r) { return r.isPublic; })
      .map(function (r) { return { code: r.code, url: r.url, title: r.title }; }) });
  }
  var code = String(params.code || '').toLowerCase();
  if (!CODE.test(code)) return reply({ ok: false, error: 'not-found' }); // not worth reading the sheet for
  var links = rows();
  var found = links.filter(function (r) { return r.code === code; })[0];
  return reply(found ? { ok: true, url: found.url, version: versionOf(links) } : { ok: false, error: 'not-found', version: versionOf(links) });
}

// Changes whenever any link does, also after editing the sheet by hand. A device compares it to know its copy is old.
function versionOf(links) {
  return digest(JSON.stringify(links.map(function (r) { return [r.code, r.url, r.title, r.isPublic]; }))).slice(0, 12);
}

function doPost(e) {
  var body;
  try { body = JSON.parse(e.postData.contents); } catch (error) { return reply({ ok: false, error: 'bad-request' }); }
  if (!body || typeof body !== 'object') return reply({ ok: false, error: 'bad-request' });

  // Only signing in takes the password. Everything else takes the pass that signing in gave out.
  if (body.action === 'login') return login(body);
  if (body.action === 'logout') {
    if (typeof body.token === 'string') PropertiesService.getScriptProperties().deleteProperty(sessionKey(body.token));
    return reply({ ok: true });
  }
  if (!signedIn(body.token)) return reply({ ok: false, error: 'signed-out' });
  if (body.action === 'list') {
    return reply({ ok: true, links: rows().map(function (r) { return { code: r.code, url: r.url, title: r.title, public: r.isPublic }; }) });
  }
  if (body.action === 'delete') return remove(String(body.code || '').toLowerCase());
  if (body.action !== 'add') return reply({ ok: false, error: 'bad-request' });

  var code = String(body.code || '').trim().toLowerCase();
  var url = String(body.url || '').trim();
  var title = String(body.title || '').trim().slice(0, 120).replace(/^[=+\-@\s]+/, ''); // never a sheet formula
  if (!CODE.test(code) || RESERVED.indexOf(code) >= 0) return reply({ ok: false, error: 'bad-code' });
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

function login(body) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000); // one guess at a time, so the count cannot be raced
  try {
    var cache = CacheService.getScriptCache();
    var tries = Number(cache.get('tries') || 0);
    if (tries >= MAX_TRIES) return reply({ ok: false, error: 'locked' });
    var store = PropertiesService.getScriptProperties();
    var password = store.getProperty('PASSWORD') || '';
    if (password.length < 12) return reply({ ok: false, error: 'no-password-set' });
    if (typeof body.password !== 'string' || digest(body.password) !== digest(password)) {
      cache.put('tries', String(tries + 1), PAUSE_SECONDS);
      return reply({ ok: false, error: 'wrong-password' });
    }
    cache.remove('tries');
    var token = Utilities.getUuid() + Utilities.getUuid();
    var expires = Date.now() + (body.keep === true ? HOURS_KEPT : HOURS_SHORT) * 3600000;
    tidySessions(store);
    store.setProperty(sessionKey(token), JSON.stringify({ expires: expires, password: digest(password) }));
    return reply({ ok: true, token: token, expires: expires });
  } finally {
    lock.releaseLock();
  }
}

// A pass is good until it expires, and stops working as soon as the password changes. Only its fingerprint is stored.
function signedIn(token) {
  if (typeof token !== 'string' || token.length < 32) return false;
  var store = PropertiesService.getScriptProperties();
  var saved = store.getProperty(sessionKey(token));
  if (!saved) return false;
  var session = JSON.parse(saved);
  return session.expires > Date.now() && session.password === digest(store.getProperty('PASSWORD') || '');
}

function tidySessions(store) {
  var all = store.getProperties();
  var live = Object.keys(all).filter(function (k) { return k.indexOf('S_') === 0; })
    .map(function (k) { return { key: k, expires: JSON.parse(all[k]).expires }; })
    .sort(function (a, b) { return b.expires - a.expires; });
  live.forEach(function (session, i) {
    if (session.expires <= Date.now() || i >= MAX_SESSIONS - 1) store.deleteProperty(session.key);
  });
}

function sessionKey(token) { return 'S_' + digest(token); }

function digest(text) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8));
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
