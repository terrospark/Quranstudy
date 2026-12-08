/**
 * Part 5 of the Mushaf brief: the font must really support the Quranic text it renders.
 *
 * This audits the bundled KFGQPC UthmanicHafs binary directly (its cmap + glyf + GSUB/GPOS),
 * using the real render mapping `uthmanicHafsText` and the same 19,002-word corpus as the
 * text-integrity test. It guards against silently swapping in a generic Arabic font, which
 * would lose Quranic presentation signs, madd marks or mark positioning.
 *
 * What it cannot check: how the glyphs actually look on a device (no simulator here). Visual
 * parity against ~/Documents/mushaffinalfix/ still needs a device screenshot.
 */
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

import { nastaliqText, uthmanicHafsText } from '../MushafLines';
import uniqueWords from './fixtures/quran-unique-words.json';
import { fonts } from '../../../theme/fonts';

// The project has no Node typings, so describe the few calls used here (same as type.test.ts).
const path = jest.requireActual('path') as { join(...p: string[]): string };
declare const __dirname: string;
const fs = jest.requireActual('fs') as { readFileSync(p: string, enc: string): string };
const widthTable = (name: string): Record<string, number> =>
  JSON.parse(fs.readFileSync(path.join(__dirname, '../../../../assets/data', `mushaf-widths-${name}.widths`), 'utf8'));
const scheherazadeWidths = widthTable('scheherazadenew');
const nastaliqWidths = widthTable('notonastaliqurdu');

interface FontAudit {
  map: Map<number, number>;
  formats: string[];
  covers(cp: number): boolean;
  features(table: string): string[];
}
const { readFont } = jest.requireActual('../../../../scripts/mushaf-font-cmap.cjs') as {
  readFont(path: string): FontAudit;
};
const font = readFont(path.join(__dirname, '../../../../assets/fonts/UthmanicHafs1Ver18.ttf'));
const scheherazadeFont = readFont(path.join(__dirname, '../../../../assets/fonts/ScheherazadeNew-Regular.ttf'));
const nastaliqFont = readFont(path.join(__dirname, '../../../../assets/fonts/NotoNastaliqUrdu.ttf'));

const codepointsOf = (words: string[]): Set<number> =>
  new Set(words.flatMap((w) => Array.from(w).map((c) => c.codePointAt(0)!)));

const range = (start: number, end: number): number[] =>
  Array.from({ length: end - start + 1 }, (_, i) => start + i);

describe('Mushaf font glyph coverage', () => {
  it('ships a dedicated Mushaf font, not a generic Arabic face', () => {
    expect(fonts.UthmanicHafs).toBeDefined();
    // A real Mushaf font has Quranic presentation signs as encoded glyphs; Amiri/Scheherazade
    // are fine for ordinary Arabic but are not substitutes for Uthmani.
    for (const cp of [...range(0x06d6, 0x06dc), 0x06dd, 0x06de, 0x06e1, 0x06e9]) {
      expect(font.map.has(cp)).toBe(true);
    }
  });

  it('covers every codepoint of the authoritative corpus, raw and after the render remap', () => {
    const raw = codepointsOf(uniqueWords);
    const rendered = codepointsOf(uniqueWords.map((w) => uthmanicHafsText(w)));
    for (const [label, cps] of [
      ['raw Tanzil text', raw],
      ['rendered UthmanicHafs text', rendered],
    ] as const) {
      const missing = [...cps].filter((cp) => !font.covers(cp));
      expect(missing.map((cp) => `U+${cp.toString(16).toUpperCase()}`)).toEqual([]);
    }
  });

  it('has real glyphs for every required Quranic symbol family', () => {
    const families: Record<string, number[]> = {
      harakat: range(0x064b, 0x0652),
      'tanween / shadda': [0x0650, 0x0651],
      'sukun (both encodings)': [0x0652, 0x06e1],
      'madd signs': [0x0653, 0x0654, 0x0655, 0x0670, 0x0671],
      'render remap targets': [
        0x06e1, 0x0652, 0x0657, 0x065e, 0x0650, 0x06ed, 0x0656,
        0x064f, 0x06e2, 0x064e, 0x0670, 0x0623, 0x0653,
      ],
      'Quranic presentation signs': range(0x06d6, 0x06dc),
      'ayah marker / sajdah': [0x06dd, 0x06de, 0x06e9],
      'small Quranic signs': range(0x06df, 0x06ed),
      'Arabic-Indic digits': range(0x0660, 0x0669),
      tatweel: [0x0640],
    };
    for (const [label, cps] of Object.entries(families)) {
      const bad = cps.filter((cp) => !font.covers(cp));
      expect(`${label}: ${bad.map((cp) => `U+${cp.toString(16).toUpperCase()}`)}`).toBe(`${label}: `);
    }
  });

  it('declares the Arabic shaping features the Uthmani layout relies on', () => {
    // Isolated forms are the default cmap glyphs, so no `isol` feature is required.
    expect(font.features('GSUB')).toEqual(expect.arrayContaining([
      'init', 'medi', 'fina', 'liga', 'calt', 'rlig',
    ]));
    expect(font.features('GPOS')).toEqual(expect.arrayContaining([
      'mark', 'mkmk', 'curs', 'kern',
    ]));
  });

  it('covers 100% of Naskh and Modern spelling words in ScheherazadeNew-Regular.ttf', () => {
    const cps = codepointsOf(Object.keys(scheherazadeWidths));
    const missing = [...cps].filter((cp) => !scheherazadeFont.map.has(cp));
    expect(missing.map((cp) => `U+${cp.toString(16).toUpperCase()}`)).toEqual([]);
  });

  it('covers 100% of IndoPak words in NotoNastaliqUrdu.ttf after nastaliqText normalization', () => {
    const cps = codepointsOf(Object.keys(nastaliqWidths).map((w) => nastaliqText(w)));
    const missing = [...cps].filter((cp) => !nastaliqFont.map.has(cp));
    expect(missing.map((cp) => `U+${cp.toString(16).toUpperCase()}`)).toEqual([]);
  });
});
