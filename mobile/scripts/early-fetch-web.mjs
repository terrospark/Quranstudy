// After `expo export -p web`: write the built file names into dist/boot.js, so a reader link can start
// its downloads before the app bundle runs. Fails the build if a file cannot be found for certain.
//   node scripts/early-fetch-web.mjs [dist dir]
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = process.argv[2] ?? 'dist';
const only = (what, found) => {
  if (found.length !== 1) throw new Error(`early-fetch-web: expected one ${what}, found ${found.length}`);
  return found[0];
};

const jsDir = join(dist, '_expo/static/js/web');
const chunks = readdirSync(jsDir);
// The root layout is the one that names the reader as one of its screens.
const layout = only('root layout', chunks.filter((f) => /^_layout-[0-9a-f]+\.js$/.test(f) && readFileSync(join(jsDir, f), 'utf8').includes('reader/[chapter]')));
const reader = only('reader screen', chunks.filter((f) => /^\[chapter\]-[0-9a-f]+\.js$/.test(f)));

const built = readdirSync(join(dist, 'assets/assets/fonts'));
const source = readFileSync(fileURLToPath(new URL('../src/theme/fonts.ts', import.meta.url)), 'utf8');
const fonts = {};
for (const [, name, file] of source.matchAll(/^\s*'?([\w-]+)'?: require\('[^']*\/([\w-]+)\.ttf'\)/gm)) {
  fonts[name] = `/assets/assets/fonts/${only(`font ${file}`, built.filter((f) => f.startsWith(`${file}.`) && f.endsWith('.ttf')))}`;
}

const boot = join(dist, 'boot.js');
const text = readFileSync(boot, 'utf8');
if (text.split('var EARLY = null;').length !== 2) throw new Error('early-fetch-web: boot.js has no single EARLY slot');
const early = { code: [layout, reader].map((f) => `/_expo/static/js/web/${f}`), fonts };
writeFileSync(boot, text.replace('var EARLY = null;', () => `var EARLY = ${JSON.stringify(early)};`));
console.log(`dist/boot.js: early downloads set (${early.code.length} code files, ${Object.keys(fonts).length} fonts known).`);
