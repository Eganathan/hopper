import test from 'node:test';
import assert from 'node:assert/strict';
import { google } from './google.mjs';

const PASSWORD = 'local-test-only';
const signIn = (g, extra = {}) => g.post({ action: 'login', password: PASSWORD, ...extra });
// A fresh imitation with someone already signed in.
const ready = () => {
  const g = google();
  const { token } = signIn(g);
  const add = (extra = {}) => g.post({ action: 'add', token, code: 'talk', url: 'https://example.com/slides', ...extra });
  return { g, token, add };
};

test('saves a link and finds it again, whatever the capitals', () => {
  const { g, add } = ready();
  assert.deepEqual(add({ code: 'Talk' }), { ok: true, code: 'talk' });
  assert.equal(g.get({ code: 'TALK' }).url, 'https://example.com/slides');
  assert.equal(g.get({ code: 'nope' }).error, 'not-found');
  assert.deepEqual(g.get({ code: '../x' }), { ok: false, error: 'not-found' });
});

test('lists only the links marked public to a visitor', () => {
  const { g, add } = ready();
  add({ public: true, title: 'My talk' });
  add({ code: 'secret' });
  assert.deepEqual(g.get({ list: 'public' }).links, [{ code: 'talk', url: 'https://example.com/slides', title: 'My talk' }]);
});

test('does not replace a link unless asked', () => {
  const { g, add } = ready();
  add();
  assert.equal(add({ url: 'https://example.com/other' }).error, 'exists');
  assert.equal(add({ url: 'https://example.com/other', replace: true }).ok, true);
  assert.equal(g.get({ code: 'talk' }).url, 'https://example.com/other');
  assert.equal(g.data.length, 2, 'a header and one row');
});

// A clock the test can move on.
const timed = () => {
  let now = 1_700_000_000_000;
  const g = google({ clock: () => now });
  const wrong = (device = 'a') => signIn(g, { password: 'guess', device });
  return { g, wrong, later: seconds => { now += seconds * 1000; } };
};

test('makes a device wait from the fifth wrong password, longer each time, then blocks it for a day', () => {
  const { g, wrong, later } = timed();
  for (let i = 0; i < 4; i++) assert.equal(wrong().error, 'wrong-password');
  for (const seconds of [30, 60, 120, 240, 480]) {
    assert.deepEqual(wrong(), { ok: false, error: 'wait', seconds });
    assert.equal(signIn(g, { device: 'a' }).error, 'wait', 'even the right password waits');
    later(seconds + 1);
  }
  assert.deepEqual(wrong(), { ok: false, error: 'wait', seconds: 86400 });
  assert.equal(signIn(g, { device: 'b' }).ok, true, 'another device is still let in');
});

test('locks every sign-in for a day after fifteen wrong passwords, whatever the device claims to be', () => {
  const { g, wrong, later } = timed();
  const pass = signIn(g).token;
  for (let i = 0; i < 14; i++) assert.equal(wrong(`fake-${i}`).error, 'wrong-password');
  assert.deepEqual(wrong('fake-14'), { ok: false, error: 'locked', seconds: 86400 });
  assert.equal(signIn(g, { device: 'new' }).error, 'locked');
  assert.equal(g.post({ action: 'list', token: pass }).ok, true, 'who was signed in stays in');
  const rows = g.audit().length;
  for (let i = 0; i < 20; i++) wrong('flood');
  assert.equal(g.audit().length, rows, 'refused attempts are not recorded');
  later(86401);
  assert.equal(signIn(g).ok, true);
});

test('a new password lifts the lock, and signing in says how many wrong ones there were', () => {
  const { g, wrong } = timed();
  for (let i = 0; i < 15; i++) wrong(`d${i}`);
  g.properties.set('PASSWORD', 'a-new-long-password');
  assert.equal(signIn(g, { password: 'a-new-long-password' }).missed, 15);
  assert.equal(signIn(g, { password: 'a-new-long-password' }).missed, 0);
});

test('records sign-ins in their own tab, never as a formula, and leaves the links alone', () => {
  const { g, add } = ready();
  add();
  signIn(g, { password: 'guess', device: '=1+1', agent: '=HYPERLINK("http://bad","x")' });
  assert.deepEqual(g.audit().map(r => r[1]), ['signed in', 'wrong password']);
  assert.ok(g.audit().every(r => !/^[=+@-]/.test(r[2]) && !/^[=+@-]/.test(r[3]) && !/[="(]/.test(r[3])));
  assert.deepEqual(g.tabs.map(t => t.getName()), ['Sheet1', 'audit']);
  assert.equal(g.get({ code: 'talk' }).ok, true);
});

test('keeps the last 500 records', () => {
  const g = google();
  for (let i = 0; i < 520; i++) signIn(g);
  assert.equal(g.audit().length, 500);
});

test('refuses to work with a short password', () => {
  assert.equal(google({ password: 'short' }).post({ action: 'login', password: 'short' }).error, 'no-password-set');
});

test('changes nothing without a pass, and the password alone is not one', () => {
  const g = google();
  for (const body of [{ action: 'list' }, { action: 'add', password: PASSWORD, code: 'x', url: 'https://a.b' }, { action: 'delete', token: 'y'.repeat(72), code: 'x' }])
    assert.equal(g.post(body).error, 'signed-out', body.action);
  assert.equal(g.data.length, 0);
});

test('a pass ends on sign out, on expiry and on a password change, and is not stored as it is', () => {
  const a = ready();
  assert.ok(![...a.g.properties.entries()].flat().join(' ').includes(a.token));
  a.g.post({ action: 'logout', token: a.token });
  assert.equal(a.add().error, 'signed-out');

  const b = ready();
  b.g.properties.set('PASSWORD', 'a-new-long-password');
  assert.equal(b.add().error, 'signed-out');

  const c = ready();
  const [key] = [...c.g.properties.keys()].filter(k => k.startsWith('S_'));
  c.g.properties.set(key, JSON.stringify({ ...JSON.parse(c.g.properties.get(key)), expires: Date.now() - 1 }));
  assert.equal(c.add().error, 'signed-out');
});

test('keeps a longer sign-in only when asked, and no more than ten at once', () => {
  const g = google();
  const hours = answer => Math.round((answer.expires - Date.now()) / 3600000);
  assert.equal(hours(signIn(g)), 12);
  assert.equal(hours(signIn(g, { keep: true })), 168);
  for (let i = 0; i < 15; i++) signIn(g);
  assert.equal([...g.properties.keys()].filter(k => k.startsWith('S_')).length, 10);
});

test('refuses bad codes, bad addresses and bad requests', () => {
  const { g, add } = ready();
  for (const code of ['admin', 'a b', '../x', '', '-x']) assert.equal(add({ code }).error, 'bad-code', code);
  for (const url of ['javascript:alert(1)', 'ftp://x', 'https://a b', '']) assert.equal(add({ url }).error, 'bad-url', url);
  assert.equal(g.post('not json').error, 'bad-request');
  assert.equal(g.post('null').error, 'bad-request');
});

test('never writes a title that the sheet would run as a formula', () => {
  const { g, add } = ready();
  add({ title: '=IMPORTXML("https://example.com")' });
  assert.ok(!g.data[1][2].startsWith('='));
});

test('lists every link when signed in, and deletes one', () => {
  const { g, token, add } = ready();
  add();
  add({ code: 'b', public: true });
  assert.deepEqual(g.post({ action: 'list', token }).links.map(l => [l.code, l.public]), [['talk', false], ['b', true]]);
  assert.deepEqual(g.post({ action: 'delete', token, code: 'TALK' }), { ok: true, code: 'talk' });
  assert.equal(g.get({ code: 'talk' }).error, 'not-found');
  assert.equal(g.get({ code: 'b' }).ok, true);
  assert.equal(g.post({ action: 'delete', token, code: 'talk' }).error, 'not-found');
});

test('the version changes with any link, public or not, and with a hand edit of the sheet', () => {
  const { g, add } = ready();
  const version = () => g.get({ list: 'public' }).version;
  const empty = version();
  add({ code: 'secret' });
  const one = version();
  assert.notEqual(one, empty);
  assert.equal(version(), one, 'the same until something changes');
  assert.equal(g.get({ code: 'secret' }).version, one);
  g.data[1][1] = 'https://example.com/edited-by-hand';
  assert.notEqual(version(), one);
});
