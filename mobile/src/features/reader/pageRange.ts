import type { Verse } from '../../api/types';
import type { PlayBounds } from '../../state/playRange';

/** The indexes of the ayahs that share a Mushaf page with `verses[index]`; null outside the surah. */
export function pageRangeOf(verses: readonly Verse[], index: number): PlayBounds | null {
  const page = verses[index]?.pageNumber;
  if (page === undefined) return null;
  let first = index;
  let last = index;
  while (first > 0 && verses[first - 1].pageNumber === page) first -= 1;
  while (last < verses.length - 1 && verses[last + 1].pageNumber === page) last += 1;
  return { first, last };
}
