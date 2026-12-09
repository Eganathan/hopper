// A stand-in for the few Google services the scripts use, so the same files run on your machine.
import { readFileSync } from 'node:fs';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import vm from 'node:vm';

export const OWNER = 'owner@example.com';
export const SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';

// caller: who is asking, as Google would say it. '' is a stranger.
export function google({ caller = OWNER, values = [], properties: initial = {}, files = ['script/Code.gs'], clock } = {}) {
  const data = values.map(row => [...row]);
  const properties = new Map(Object.entries(initial));
  const log = [];
  const signed = buffer => Array.from(buffer, b => (b > 127 ? b - 256 : b)); // as Google's bytes are
  const tab = (name, rows) => ({
    rows,
    getName: () => name,
    getLastRow: () => rows.length,
    deleteRow: row => rows.splice(row - 1, 1),
    deleteRows: (row, count) => rows.splice(row - 1, count),
    appendRow: row => rows.push([...row]),
    getDataRange: () => ({ getValues: () => rows.map(row => [...row]) }),
    getRange: row => ({ setValues: input => input.forEach((r, i) => {
      rows[row - 1 + i] = r.map(v => (typeof v === 'string' ? v.replace(/^'/, '') : v));
    }) }),
  });
  const tabs = [tab('Sheet1', data)];
  const book = {
    getUrl: () => 'https://docs.google.com/spreadsheets/d/example',
    getSheets: () => [...tabs],
    getSheetByName: name => tabs.find(t => t.getName() === name) ?? null,
    insertSheet: (name, at) => { const t = tab(name, []); tabs.splice(at, 0, t); return t; },
  };
  const page = file => ({ file, setTitle() { return this; }, addMetaTag() { return this; } });
  const context = vm.createContext({
    SpreadsheetApp: { getActiveSpreadsheet: () => book },
    Session: { getActiveUser: () => ({ getEmail: () => context.caller }), getEffectiveUser: () => ({ getEmail: () => OWNER }) },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: k => properties.get(k) ?? null, setProperty: (k, v) => properties.set(k, v),
      deleteProperty: k => properties.delete(k), getProperties: () => Object.fromEntries(properties),
    }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: text => ({ setMimeType: () => text }) },
    HtmlService: { createHtmlOutputFromFile: page },
    Logger: { log: line => log.push(line) },
    Utilities: {
      getUuid: randomUUID, DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' }, MacAlgorithm: { HMAC_SHA_1: 'sha1' },
      computeDigest: (algorithm, text) => signed(createHash(algorithm).update(text, 'utf8').digest()),
      computeHmacSignature: (algorithm, value, key) => signed(createHmac(algorithm, Buffer.from(key)).update(Buffer.from(value)).digest()),
      base64Encode: bytes => Buffer.from(bytes).toString('base64'),
    },
  });
  context.caller = caller;
  if (clock) { context.clock = clock; vm.runInContext('Date.now = () => clock()', context); }
  const builtIn = new Set(Object.keys(context));
  for (const file of files) vm.runInContext(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), context);
  const plain = value => (value === undefined ? value : JSON.parse(JSON.stringify(value)));
  return {
    data, properties, log, tabs, context,
    // The functions the files define, which a served page could call if their names do not end in "_".
    functions: () => Object.keys(context).filter(k => !builtIn.has(k) && typeof context[k] === 'function'),
    as: who => { context.caller = who; },
    get: parameter => { const out = context.doGet({ parameter }); return typeof out === 'string' ? JSON.parse(out) : { page: out.file }; },
    run: (name, value) => plain(context[name](value)),
    audit: () => book.getSheetByName('audit')?.rows.slice(1).map(r => r[1]) ?? [],
  };
}
