import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { css, html } from '../minify.mjs';

const read = file => readFileSync(new URL(`../site/${file}`, import.meta.url), 'utf8');

test('keeps what CSS needs while dropping the rest', () => {
  assert.equal(css('/* c */\na:hover > b {\n  margin: 0 auto;\n}\n'), 'a:hover>b{margin:0 auto}');
  assert.equal(css('.x .y::before { width:calc(100% - 4px) }'), '.x .y::before{width:calc(100% - 4px)}');
  assert.equal(css('main :not(.a) { color:red }'), 'main :not(.a){color:red}');
});

test('the published pages get smaller and every script in them still parses', () => {
  for (const file of ['index.html', 'admin/index.html']) {
    const small = html(read(file));
    assert.ok(small.length < read(file).length, file);
    for (const [, code] of small.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Function(code);
  }
  assert.ok(css(read('style.css')).length < read('style.css').length);
});
