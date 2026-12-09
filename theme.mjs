// Adds your own stylesheet to the published site:  node theme.mjs https://example.com/theme.css _site
// Fonts it names as url("fonts/….woff2") are copied from beside it, so the pages still load nothing from elsewhere.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export async function addTheme(address, folder, get = fetch) {
  if (!/^https:\/\//.test(address)) throw new Error('THEME_URL must start with https://');
  const load = async url => {
    const response = await get(url);
    if (!response.ok) throw new Error(`Could not fetch ${url}: ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  };
  const theme = (await load(address)).toString('utf8');
  for (const [, name] of theme.matchAll(/url\(["']?fonts\/([A-Za-z0-9_-]+\.woff2)["']?\)/g)) {
    await mkdir(path.join(folder, 'fonts'), { recursive: true });
    await writeFile(path.join(folder, 'fonts', name), await load(new URL(`fonts/${name}`, address).href));
  }
  const style = path.join(folder, 'style.css');
  await writeFile(style, `${await readFile(style, 'utf8')}\n/* THEME_URL */\n${theme}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) await addTheme(process.argv[2], process.argv[3]);
