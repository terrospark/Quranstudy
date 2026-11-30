/**
 * Audits the bundled KFGQPC UthmanicHafs font against the whole Quranic corpus.
 *
 * Run from mobile/: npm run audit:font
 * No dependencies, no network. Exits non-zero if any required codepoint is missing or empty.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { readFont } = require('./mushaf-font-cmap.cjs');

const here = dirname(fileURLToPath(import.meta.url));
const fontPath = resolve(here, '../assets/fonts/UthmanicHafs1Ver18.ttf');
const wordsPath = resolve(
  here,
  '../src/features/reader/__tests__/fixtures/quran-unique-words.json',
);
const font = readFont(fontPath);
const words = JSON.parse(readFileSync(wordsPath, 'utf8'));

const hex = (cp) => `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
const codepointsOf = (list) => new Set([...list].flatMap((word) => [...word].map((c) => c.codePointAt(0))));

/** Every codepoint the render path (`uthmanicHafsText`) can emit, plus the print's symbols. */
const REQUIRED = {
  'Arabic letters': [...Array(0x0640 - 0x0621 + 1)].map((_, i) => 0x0621 + i),
  harakat: [...Array(0x0653 - 0x064B + 1)].map((_, i) => 0x064B + i),
  'tanween / shadda / sukun': [0x0650, 0x0651, 0x0652, 0x06E1],
  'madd signs': [0x0653, 0x0654, 0x0655, 0x0670, 0x0671],
  'render remap targets': [
    0x06E1, 0x0652, 0x0657, 0x065E, 0x0650, 0x06ED, 0x0656,
    0x064F, 0x06E2, 0x064E, 0x0670, 0x0623, 0x0653,
  ],
  'Quranic presentation signs': [...Array(0x06DD - 0x06D6 + 1)].map((_, i) => 0x06D6 + i),
  'ayah marker / sajdah': [0x06DD, 0x06DE, 0x06E9],
  'small Quranic signs': [...Array(0x06EE - 0x06DF + 1)].map((_, i) => 0x06DF + i),
  'Arabic-Indic digits': [...Array(10)].map((_, i) => 0x0660 + i),
};

let failed = false;
function check(label, cps) {
  const missing = [...cps].filter((cp) => !font.map.has(cp));
  const empty = [...cps].filter((cp) => font.map.has(cp) && !font.covers(cp));
  const ok = missing.length === 0 && empty.length === 0;
  if (!ok) failed = true;
  console.log(
    `${ok ? 'PASS' : 'FAIL'}  ${label.padEnd(34)} ${cps.size ?? cps.length} cps` +
      (missing.length ? `  missing: ${missing.map(hex)}` : '') +
      (empty.length ? `  empty: ${empty.map(hex)}` : ''),
  );
}

console.log(`font: ${fontPath}`);
console.log(`cmap subtables: ${font.formats.join(', ')}; mapped codepoints: ${font.map.size}`);
console.log(`corpus: ${words.length} unique words\n`);
check('corpus (raw Tanzil)', codepointsOf(words));
for (const [label, cps] of Object.entries(REQUIRED)) check(label, new Set(cps));

// Isolated forms are the font's default cmap glyphs, so an `isol` feature is not required.
for (const [table, features] of [
  ['GSUB', ['init', 'medi', 'fina', 'liga', 'calt', 'rlig']],
  ['GPOS', ['mark', 'mkmk', 'curs', 'kern']],
]) {
  const present = font.features(table);
  const missing = features.filter((f) => !present.includes(f));
  const ok = missing.length === 0;
  if (!ok) failed = true;
  console.log(
    `${ok ? 'PASS' : 'FAIL'}  ${table} shaping features`.padEnd(43) +
      `${present.join(' ')}${missing.length ? `  missing: ${missing}` : ''}`,
  );
}

if (failed) {
  console.error('\nFont audit FAILED — the bundled Mushaf font does not cover the Quranic text.');
  process.exit(1);
}
console.log('\nFont audit passed: every codepoint used by the Mushaf has a real glyph.');
