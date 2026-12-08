// TwoStep: 6-digit authenticator codes (TOTP, RFC 6238) for any Google Apps Script project. MIT licence.
// Works with Google Authenticator, 1Password and other authenticator apps. Needs nothing else from this project.
//
// To use it:
//   1. Add this file to your Apps Script project.
//   2. Run setUpTwoStep once from the editor. It shows a key in the log: type it into your authenticator app.
//   3. In your own code:
//        twoStepIsSetUp()          true once step 2 is done
//        twoStepCheck('123456')    'ok', 'wrong', or 'used' (that code has already let someone in)
//        twoStepSecret()           the stored key, if you want to tie other things to it
//
// twoStepCheck does not count attempts. Whatever calls it must limit how many wrong codes it will accept.
// The key lives in the script property TOTP_SECRET. Running setUpTwoStep again replaces it.

var TWO_STEP_SECONDS = 30;
var BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function setUpTwoStep() {
  var random = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid(), Utilities.Charset.UTF_8);
  var secret = toBase32_(Array.prototype.slice.call(random, 0, 20));
  var store = PropertiesService.getScriptProperties();
  store.setProperty('TOTP_SECRET', secret);
  store.deleteProperty('TOTP_USED');
  Logger.log('In your authenticator app choose "Enter a setup key" and type this key (time based):');
  Logger.log(secret.replace(/(.{4})/g, '$1 ').trim());
}

function twoStepSecret() {
  return PropertiesService.getScriptProperties().getProperty('TOTP_SECRET') || '';
}

function twoStepIsSetUp() {
  return twoStepSecret().length >= 16;
}

// Accepts the code for now, and the one just before or after, for clocks that are a little off. Each code works once.
function twoStepCheck(code) {
  var secret = twoStepSecret();
  var typed = String(code || '').replace(/\s/g, '');
  if (!secret || !/^\d{6}$/.test(typed)) return 'wrong';
  var store = PropertiesService.getScriptProperties();
  var used = Number(store.getProperty('TOTP_USED') || 0);
  var now = Math.floor(Date.now() / 1000 / TWO_STEP_SECONDS);
  for (var step = now - 1; step <= now + 1; step++) {
    if (totpAt_(secret, step) !== typed) continue;
    if (step <= used) return 'used';
    store.setProperty('TOTP_USED', String(step));
    return 'ok';
  }
  return 'wrong';
}

function totpAt_(secret, step) {
  var counter = [0, 0, 0, 0, (step >>> 24) & 255, (step >>> 16) & 255, (step >>> 8) & 255, step & 255];
  var mac = Utilities.computeHmacSignature(Utilities.MacAlgorithm.HMAC_SHA_1, signed_(counter), signed_(fromBase32_(secret)));
  var offset = mac[mac.length - 1] & 15;
  var number = ((mac[offset] & 127) << 24) | ((mac[offset + 1] & 255) << 16) | ((mac[offset + 2] & 255) << 8) | (mac[offset + 3] & 255);
  return ('000000' + (number % 1000000)).slice(-6);
}

// Apps Script bytes run from -128 to 127.
function signed_(bytes) {
  return bytes.map(function (b) { var u = b & 255; return u > 127 ? u - 256 : u; });
}

function toBase32_(bytes) {
  var bits = 0, value = 0, text = '';
  bytes.forEach(function (b) {
    value = ((value << 8) | (b & 255)) & 0xfffff;
    bits += 8;
    while (bits >= 5) { text += BASE32.charAt((value >>> (bits - 5)) & 31); bits -= 5; }
  });
  if (bits) text += BASE32.charAt((value << (5 - bits)) & 31);
  return text;
}

function fromBase32_(text) {
  var bits = 0, value = 0, bytes = [];
  String(text).toUpperCase().replace(/[^A-Z2-7]/g, '').split('').forEach(function (c) {
    value = ((value << 5) | BASE32.indexOf(c)) & 0xfffff;
    bits += 5;
    if (bits >= 8) { bytes.push((value >>> (bits - 8)) & 255); bits -= 8; }
  });
  return bytes;
}
