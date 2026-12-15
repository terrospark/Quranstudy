import { useVerses } from '../../api/queries';
import { useReaderSettings } from './readerSettings';

/**
 * Al-Fatihah as the reader holds it, for previews that show a little Quran. The words are never
 * typed into the app: `ayah(n)` is ayah n as fetched, or '' until it arrives, so a preview
 * shows an empty line and never other text.
 */
export function useSampleAyat(): { ayah: (n: number) => string; words: (n: number, count: number) => string } {
  const translationId = useReaderSettings((s) => s.translationId);
  const { data } = useVerses(1, translationId);
  const ayah = (n: number) => data?.find((v) => v.verseKey === `1:${n}`)?.textUthmani ?? '';
  return {
    ayah,
    /** The first `count` words of ayah n, in Mushaf order. */
    words: (n, count) => ayah(n).split(' ').slice(0, count).join(' '),
  };
}
