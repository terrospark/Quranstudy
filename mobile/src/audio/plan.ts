import type { PlaybackPrefs } from '../state/playback';

/** Where a recitation is: an index into the chapter's ayahs, and which repeat of the ayah and of the range. */
export type Cursor = { index: number; ayahRep: number; rangeRep: number };

/** The step after `c` finishes: repeat the ayah, move on, go round the range again, or end. */
export function nextCursor(
  c: Cursor,
  range: { first: number; last: number },
  prefs: PlaybackPrefs,
): Cursor | 'end' {
  if (c.ayahRep < prefs.repeatAyah) return { ...c, ayahRep: c.ayahRep + 1 };
  if (c.index < range.last) return { index: c.index + 1, ayahRep: 1, rangeRep: c.rangeRep };
  if (c.rangeRep < prefs.repeatRange) return { index: range.first, ayahRep: 1, rangeRep: c.rangeRep + 1 };
  return 'end';
}
