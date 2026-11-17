import type { Verse, Word } from '../../../api/types';
import { fitMushafLine, groupMushafLines } from '../MushafLines';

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

describe('Mushaf line fitting', () => {
  it('keeps measured line width within the container for a normal row', () => {
    const fit = fitMushafLine(358, [72, 88, 94, 60]);
    expect(fit.scale).toBe(1);
    expect(fit.width).toBeLessThanOrEqual(358);
  });

  it('scales an extreme row below the former 0.3 floor and never computes overflow', () => {
    const fit = fitMushafLine(358, Array.from({ length: 80 }, () => 500));
    expect(fit.scale).toBeGreaterThan(0);
    expect(fit.scale).toBeLessThan(0.3);
    expect(fit.width).toBeLessThanOrEqual(358);
  });
});
