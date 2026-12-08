// A stand-in for the few Google services the script uses, so the same Code.gs runs on your machine.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createHash, randomUUID } from 'node:crypto';

export function google({ password = 'local-test-only', values = [], clock } = {}) {
  const cache = new Map();
  const properties = new Map([['PASSWORD', password]]);
  const data = values.map(row => [...row]);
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
    getSheets: () => [...tabs],
    getSheetByName: name => tabs.find(t => t.getName() === name) ?? null,
    insertSheet: (name, at) => { const t = tab(name, []); tabs.splice(at, 0, t); return t; },
  };
  const context = vm.createContext({
    SpreadsheetApp: { getActiveSpreadsheet: () => book },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: k => properties.get(k) ?? null, setProperty: (k, v) => properties.set(k, v),
      deleteProperty: k => properties.delete(k), getProperties: () => Object.fromEntries(properties),
    }) },
    Utilities: {
      getUuid: randomUUID, DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (algorithm, text) => createHash(algorithm).update(text, 'utf8').digest(), base64Encode: bytes => Buffer.from(bytes).toString('base64'),
    },
    CacheService: { getScriptCache: () => ({ get: k => cache.get(k) ?? null, put: (k, v) => cache.set(k, v), remove: k => cache.delete(k) }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: text => ({ setMimeType: () => text }) },
  });
  if (clock) { context.clock = clock; vm.runInContext('Date.now = () => clock()', context); }
  vm.runInContext(readFileSync(new URL('../script/Code.gs', import.meta.url), 'utf8'), context);
  return {
    data,
    properties,
    audit: () => book.getSheetByName('audit')?.rows.slice(1) ?? [],
    tabs,
    get: parameter => JSON.parse(context.doGet({ parameter })),
    post: body => JSON.parse(context.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } })),
  };
}
