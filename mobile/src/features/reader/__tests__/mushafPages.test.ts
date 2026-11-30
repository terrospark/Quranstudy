import type { Verse, Word } from '../../../api/types';
import { groupMushafPages, lineStartsSurah, pageIndexForVerse, pageIndexForVerseNumber } from '../mushafPages';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const word = (verseKey: string, position: number, pageNumber: number, lineNumber: number, charType = 'word'): Word => ({
  position,
  charType,
  textUthmani: `w${position}`,
  textImlaei: `w${position}`,
  textIndopak: `w${position}`,
  translation: { text: `gloss-${position}`, languageName: 'english' },
  transliteration: { text: `tr-${position}`, languageName: 'english' },
  audioUrl: null,
  pageNumber,
  lineNumber,
  location: `${verseKey}:${position}`,
});

const verse = (verseNumber: number, pageNumber: number, juzNumber: number, words: Word[]): Verse => ({
  id: verseNumber,
  verseKey: `2:${verseNumber}`,
  verseNumber,
  textUthmani: '',
  pageNumber,
  juzNumber,
  words,
  translations: [],
});

const verses = [
  verse(1, 1, 1, [word('2:1', 1, 1, 1), word('2:1', 2, 1, 1, 'end')]),
  verse(2, 1, 1, [word('2:2', 1, 1, 2)]),
  verse(3, 2, 1, [word('2:3', 1, 2, 1)]),
  verse(4, 3, 2, [word('2:4', 1, 3, 1)]),
];

describe('Mushaf pages', () => {
  it('groups the printed lines into pages, ordered by page number', () => {
    const pages = groupMushafPages(verses);
    expect(pages.map((page) => page.pageNumber)).toEqual([1, 2, 3]);
    expect(pages[0]!.verseKeys).toEqual(['2:1', '2:2']);
    expect(pages[1]!.verseKeys).toEqual(['2:3']);
  });

  it('takes the juz from the verses on the page and its first ayah number', () => {
    const pages = groupMushafPages(verses);
    expect(pages[0]!.juzNumber).toBe(1);
    expect(pages[2]!.juzNumber).toBe(2);
    expect(pages[0]!.firstVerseNumber).toBe(1);
    expect(pages[1]!.firstVerseNumber).toBe(3);
  });

  it('finds the page holding a verse, and -1 for a verse it does not hold', () => {
    const pages = groupMushafPages(verses);
    expect(pageIndexForVerse(pages, '2:1')).toBe(0);
    expect(pageIndexForVerse(pages, '2:4')).toBe(2);
    expect(pageIndexForVerseNumber(pages, 2, 3)).toBe(1);
    expect(pageIndexForVerseNumber(pages, 2, 99)).toBe(-1);
  });

  it('returns no pages for an empty chapter', () => {
    expect(groupMushafPages([])).toEqual([]);
  });

  it('draws one banner when a surah opening verse spans two printed lines', () => {
    // Surah 72:1 runs onto the next line (page 572 lines 3-4). Both lines carry
    // firstVerseNumber === 1, but only the line with the FIRST word gets a panel.
    const longOpening = verse(1, 572, 29, [
      word('72:1', 1, 572, 3),
      word('72:1', 2, 572, 3),
      word('72:1', 3, 572, 4),
    ]);
    const pages = groupMushafPages([longOpening]);
    expect(pages[0]!.lines).toHaveLength(2);
    expect(pages[0]!.lines.filter(lineStartsSurah)).toHaveLength(1);
  });
});
