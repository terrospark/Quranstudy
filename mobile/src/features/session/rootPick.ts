import { useQueries } from '@tanstack/react-query';
import { localDate } from '../../api/queries';
import { ayahRootsQuery, useRootOfTheDay, type WordRoot } from '../../api/roots';
import type { DailyPortionSlice } from '../../api/types';
import { useReaderPosition } from '../../state/readerPosition';
import { chapterOfPath } from '../roots/RootOfTheDayCard';

/** How many ayat of the portion are searched for the word (one request each, cached). */
const MAX_AYAT = 10;

/**
 * The word whose root is most common in the Quran, among roots seen at least `min` times; the
 * first such word wins a tie. A teaser root should be one worth knowing, not a rare one.
 */
export function pickRootWord(words: WordRoot[], min = 3): WordRoot | null {
  let best: WordRoot | null = null;
  for (const w of words) {
    const n = w.root?.occurrences ?? 0;
    if (n >= min && (!best || n > (best.root?.occurrences ?? 0))) best = w;
  }
  return best;
}

export interface SessionRoot {
  /** The chosen word, 'chapter:verse:position'; null while pending or when none qualifies. */
  location: string | null;
  verseKey: string | null;
  isPending: boolean;
  /** Roots are not available, a lookup failed, or no word qualified: the step should move on. */
  unavailable: boolean;
}

const verseKeyOf = (location: string) => location.split(':').slice(0, 2).join(':');

/** The word for the session's root step: from the portion just read, else the root of the day. */
export function useSessionRoot(portion: DailyPortionSlice | null): SessionRoot {
  const keys = portion ? portion.keys.slice(0, MAX_AYAT) : [];
  const results = useQueries({ queries: keys.map((verseKey) => ayahRootsQuery(verseKey)) });
  // The root of the day is only the fallback for a session with no portion.
  const day = useRootOfTheDay(
    chapterOfPath(useReaderPosition((s) => s.lastReaderPath)),
    localDate(),
    keys.length === 0,
  );

  if (keys.length > 0) {
    // Wait for every ayah so the choice does not change as answers arrive.
    if (results.some((r) => r.isPending)) return { location: null, verseKey: null, isPending: true, unavailable: false };
    const picked = pickRootWord(results.flatMap((r) => r.data ?? []));
    return {
      location: picked?.location ?? null,
      verseKey: picked ? verseKeyOf(picked.location) : null,
      isPending: false,
      unavailable: !picked,
    };
  }

  if (day.isPending) return { location: null, verseKey: null, isPending: true, unavailable: false };
  const first = day.data?.words[0];
  return {
    location: first?.location ?? null,
    verseKey: first ? verseKeyOf(first.location) : null,
    isPending: false,
    unavailable: !first,
  };
}
