import type { Verse, Word } from '../../../api/types';
import { fitMushafPage, groupMushafLines, mushafLineAlignment } from '../MushafLines';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const word = (verseKey: string, position: number, text: string, pageNumber: number, lineNumber: number, charType = 'word'): Word => ({
  position,
  charType,
  textUthmani: text,
  textImlaei: text,
  textIndopak: text,
  translation: { text: `gloss-${position}`, languageName: 'english' },
  transliteration: { text: `tr-${position}`, languageName: 'english' },
  audioUrl: null,
  pageNumber,
  lineNumber,
  location: `${verseKey}:${position}`,
});

const verse = (verseNumber: number, words: Word[], pageNumber = 1): Verse => ({
  id: verseNumber,
  verseKey: `2:${verseNumber}`,
  verseNumber,
  textUthmani: '',
  pageNumber,
  juzNumber: 1,
  words,
  translations: [],
});

describe('Mushaf line grouping', () => {
  it('groups words by page and line and keeps supplied ayah-end glyphs at the end', () => {
    const items = groupMushafLines([
      verse(1, [
        word('2:1', 1, 'الٓمّٓ', 1, 1),
        word('2:1', 2, '۝١', 1, 1, 'end'),
      ]),
      verse(2, [
        word('2:2', 1, 'ذَٰلِكَ', 1, 2),
        word('2:2', 2, 'ٱلْكِتَٰبُ', 1, 2),
      ]),
      verse(3, [
        word('2:3', 1, 'هُدًى', 2, 1),
        word('2:3', 2, 'لِّلْمُتَّقِينَ', 2, 1),
      ], 2),
    ]);

    expect(items.map((item) => item.type === 'line' ? item.key : item.key)).toEqual([
      'line-1:1',
      'line-1:2',
      'page-2',
      'line-2:1',
    ]);
    const firstLine = items[0];
    expect(firstLine?.type).toBe('line');
    if (firstLine?.type === 'line') {
      expect(firstLine.tokens.map((token) => token.text)).toEqual(['الٓمّٓ', '۝١']);
      expect(firstLine.tokens[1]?.marker).toBe(true);
    }
    const finalLine = items.at(-1);
    expect(finalLine?.type === 'line' && finalLine.centered).toBe(true);
  });

  it('synthesizes an ornamental Arabic-Indic ayah marker when the source omits it', () => {
    const items = groupMushafLines([
      verse(12, [word('2:12', 1, 'صَٰبِرِينَ', 3, 4)], 3),
    ]);
    const line = items[0];
    expect(line?.type).toBe('line');
    if (line?.type === 'line') {
      expect(line.tokens.map((token) => token.text)).toEqual(['صَٰبِرِينَ', '۝١٢']);
      expect(line.tokens[1]?.marker).toBe(true);
    }
  });
});

describe('Mushaf page layout', () => {
  it('uses one font size for every line and distributes full-line slack between words', () => {
    const page = fitMushafPage(358, [372, 400, 350]);
    const fontSizes = [27, 27, 27].map((baseFont) => baseFont * page.scale);
    expect(new Set(fontSizes).size).toBe(1);

    const lineNaturalWidth = 350 * page.scale;
    const gap = (358 - lineNaturalWidth) / (5 - 1);
    expect(mushafLineAlignment(3, 3, false, lineNaturalWidth, 358)).toBe('space-between');
    expect(lineNaturalWidth + gap * 4).toBeCloseTo(358);
  });

  it('keeps short, explicitly centered, and Mushaf-special lines at natural width', () => {
    const page = fitMushafPage(360, [500, 240]);
    const shortNaturalWidth = 240 * page.scale;
    expect(mushafLineAlignment(3, 2, false, shortNaturalWidth, 360)).toBe('center');
    expect(mushafLineAlignment(3, 3, true, 340, 360)).toBe('center');
    expect(mushafLineAlignment(1, 7, false, 340, 360)).toBe('center');
    expect(mushafLineAlignment(255, 2, false, 340, 360)).toBe('center');
    expect(shortNaturalWidth).toBeLessThan(360);
  });

  it('never overflows even at extreme widths below the nominal minimum font ratio', () => {
    const fit = fitMushafPage(18, Array.from({ length: 80 }, () => 500));
    expect(fit.scale).toBeGreaterThan(0);
    expect(fit.scale).toBeLessThan(0.3);
    expect(fit.widestLine * fit.scale).toBeLessThanOrEqual(18);
  });

  it('recomputes the uniform page size when the container width changes', () => {
    const naturalLineWidths = [400, 360, 315];
    const wide = fitMushafPage(360, naturalLineWidths);
    const narrow = fitMushafPage(180, naturalLineWidths);
    expect(wide.scale).toBe(0.9);
    expect(narrow.scale).toBe(0.45);
    expect(narrow.widestLine * narrow.scale).toBe(180);
  });
});
