import type { Verse } from '../../api/types';

/**
 * Study can open on a long surah's first ayat while the rest load, unless the place it must open
 * at is further on: showing the top first and then jumping would be worse than waiting.
 */
export function startCovers(start: readonly Verse[], openAt: number | undefined, playingKey: string | null): boolean {
  if (start.length === 0) return false;
  if (openAt && !start.some((v) => v.verseNumber === openAt)) return false;
  const chapter = start[0].verseKey.split(':')[0];
  if (playingKey?.split(':')[0] === chapter && !start.some((v) => v.verseKey === playingKey)) return false;
  return true;
}

/**
 * The last ayah of each printed page, with the page's ayat (in this surah). While more ayat are
 * coming (`whole` false) the last page is left out: ticking it could mark a page half listed.
 */
export function pageEndRuns(verses: readonly Verse[], whole: boolean): Map<string, string[]> {
  const ends = new Map<string, string[]>();
  let run: string[] = [];
  verses.forEach((v, i) => {
    run.push(v.verseKey);
    const next = verses[i + 1];
    if (next ? next.pageNumber !== v.pageNumber : whole) {
      ends.set(v.verseKey, run);
      run = [];
    }
  });
  return ends;
}

/** The list only got longer below: `key` was in it before, at the same place. Nothing to scroll for. */
export function grewAround(before: readonly string[] | undefined, now: readonly string[], key: string): boolean {
  if (!before?.length || now.length <= before.length || before[0] !== now[0]) return false;
  const index = before.indexOf(key);
  return index >= 0 && now[index] === key;
}
