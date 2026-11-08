import { useVerses } from '../../api/queries';
import type { Verse } from '../../api/types';
import { useReaderSettings } from './readerSettings';

/** Chapter of a verse key ("2:255") or word location ("2:255:3"). */
export const chapterOf = (key: string) => Number(key.split(':')[0]) || 0;

/** The verse from the reader's (already cached) verses query for its chapter. */
export function useVerse(verseKey: string): Verse | undefined {
  const translationId = useReaderSettings((s) => s.translationId);
  const { data } = useVerses(chapterOf(verseKey), translationId);
  return data?.find((v) => v.verseKey === verseKey);
}
