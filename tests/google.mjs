// A stand-in for the few Google services the script uses, so the same Code.gs runs on your machine.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export function google({ password = 'local-test-only', values = [] } = {}) {
  const cache = new Map();
  const data = values.map(row => [...row]);
  const sheet = {
    getLastRow: () => data.length,
    deleteRow: row => data.splice(row - 1, 1),
    getDataRange: () => ({ getValues: () => data.map(row => [...row]) }),
    getRange: (row, column, rows, columns) => ({ setValues: input => input.forEach((r, i) => {
      data[row - 1 + i] = r.map(v => (typeof v === 'string' ? v.replace(/^'/, '') : v));
    }) }),
  };
  const context = vm.createContext({
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheets: () => [sheet] }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => password }) },
    CacheService: { getScriptCache: () => ({ get: k => cache.get(k) ?? null, put: (k, v) => cache.set(k, v), remove: k => cache.delete(k) }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: text => ({ setMimeType: () => text }) },
  });
  vm.runInContext(readFileSync(new URL('../script/Code.gs', import.meta.url), 'utf8'), context);
  return {
    data,
    get: parameter => JSON.parse(context.doGet({ parameter })),
    post: body => JSON.parse(context.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } })),
  };
}
