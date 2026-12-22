import { useVerses } from '../../api/queries';
import type { Verse } from '../../api/types';
import { useReaderSettings } from './readerSettings';

/**
 * Al-Fatihah as the reader holds it, for previews that show a little Quran. The words are never
 * typed into the app: `verse(n)` is ayah n as fetched, or undefined until it arrives, so a preview
 * shows an empty line and never other text.
 */
export function useSampleAyat(): { verse: (n: number) => Verse | undefined } {
  const translationId = useReaderSettings((s) => s.translationId);
  const { data } = useVerses(1, translationId);
  return { verse: (n) => data?.find((v) => v.verseKey === `1:${n}`) };
}
