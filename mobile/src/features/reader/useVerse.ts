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

/** The verse from the reader's (already cached) verses query for its chapter. */
export function useVerse(verseKey: string): VerseLookup {
  const translationId = useReaderSettings((s) => s.translationId);
  const chapter = chapterOf(verseKey);
  const { data, error, refetch } = useVerses(chapter, translationId);
  return {
    verse: data?.find((v) => v.verseKey === verseKey),
    settled: chapter === 0 || data !== undefined,
    error: error ?? null,
    refetch: () => void refetch(),
  };
}

/**
 * An ayah shown on its own, away from its surah (a root's ayat, a word's examples): unless the surah is
 * already in memory it asks for just that ayah. Through `useVerse`, a list of ayat from a hundred surahs
 * loaded a hundred whole surahs, page after page, and each card sat empty until its surah finished.
 */
export function useVerseAlone(verseKey: string): VerseLookup {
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
