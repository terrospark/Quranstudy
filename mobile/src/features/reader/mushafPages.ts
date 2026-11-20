import type { Verse } from '../../api/types';
import { groupMushafLines, type MushafLineItem } from './MushafLines';
import type { Script } from './readerSettings';

/** One printed page: its lines, the verses on it, and the juz it belongs to. */
export interface MushafPage {
  pageNumber: number;
  juzNumber: number;
  hizbNumber?: number;
  lines: MushafLineItem[];
  verseKeys: string[];
  /** Every surah on the page, in reading order; a page can carry two. */
  chapterIds: number[];
  /** The first ayah number on the page, used to place the surah banner. */
  firstVerseNumber: number;
}

/** "18:1" → 18. */
export function chapterIdOf(verseKey: string): number {
  return Number(verseKey.split(':')[0]);
}

/**
 * True only on the line that holds the FIRST WORD of a surah's verse 1.
 *
 * A surah's opening verse often runs onto the next printed line (e.g. 72:1 spans lines 3
 * and 4). `firstVerseNumber === 1` was true on BOTH lines, which drew the banner twice and
 * reserved two header slots — the duplicate-banner bug. The first word of verse 1 is the
 * word with location `c:1:1`; only that line gets the panel.
 */
export function lineStartsSurah(line: MushafLineItem): boolean {
  return line.tokens.some(
    (token) => !token.marker && token.verseNumber === 1 && token.key.endsWith(':1:1'),
  );
}

/**
 * Splits a chapter's lines into printed pages. Lines already carry `pageNumber` from the
 * source, so this only groups and orders them; it never invents a page break.
 */
export function groupMushafPages(verses: readonly Verse[], script: Script = 'uthmani'): MushafPage[] {
  const juzByVerse = new Map(verses.map((verse) => [verse.verseKey, verse.juzNumber]));
  const hizbByVerse = new Map(verses.map((verse) => [verse.verseKey, verse.hizbNumber]));
  const pages = new Map<number, MushafPage>();
  for (const item of groupMushafLines(verses, script)) {
    if (item.type !== 'line') continue;
    let page = pages.get(item.pageNumber);
    if (!page) {
      page = {
        pageNumber: item.pageNumber,
        juzNumber: 0,
        hizbNumber: 0,
        lines: [],
        verseKeys: [],
        chapterIds: [],
        firstVerseNumber: item.firstVerseNumber,
      };
      pages.set(item.pageNumber, page);
    }
    page.lines.push(item);
    page.firstVerseNumber = Math.min(page.firstVerseNumber, item.firstVerseNumber);
    for (const key of item.verseKeys) {
      if (!page.verseKeys.includes(key)) page.verseKeys.push(key);
      const chapter = chapterIdOf(key);
      if (!page.chapterIds.includes(chapter)) page.chapterIds.push(chapter);
      const juz = juzByVerse.get(key);
      if (juz && !page.juzNumber) page.juzNumber = juz;
      const hizb = hizbByVerse.get(key);
      if (hizb && !page.hizbNumber) page.hizbNumber = hizb;
    }
  }
  return [...pages.values()].sort((a, b) => a.pageNumber - b.pageNumber);
}

/** The index of the page holding `verseKey`, or -1. */
export function pageIndexForVerse(pages: readonly MushafPage[], verseKey: string): number {
  return pages.findIndex((page) => page.verseKeys.includes(verseKey));
}

/** The index of the page holding `chapter:verseNumber`, or -1. */
export function pageIndexForVerseNumber(
  pages: readonly MushafPage[],
  chapter: number,
  verseNumber: number,
): number {
  return pageIndexForVerse(pages, `${chapter}:${verseNumber}`);
}
