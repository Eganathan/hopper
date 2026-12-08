import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { google } from './google.mjs';

const link = (extra = {}) => ({ code: 'talk', url: 'https://example.com/slides', ...extra });

test('saves a link and finds it again, whatever the capitals', () => {
  const g = google();
  assert.deepEqual(g.run('saveLink', link({ code: 'Talk' })), { ok: true, code: 'talk' });
  assert.equal(g.get({ code: 'TALK' }).url, 'https://example.com/slides');
  assert.equal(g.get({ code: 'nope' }).error, 'not-found');
  assert.deepEqual(g.get({ code: '../x' }), { ok: false, error: 'not-found' });
});

test('shows a visitor only the public links', () => {
  const g = google();
  g.run('saveLink', link({ public: true, title: 'My talk' }));
  g.run('saveLink', link({ code: 'secret' }));
  g.as('');
  assert.deepEqual(g.get({ list: 'public' }).links, [{ code: 'talk', url: 'https://example.com/slides', title: 'My talk' }]);
});

test('a stranger, or another Google account, can only read', () => {
  const g = google();
  g.run('saveLink', link());
  for (const who of ['', 'someone@example.com']) {
    g.as(who);
    assert.equal(g.get({}).error, 'owner-only', 'no admin page');
    assert.throws(() => g.run('listLinks'), /Only the owner/);
    assert.throws(() => g.run('saveLink', link({ code: 'evil' })), /Only the owner/);
    assert.throws(() => g.run('deleteLink', 'talk'), /Only the owner/);
    assert.equal(g.get({ code: 'talk' }).ok, true, 'links still open');
  }
  assert.equal(g.data.length, 2);
  assert.deepEqual(g.audit(), ['added talk']);
});

test('gives the owner the admin page, and nothing can be changed by visiting an address', () => {
  const g = google();
  assert.deepEqual(g.get({}), { page: 'Admin' });
  assert.equal(g.context.doPost, undefined, 'the public address takes no writes');
  assert.ok(existsSync(new URL('../script/Admin.html', import.meta.url)));
});

test('only the guarded functions can be called from a page', () => {
  const open = google().functions().filter(name => !name.endsWith('_')).sort();
  assert.deepEqual(open, ['deleteLink', 'doGet', 'listLinks', 'saveLink']);
  // The admin page calls nothing else.
  const page = readFileSync(new URL('../script/Admin.html', import.meta.url), 'utf8');
  const called = [...page.matchAll(/call\('[^']*', '(\w+)'/g)].map(m => m[1]).sort();
  assert.deepEqual([...new Set(called)], ['deleteLink', 'listLinks', 'saveLink']);
});

test('does not replace a link unless asked', () => {
  const g = google();
  g.run('saveLink', link());
  assert.equal(g.run('saveLink', link({ url: 'https://example.com/other' })).error, 'exists');
  assert.equal(g.run('saveLink', link({ url: 'https://example.com/other', replace: true })).ok, true);
  assert.equal(g.get({ code: 'talk' }).url, 'https://example.com/other');
  assert.equal(g.data.length, 2, 'a header and one row');
});

test('lists everything for the owner, deletes one, and records the changes', () => {
  const g = google({ properties: { SITE_URL: 'https://go.example.com/' } });
  g.run('saveLink', link());
  g.run('saveLink', link({ code: 'b', public: true }));
  const { site, links } = g.run('listLinks');
  assert.equal(site, 'https://go.example.com/');
  assert.deepEqual(links.map(l => [l.code, l.public]), [['talk', false], ['b', true]]);
  assert.deepEqual(g.run('deleteLink', 'TALK'), { ok: true, code: 'talk' });
  assert.equal(g.run('deleteLink', 'talk').error, 'not-found');
  assert.equal(g.get({ code: 'b' }).ok, true);
  assert.deepEqual(g.audit(), ['added talk', 'added b', 'deleted talk']);
  assert.deepEqual(g.tabs.map(t => t.getName()), ['Sheet1', 'audit']);
});

test('refuses bad codes and addresses, and never writes a sheet formula', () => {
  const g = google();
  for (const code of ['admin', 'a b', '../x', '', '-x']) assert.equal(g.run('saveLink', link({ code })).error, 'bad-code', code);
  for (const url of ['javascript:alert(1)', 'ftp://x', 'https://a b', '']) assert.equal(g.run('saveLink', link({ url })).error, 'bad-url', url);
  g.run('saveLink', link({ title: '=IMPORTXML("https://example.com")' }));
  assert.ok(!g.data[1][2].startsWith('='));
});

test('the version changes with any link, public or not, and with a hand edit of the sheet', () => {
  const g = google();
  const version = () => g.get({ list: 'public' }).version;
  const empty = version();
  g.run('saveLink', link({ code: 'secret' }));
  const one = version();
  assert.notEqual(one, empty);
  assert.equal(version(), one);
  assert.equal(g.get({ code: 'secret' }).version, one);
  g.data[1][1] = 'https://example.com/edited-by-hand';
  assert.notEqual(version(), one);
});
