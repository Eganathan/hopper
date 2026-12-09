import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { addTheme } from '../theme.mjs';

const answers = files => async url => (url in files ? { ok: true, arrayBuffer: async () => Buffer.from(files[url]) } : { ok: false, status: 404 });
const site = async () => {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'hopper-'));
  await writeFile(path.join(folder, 'style.css'), 'body{}');
  return folder;
};

test('adds a theme after the plain stylesheet and copies its fonts', async () => {
  const folder = await site();
  await addTheme('https://example.com/t/theme.css', folder, answers({
    'https://example.com/t/theme.css': '@font-face{src:url("fonts/a.woff2")} :root{--bg:red}',
    'https://example.com/t/fonts/a.woff2': 'FONT',
  }));
  assert.match(await readFile(path.join(folder, 'style.css'), 'utf8'), /^body\{\}\n\/\* THEME_URL \*\/\n@font-face/);
  assert.equal(await readFile(path.join(folder, 'fonts/a.woff2'), 'utf8'), 'FONT');
});

test('stops the publish rather than going out half themed', async () => {
  await assert.rejects(addTheme('http://example.com/t.css', await site(), answers({})), /https/);
  await assert.rejects(addTheme('https://example.com/t.css', await site(), answers({})), /404/);
});
