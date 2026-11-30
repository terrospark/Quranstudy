import type { Script } from './readerSettings';
import {
  INDOPAK_16_CHAPTER_START_PAGES,
  INDOPAK_16_JUZ_START_PAGES,
  INDOPAK_16_PAGE_STARTS,
  MADANI_CHAPTER_START_PAGES,
  MADANI_JUZ_START_PAGES,
  MADANI_PAGE_STARTS,
} from './mushafEditionData';

/**
 * The printed Mushaf a script is laid out on. quran.com has exactly two families of page layout:
 * the 15-line Madani print (604 pages), shared by the page fonts, Uthmani, and — in Jariya — the
 * Naskh and Modern-spelling faces, which carry one word per Uthmani word; and the IndoPak print
 * with its own page and line breaks. Jariya uses the 16-line IndoPak print (548 pages), quran.com's
 * default IndoPak layout (`mushaf=7` on the content API).
 */
export type MushafEditionId = 'madani' | 'indopak16';

export interface MushafEdition {
  id: MushafEditionId;
  /** The content API's `mushaf` id, or null for the API default (the Madani page-font layout). */
  apiMushaf: number | null;
  pageCount: number;
  /** Lines on a full page. */
  gridLines: number;
  /**
   * Whether the edition centres pages 1–2 and quran.com's fixed list of short closing lines.
   * quran.com never centres an IndoPak line (`isCenterAlignedPage` returns false for IndoPak).
   */
  centresPrintedShortLines: boolean;
  /** First word on each page, as `chapter * 1e6 + verse * 1e3 + word`; index 0 is page 1. */
  pageStarts: readonly number[];
  /** First page of each juz; index 0 is juz 1. */
  juzStartPages: readonly number[];
  /** Page holding each surah's first word; index 0 is surah 1. */
  chapterStartPages: readonly number[];
}

export const MADANI_EDITION: MushafEdition = {
  id: 'madani',
  apiMushaf: null,
  pageCount: 604,
  gridLines: 15,
  centresPrintedShortLines: true,
  pageStarts: MADANI_PAGE_STARTS,
  juzStartPages: MADANI_JUZ_START_PAGES,
  chapterStartPages: MADANI_CHAPTER_START_PAGES,
};

export const INDOPAK_16_EDITION: MushafEdition = {
  id: 'indopak16',
  apiMushaf: 7,
  pageCount: 548,
  gridLines: 16,
  centresPrintedShortLines: false,
  pageStarts: INDOPAK_16_PAGE_STARTS,
  juzStartPages: INDOPAK_16_JUZ_START_PAGES,
  chapterStartPages: INDOPAK_16_CHAPTER_START_PAGES,
};

export function mushafEdition(script: Script | string): MushafEdition {
  return script === 'indopak' ? INDOPAK_16_EDITION : MADANI_EDITION;
}

export function clampPage(edition: MushafEdition, page: number): number {
  return Math.max(1, Math.min(edition.pageCount, Math.round(page)));
}

/** The page of `edition` that holds word `word` of `chapter:verse`. */
export function pageForLocation(edition: MushafEdition, chapter: number, verse: number, word = 1): number {
  const target = chapter * 1_000_000 + verse * 1_000 + word;
  const starts = edition.pageStarts;
  let lo = 0;
  let hi = starts.length - 1;
  // Last page whose first word is at or before the target.
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid]! <= target) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

/** "2:255" → the page of `edition` holding that ayah's first word. */
export function pageForVerseKey(edition: MushafEdition, verseKey: string): number {
  const [chapter, verse] = verseKey.split(':').map(Number);
  return pageForLocation(edition, chapter || 1, verse || 1);
}

/** The juz a page of `edition` starts in. */
export function juzForEditionPage(edition: MushafEdition, page: number): number {
  let juz = 1;
  edition.juzStartPages.forEach((start, index) => {
    if (start <= page) juz = index + 1;
  });
  return juz;
}

/** The surah whose first word is the last to start on or before `page`. */
export function chapterForEditionPage(edition: MushafEdition, page: number): number {
  let chapter = 1;
  edition.chapterStartPages.forEach((start, index) => {
    if (start <= page) chapter = index + 1;
  });
  return chapter;
}

/** The page of `to` that opens with the same words as `page` of `from`. */
export function convertPage(from: MushafEdition, to: MushafEdition, page: number): number {
  if (from.id === to.id) return clampPage(to, page);
  const start = from.pageStarts[clampPage(from, page) - 1] ?? 1_001_001;
  const chapter = Math.floor(start / 1_000_000);
  const verse = Math.floor((start % 1_000_000) / 1_000);
  const word = start % 1_000;
  return pageForLocation(to, chapter, verse, word);
}
