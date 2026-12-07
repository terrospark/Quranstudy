import type { Verse } from '../../api/types';
import type { PlayBounds, PlayRange } from '../../state/playRange';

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

/**
 * The index of the last ayah, from `verses[index]` on, that is still in the same juz or hizb.
 * Undefined when the range is neither, or the ayah does not say which hizb it is in.
 */
export function stopAtOf(verses: readonly Verse[], index: number, kind: PlayRange): number | undefined {
  if (kind !== 'juz' && kind !== 'hizb') return undefined;
  const part = (v: Verse | undefined) => (kind === 'juz' ? v?.juzNumber : v?.hizbNumber);
  const here = part(verses[index]);
  if (here === undefined) return undefined;
  let last = index;
  while (last < verses.length - 1 && part(verses[last + 1]) === here) last += 1;
  return last;
}
