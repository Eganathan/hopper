// Makes the published files smaller:  node minify.mjs _site
// Deliberately simple: it removes comments, indentation and blank lines, and joins CSS. It never renames or rewrites code.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

// A space before ":" is kept, because "main :not(.a)" and "main:not(.a)" are different selectors.
export const css = text => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, ' ')
  .replace(/\s*([{};,>])\s*/g, '$1').replace(/:\s+/g, ':').replace(/;\}/g, '}').trim();

// HTML with its inline script: a line that is only a comment goes; line breaks stay, so the script means the same.
export const html = text => text.split('\n').map(line => line.trim())
  .filter(line => line && !line.startsWith('//') && !/^<!--[\s\S]*-->$/.test(line)).join('\n') + '\n';

export async function minify(folder) {
  for (const name of await readdir(folder, { recursive: true })) {
    const kind = name.endsWith('.css') ? css : name.endsWith('.html') ? html : null;
    if (!kind) continue;
    const file = path.join(folder, name);
    await writeFile(file, kind(await readFile(file, 'utf8')));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) await minify(process.argv[2]);
