import quranMeta from '../api/quranMeta.json';
import type { Verse } from '../api/types';
import { PAGE_MAX_AGE_MS, pagesOlderThan, readPage } from './pageFiles';

const LAST_PAGE = 604;
/** Shown while the rest of a long surah is read. */
const START_PAGES = 2;

/** The Madani pages that hold a surah. The last one may also hold the start of the next surah. */
export function pagesOfChapter(chapter: number): number[] {
  const first = quranMeta.chapters[chapter - 1]?.pages[0];
  if (first === undefined) return [];
  const last = quranMeta.chapters[chapter]?.pages[0] ?? LAST_PAGE;
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

/**
 * A whole surah from the pages saved on the phone, or null unless every one of its ayat is there
 * and in date: a surah is never shown with a gap. Pages are read one at a time, so a long surah
 * does not hold up the screen; `onStart` is given the first of them.
 */
export async function savedChapter(
  chapter: number,
  translationId: number,
  signal?: AbortSignal,
  onStart?: (start: Verse[]) => void,
): Promise<Verse[] | null> {
  const pages = pagesOfChapter(chapter);
  if (pages.length === 0 || pagesOlderThan(PAGE_MAX_AGE_MS, pages, translationId).length > 0) return null;
  const verses: Verse[] = [];
  for (const [i, page] of pages.entries()) {
    if (signal?.aborted) return null;
    const saved = await readPage<Verse>(page, translationId);
    if (!saved) return null;
    verses.push(...saved.filter((v) => v.verseKey.startsWith(`${chapter}:`)));
    if (i === START_PAGES - 1 && pages.length > START_PAGES && inOrder(verses)) onStart?.([...verses]);
  }
  return verses.length === quranMeta.chapters[chapter - 1].verses_count && inOrder(verses) ? verses : null;
}

const inOrder = (verses: Verse[]) => verses.length > 0 && verses.every((v, i) => v.verseNumber === i + 1);
