import test from 'node:test';
import assert from 'node:assert/strict';
import { google } from './google.mjs';

const PASSWORD = 'local-test-only';
// A fresh imitation with a clock the test moves on: a code works once, so each sign-in takes the next one.
const timed = (options = {}) => {
  let now = 1_700_000_000_000;
  const g = google({ ...options, clock: () => now });
  g.later = seconds => { now += seconds * 1000; };
  g.now = () => now;
  return g;
};
const signIn = (g, extra = {}) => {
  g.later(30);
  return g.post({ action: 'login', password: PASSWORD, code: g.code(), ...extra });
};
// Someone already signed in.
const ready = () => {
  const g = timed();
  const { token } = signIn(g);
  const add = (extra = {}) => g.post({ action: 'add', token, code: 'talk', url: 'https://example.com/slides', ...extra });
  return { g, token, add };
};
const wrongPassword = (g, device = 'a') => signIn(g, { password: 'guess', device });
const wrongCode = (g, device = 'a') => signIn(g, { code: '000000', device });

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

test('makes a device wait from the fifth wrong attempt, longer each time, then blocks it for a day', () => {
  const g = timed();
  for (let i = 0; i < 4; i++) assert.equal(wrongPassword(g).error, 'wrong-sign-in');
  for (const seconds of [30, 60, 120, 240, 480]) {
    assert.deepEqual(wrongPassword(g), { ok: false, error: 'wait', seconds });
    // asked at once, without the helper that moves the clock on
    assert.equal(g.post({ action: 'login', password: PASSWORD, code: g.code(), device: 'a' }).error, 'wait', 'even the right ones wait');
    g.later(seconds);
  }
  assert.deepEqual(wrongPassword(g), { ok: false, error: 'wait', seconds: 86400 });
});

test('a stranger without the password cannot lock the owner out, however many devices they claim', () => {
  const g = timed();
  for (let i = 0; i < 300; i++) assert.equal(wrongPassword(g, `fake-${i}`).error, 'wrong-sign-in');
  assert.equal(signIn(g, { device: 'mine' }).ok, true);
  assert.ok(g.properties.size < 20, 'the store does not grow with them');
  assert.ok(g.audit().length <= 102, 'nor does the audit');
});

test('never says whether the password or the code was wrong', () => {
  const g = timed();
  assert.deepEqual(wrongPassword(g, 'x'), wrongCode(g, 'y'));
});

test('locks all sign-ins for a day after five wrong codes with the right password', () => {
  const g = timed();
  const pass = signIn(g).token;
  for (let i = 0; i < 4; i++) assert.equal(wrongCode(g, `d${i}`).error, 'wrong-sign-in');
  assert.deepEqual(wrongCode(g, 'd4'), { ok: false, error: 'locked', seconds: 86400 });
  assert.equal(signIn(g, { device: 'mine' }).error, 'locked');
  assert.equal(wrongPassword(g, 'z').error, 'wrong-sign-in', 'a wrong password learns nothing');
  assert.equal(g.post({ action: 'list', token: pass }).ok, true, 'who was signed in stays in');
  assert.ok(g.audit().some(r => /Change your password/.test(r[1])));
  g.later(86400);
  assert.equal(signIn(g).ok, true);
});

test('a new password lifts the lock, and signing in says how many wrong attempts there were', () => {
  const g = timed();
  for (let i = 0; i < 5; i++) wrongCode(g, `d${i}`);
  g.properties.set('PASSWORD', 'a-new-long-password');
  assert.equal(signIn(g, { password: 'a-new-long-password' }).missed, 5);
  assert.equal(signIn(g, { password: 'a-new-long-password' }).missed, 0);
});

test('a code that has been used is not accepted again, and is not counted as a wrong one', () => {
  const g = timed();
  g.later(30);
  const body = { action: 'login', password: PASSWORD, code: g.code() };
  assert.equal(g.post(body).ok, true);
  assert.equal(g.post(body).error, 'code-used');
  assert.equal(signIn(g).missed, 0);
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
  const g = timed();
  for (let i = 0; i < 520; i++) signIn(g);
  assert.equal(g.audit().length, 500);
});

test('refuses to work with a short password', () => {
  assert.equal(google({ password: 'short' }).post({ action: 'login', password: 'short' }).error, 'no-password-set');
  assert.equal(google({ secret: '' }).post({ action: 'login', password: PASSWORD }).error, 'no-two-step');
});

test('changes nothing without a pass, and the password alone is not one', () => {
  const g = google();
  for (const body of [{ action: 'list' }, { action: 'add', password: PASSWORD, code: 'x', url: 'https://a.b' }, { action: 'delete', token: 'y'.repeat(72), code: 'x' }])
    assert.equal(g.post(body).error, 'signed-out', body.action);
  assert.equal(g.data.length, 0);
});

test('a pass ends on sign out, on expiry, on a password or key change, and is not stored as it is', () => {
  const a = ready();
  assert.ok(![...a.g.properties.entries()].flat().join(' ').includes(a.token));
  a.g.post({ action: 'logout', token: a.token });
  assert.equal(a.add().error, 'signed-out');

  const b = ready();
  b.g.properties.set('PASSWORD', 'a-new-long-password');
  assert.equal(b.add().error, 'signed-out');

  const d = ready();
  d.g.setUp();
  assert.equal(d.add().error, 'signed-out');

  const c = ready();
  const [key] = [...c.g.properties.keys()].filter(k => k.startsWith('S_'));
  c.g.properties.set(key, JSON.stringify({ ...JSON.parse(c.g.properties.get(key)), expires: c.g.now() - 1 }));
  assert.equal(c.add().error, 'signed-out');
});

test('keeps a longer sign-in only when asked, and no more than ten at once', () => {
  const g = timed();
  const hours = answer => Math.round((answer.expires - g.now()) / 3600000);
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
