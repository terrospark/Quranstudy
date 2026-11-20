import type { Chapter } from '../../../api/types';
import { chapterForPage, MUSHAF_PAGES } from '../PageJump';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const chapter = (id: number, firstPage: number): Chapter => ({
  id,
  nameSimple: `S${id}`,
  nameArabic: `س${id}`,
  translatedName: `Surah ${id}`,
  versesCount: 7,
  revelationPlace: 'makkah',
  firstPage,
  bismillahPre: id !== 1 && id !== 9,
});

const chapters = [chapter(1, 1), chapter(2, 2), chapter(18, 293), chapter(114, 604)];

describe('chapterForPage', () => {
  it('finds the surah whose first page is the last one on or before the page', () => {
    expect(chapterForPage(chapters, 1)).toBe(1);
    expect(chapterForPage(chapters, 2)).toBe(2);
    expect(chapterForPage(chapters, 292)).toBe(2);
    expect(chapterForPage(chapters, 293)).toBe(18);
    expect(chapterForPage(chapters, 603)).toBe(18);
    expect(chapterForPage(chapters, 604)).toBe(114);
  });

  it('falls back to the first surah when the list is missing or the page is before it', () => {
    expect(chapterForPage(undefined, 5)).toBe(1);
    expect(chapterForPage([], 5)).toBe(1);
    expect(chapterForPage([chapter(3, 50)], 2)).toBe(3);
  });

  it('covers the 604 printed pages', () => {
    expect(MUSHAF_PAGES).toBe(604);
  });
});
