// Try Hopper on your machine:  node dev.mjs   (Google is imitated; links are kept in .dev-links.json)
// SCRIPT_URL=<public address> ADMIN_URL=<admin address> node dev.mjs uses your real sheet instead.
// WAIT=1500 node dev.mjs sets the pretend wait for each answer, in milliseconds.
import http from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { google } from './tests/google.mjs';

const port = Number(process.env.PORT || 8787), wait = Number(process.env.WAIT ?? 1000);
const real = process.env.SCRIPT_URL || '', admin = process.env.ADMIN_URL || '';
const store = new URL('.dev-links.json', import.meta.url);
const sample = [['code', 'address', 'title', 'public'], ['docs', 'https://example.com/docs', 'Documentation', true], ['home', 'https://example.com', '', false]];
const values = await readFile(store, 'utf8').then(JSON.parse).catch(() => sample);
const script = google({ values, properties: { SITE_URL: `http://localhost:${port}/` } });

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const page = async name => (await read(`site/${name}`)).replaceAll('__SCRIPT_URL__', real || '/_script').replaceAll('__ADMIN_URL__', admin || '/_admin').replaceAll('__BASE__', '/').replaceAll('__OWNER__', process.env.OWNER_NAME || '').replaceAll('__HOME__', process.env.HOME_URL || '').replaceAll('__THEME_SHARE__', process.env.THEME_SHARE || '');
// In place of google.script.run: the same function names, sent to this server.
const shim = `<script>window.google={script:{get run(){let ok=()=>{},bad=()=>{};const r=new Proxy({},{get:(_,n)=>n==='withSuccessHandler'?f=>(ok=f,r):n==='withFailureHandler'?f=>(bad=f,r):v=>fetch('/_run',{method:'POST',body:JSON.stringify([n,v])}).then(x=>x.json()).then(a=>a.error!==undefined&&a.thrown?bad(new Error(a.error)):ok(a.value))});return r}}}</script>`;

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const send = (status, type, body) => { res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(body); };
  const later = body => setTimeout(() => send(200, 'application/json', JSON.stringify(body)), wait);
  let body = '';
  for await (const chunk of req) body += chunk;
  if (url.pathname === '/_script') return void later(script.get(Object.fromEntries(url.searchParams)));
  if (url.pathname === '/_admin') return send(200, 'text/html; charset=utf-8', (await read('script/Admin.html')).replace('<head>', `<head>${shim}`));
  if (url.pathname === '/_run' && req.method === 'POST') {
    const [name, value] = JSON.parse(body);
    if (!['listLinks', 'saveLink', 'deleteLink'].includes(name)) return send(404, 'text/plain', 'no such function');
    try {
      const answer = script.run(name, value ?? undefined);
      await writeFile(store, JSON.stringify(script.data, null, 2));
      return void later({ value: answer });
    } catch (error) { return void later({ thrown: true, error: error.message }); }
  }
  // THEME_FILE=path/to/theme.css node dev.mjs shows your theme, as publishing would add it.
  if (url.pathname === '/style.css') return send(200, 'text/css; charset=utf-8', await read('site/style.css') + (process.env.THEME_FILE ? await readFile(process.env.THEME_FILE, 'utf8') : ''));
  const font = process.env.THEME_FILE && url.pathname.match(/^\/fonts\/([A-Za-z0-9_-]+\.woff2)$/);
  if (font) return send(200, 'font/woff2', await readFile(`${process.env.THEME_FILE.replace(/[^/]*$/, '')}fonts/${font[1]}`));
  if (url.pathname === '/admin') { res.writeHead(301, { Location: '/admin/' }); return void res.end(); }
  if (url.pathname === '/admin/') return send(200, 'text/html; charset=utf-8', await page('admin/index.html'));
  // As on GitHub Pages: any other address gets the 404 page, which is the same page as the home page.
  send(url.pathname === '/' ? 200 : 404, 'text/html; charset=utf-8', await page('index.html'));
}).listen(port, '127.0.0.1', () => console.log(`hopper: http://localhost:${port}/   admin: http://localhost:${port}/admin/${real ? '   (your Google script)' : ''}`));
