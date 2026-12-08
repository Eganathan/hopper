// Try goto on your machine:  node dev.mjs   (Google is imitated; links are kept in .dev-links.json)
// SCRIPT_URL=https://script.google.com/macros/s/.../exec node dev.mjs uses your real sheet instead.
// WAIT=1500 node dev.mjs sets the pretend wait for each answer, in milliseconds.
import http from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { google } from './tests/google.mjs';

const port = Number(process.env.PORT || 8787), wait = Number(process.env.WAIT ?? 1000), password = 'local-test-only';
const real = process.env.SCRIPT_URL || '';
const store = new URL('.dev-links.json', import.meta.url);
const sample = [['code', 'address', 'title', 'public'], ['docs', 'https://example.com/docs', 'Documentation', true], ['home', 'https://example.com', '', false]];
const values = await readFile(store, 'utf8').then(JSON.parse).catch(() => sample);
const script = google({ password, values });
// `node dev.mjs code` prints the code the imitation expects right now.
if (process.argv[2] === 'code') { console.log(script.code()); process.exit(0); }

const page = async name => (await readFile(new URL(`site/${name}`, import.meta.url), 'utf8')).replaceAll('__SCRIPT_URL__', real || '/_script').replaceAll('__BASE__', '/');

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const send = (status, type, body) => { res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(body); };
  if (url.pathname === '/_script') {
    let body = '';
    for await (const chunk of req) body += chunk;
    const answer = req.method === 'POST' ? script.post(body) : script.get(Object.fromEntries(url.searchParams));
    if (req.method === 'POST') await writeFile(store, JSON.stringify(script.data, null, 2));
    return void setTimeout(() => send(200, 'application/json', JSON.stringify(answer)), wait);
  }
  if (url.pathname === '/style.css') return send(200, 'text/css; charset=utf-8', await readFile(new URL('site/style.css', import.meta.url)));
  const font = url.pathname.match(/^\/fonts\/([a-z-]+\.woff2)$/);
  if (font) return send(200, 'font/woff2', await readFile(new URL(`site/fonts/${font[1]}`, import.meta.url)));
  if (url.pathname === '/admin') { res.writeHead(301, { Location: '/admin/' }); return void res.end(); }
  if (url.pathname === '/admin/') return send(200, 'text/html; charset=utf-8', await page('admin/index.html'));
  // As on GitHub Pages: any other address gets the 404 page, which is the same page as the home page.
  send(url.pathname === '/' ? 200 : 404, 'text/html; charset=utf-8', await page('index.html'));
}).listen(port, '127.0.0.1', () => console.log(`goto: http://localhost:${port}/   add links: http://localhost:${port}/admin/   ${real ? 'using your Google script' : `password: ${password}   code: run "node dev.mjs code"`}`));
