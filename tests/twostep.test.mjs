import test from 'node:test';
import assert from 'node:assert/strict';
import { google, SECRET } from './google.mjs';

// TwoStep.gs is not part of Hopper: it is kept in extras/ for other projects.
const twoStep = (secret, clock) => {
  const g = google({ files: ['extras/TwoStep.gs'], properties: { TOTP_SECRET: secret }, clock });
  g.check = code => g.context.twoStepCheck(code);
  g.setUp = () => g.context.setUpTwoStep();
  g.code = (offset = 0) => g.context.totpAt_(g.properties.get('TOTP_SECRET'), Math.floor((clock ? clock() : Date.now()) / 30000) + offset);
  return g;
};

const at = (seconds, secret = SECRET) => twoStep(secret, () => seconds * 1000);

test('gives the codes in the standard (RFC 6238, SHA-1, last six digits)', () => {
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // "12345678901234567890"
  for (const [seconds, code] of [[59, '287082'], [1111111109, '081804'], [1234567890, '005924'], [2000000000, '279037']])
    assert.equal(at(seconds, secret).code(), code, String(seconds));
});

test('accepts the code now and either side of it, once each', () => {
  const g = at(1_700_000_000);
  assert.equal(g.check(g.code(-2)), 'wrong');
  assert.equal(g.check(g.code(2)), 'wrong');
  assert.equal(g.check(g.code(-1)), 'ok');
  assert.equal(g.check(g.code(-1)), 'used');
  assert.equal(g.check(g.code(0).replace(/(...)/, '$1 ')), 'ok', 'spaces are allowed');
  assert.equal(g.check(g.code(1)), 'ok');
  assert.equal(g.check(g.code(0)), 'used', 'an older code cannot follow a newer one');
  for (const bad of ['', '12345', 'abcdef', undefined]) assert.equal(g.check(bad), 'wrong');
});

test('setting up makes a new key that an authenticator app can take, and shows it', () => {
  const g = twoStep('');
  assert.equal(g.check('000000'), 'wrong');
  g.setUp();
  const secret = g.properties.get('TOTP_SECRET');
  assert.match(secret, /^[A-Z2-7]{32}$/);
  assert.equal(g.log.at(-1).replaceAll(' ', ''), secret);
  assert.equal(g.check(g.code()), 'ok');
  g.setUp();
  assert.notEqual(g.properties.get('TOTP_SECRET'), secret);
});
