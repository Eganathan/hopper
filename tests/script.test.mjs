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

test('refuses a wrong password, then pauses after five, without signing out who is already in', () => {
  const { g, add } = ready();
  for (let i = 0; i < 5; i++) assert.equal(signIn(g, { password: 'guess' }).error, 'wrong-password');
  assert.equal(signIn(g).error, 'locked');
  assert.equal(add().ok, true);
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
