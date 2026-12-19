import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useVerses, verseByKeyQuery } from '../../api/queries';
import type { Verse } from '../../api/types';
import { useReaderSettings } from './readerSettings';

/** Chapter of a verse key ("2:255") or word location ("2:255:3"); 0 when malformed. */
export const chapterOf = (key: string) => {
  const n = Number(key.split(':')[0]);
  return Number.isInteger(n) && n > 0 ? n : 0;
};

export interface VerseLookup {
  verse: Verse | undefined;
  /** The chapter's verses are in (or the key is malformed): a missing verse is really missing. */
  settled: boolean;
  error: Error | null;
  refetch: () => void;
}

/**
 * One ayah (the word sheet, ayah actions, a root's ayat): read from its surah when the
 * surah is already in memory, otherwise ask for just that ayah. Loading the whole surah instead fetched
 * it 50 ayat at a time, one page after another: Al-Baqarah took about 2.2 s against 0.43 s for its one
 * ayah (live API, p50 of 10), and the sheet showed a shimmer until the last page arrived.
 */
export function useVerse(verseKey: string): VerseLookup {
  const translationId = useReaderSettings((s) => s.translationId);
  const chapter = chapterOf(verseKey);
  const client = useQueryClient();
  const single = chapter > 0 && client.getQueryData(['verses', chapter, translationId]) === undefined;
  const whole = useVerses(single ? 0 : chapter, translationId);
  const byKey = verseByKeyQuery(verseKey, translationId);
  const one = useQuery<Verse>({ ...byKey, enabled: single && byKey.enabled });
  if (single) {
    return { verse: one.data, settled: one.data !== undefined, error: one.error ?? null, refetch: () => void one.refetch() };
  }
  const { data, error, refetch } = whole;
  return {
    verse: data?.find((v) => v.verseKey === verseKey),
    settled: chapter === 0 || data !== undefined,
    error: error ?? null,
    refetch: () => void refetch(),
  };
}

/** The same lookup, under the name the root and word lists use. */
export const useVerseAlone = useVerse;
