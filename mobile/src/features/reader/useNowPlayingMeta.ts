import { useChapters, useReciters } from '../../api/queries';
import type { NowPlayingMeta } from '../../audio/player';
import { useReaderSettings } from './readerSettings';

/** The surah and reciter names the lock screen shows; null while their lists are not loaded. */
export function useNowPlayingMeta(chapter: number): NowPlayingMeta {
  const reciterId = useReaderSettings((s) => s.reciterId);
  const surahName = useChapters().data?.find((c) => c.id === chapter)?.nameSimple ?? null;
  const reciterName = useReciters().data?.find((r) => r.id === reciterId)?.name ?? null;
  return { surahName, reciterName };
}
