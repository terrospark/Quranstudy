import type { Chapter } from '../../../api/types';
import { chapterForPage, MUSHAF_PAGES, pageDeepLink } from '../PageJump';
import { INDOPAK_16_EDITION, MADANI_EDITION } from '../mushafEditions';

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

describe('pageDeepLink', () => {
  it('links a Madani page by the surah that owns it', () => {
    expect(pageDeepLink(undefined, MADANI_EDITION, 1)).toMatch(/^\/reader\/1\?page=1$/);
    expect(pageDeepLink(undefined, MADANI_EDITION, 1)).not.toContain('print=');
  });

  it('tags an IndoPak page with its print so the number is not read as a Madani page', () => {
    expect(pageDeepLink(undefined, INDOPAK_16_EDITION, 45)).toBe('/reader/3?page=45&print=indopak16');
    expect(pageDeepLink(undefined, INDOPAK_16_EDITION, 548)).toBe('/reader/114?page=548&print=indopak16');
  });
});
