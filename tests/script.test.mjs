import test from 'node:test';
import assert from 'node:assert/strict';
import { google } from './google.mjs';

const add = (extra = {}) => ({ action: 'add', password: 'local-test-only', code: 'talk', url: 'https://example.com/slides', ...extra });

test('saves a link and finds it again, whatever the capitals', () => {
  const g = google();
  assert.deepEqual(g.post(add({ code: 'Talk' })), { ok: true, code: 'talk' });
  assert.deepEqual(g.get({ code: 'TALK' }), { ok: true, url: 'https://example.com/slides' });
  assert.deepEqual(g.get({ code: 'nope' }), { ok: false, error: 'not-found' });
});

test('lists only the links marked public', () => {
  const g = google();
  g.post(add({ public: true, title: 'My talk' }));
  g.post(add({ code: 'secret' }));
  assert.deepEqual(g.get({ list: 'public' }).links, [{ code: 'talk', url: 'https://example.com/slides', title: 'My talk' }]);
});

test('does not replace a link unless asked', () => {
  const g = google();
  g.post(add());
  assert.equal(g.post(add({ url: 'https://example.com/other' })).error, 'exists');
  assert.equal(g.post(add({ url: 'https://example.com/other', replace: true })).ok, true);
  assert.equal(g.get({ code: 'talk' }).url, 'https://example.com/other');
  assert.equal(g.data.length, 2, 'a header and one row');
});

test('refuses a wrong password, then pauses after five', () => {
  const g = google();
  for (let i = 0; i < 5; i++) assert.equal(g.post(add({ password: 'guess' })).error, 'wrong-password');
  assert.equal(g.post(add()).error, 'locked');
  assert.equal(g.data.length, 0);
});

test('refuses to work with a short password', () => {
  assert.equal(google({ password: 'short' }).post(add({ password: 'short' })).error, 'no-password-set');
});

test('refuses bad codes, bad addresses and bad requests', () => {
  const g = google();
  for (const code of ['admin', 'a b', '../x', '', '-x']) assert.equal(g.post(add({ code })).error, 'bad-code', code);
  for (const url of ['javascript:alert(1)', 'ftp://x', 'https://a b', '']) assert.equal(g.post(add({ url })).error, 'bad-url', url);
  assert.equal(g.post('not json').error, 'bad-request');
});

test('never writes a title that the sheet would run as a formula', () => {
  const g = google();
  g.post(add({ title: '=IMPORTXML("https://example.com")' }));
  assert.ok(!g.data[1][2].startsWith('='));
});

test('lists every link only with the password, and deletes one', () => {
  const g = google();
  g.post(add());
  g.post(add({ code: 'b', public: true }));
  assert.equal(g.post({ action: 'list', password: 'guess' }).links, undefined);
  assert.deepEqual(g.post({ action: 'list', password: 'local-test-only' }).links.map(l => [l.code, l.public]), [['talk', false], ['b', true]]);
  assert.deepEqual(g.post({ action: 'delete', password: 'local-test-only', code: 'TALK' }), { ok: true, code: 'talk' });
  assert.equal(g.get({ code: 'talk' }).error, 'not-found');
  assert.equal(g.get({ code: 'b' }).ok, true);
  assert.equal(g.post({ action: 'delete', password: 'local-test-only', code: 'talk' }).error, 'not-found');
  assert.equal(g.post('null').error, 'bad-request');
});
