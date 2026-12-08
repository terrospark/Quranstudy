import { useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useRecitation, useVerses } from '../../api/queries';
import { usePlayer, warmChapterStart, type RangeExtra } from '../../audio/player';
import { usePlayRange, type PlayRange } from '../../state/playRange';
import { pageRangeOf, stopAtOf } from './pageRange';
import { useReaderSettings } from './readerSettings';
import { useNowPlayingMeta } from './useNowPlayingMeta';

/**
 * Play, pause and resume for the open reader's chapter, shared by the playback sheet, the
 * toolbar and the audio pill. Starting uses the sheet's Play choice; "This ayah" and "From
 * this ayah" start at the ayah on screen (or the first, when none is known yet).
 * `defaultRange` is used when the listener has made no Play choice for this chapter: Freeroam
 * passes 'from', so Play starts at the Ayah in view rather than the top of the surah.
 */
export function usePlayAction(chapter: number, visibleVerse: () => number | null, defaultRange?: PlayRange) {
  const reciterId = useReaderSettings((s) => s.reciterId);
  const reciterKind = useReaderSettings((s) => s.reciterKind);
  const reciterSource = useReaderSettings((s) => s.reciterSource);
  const translationId = useReaderSettings((s) => s.translationId);
  const { data: ayahs, error, refetch } = useRecitation(reciterId, chapter, reciterKind, reciterSource);
  const verses = useVerses(chapter, translationId).data;
  const meta = useNowPlayingMeta(chapter);
  const { mine, playing, loading, index } = usePlayer(
    useShallow((s) => {
      const here = s.chapter === chapter && s.verseKey !== null;
      return {
        mine: here,
        playing: here && s.playing,
        loading: here && s.loading,
        index: here && s.cursor ? s.cursor.index : -1,
      };
    }),
  );
  const total = ayahs?.length ?? 0;

  // The list has arrived: get the first sound ready, so Play does not start from cold. Several
  // controls share this hook; the warm-up itself runs once per list.
  useEffect(() => {
    if (ayahs && ayahs.length > 0) warmChapterStart(chapter, ayahs);
  }, [chapter, ayahs]);

  const play = () => {
    const player = usePlayer.getState();
    if (mine) {
      player.toggle();
      return;
    }
    if (!ayahs) return;
    const range = usePlayRange.getState().rangeFor(chapter) ?? defaultRange ?? null;
    if (!range) {
      void player.playChapter(chapter, ayahs, undefined, { meta });
      return;
    }
    const verse = range === 'surah' ? null : visibleVerse();
    const bounds: RangeExtra = { custom: usePlayRange.getState().custom ?? undefined };
    if (range === 'page' && verses) {
      const at = verses.findIndex((v) => v.verseNumber === (verse ?? 1));
      bounds.pageRange = pageRangeOf(verses, Math.max(at, 0)) ?? undefined;
    }
    if ((range === 'juz' || range === 'hizb') && verses) {
      const at = verses.findIndex((v) => v.verseNumber === (verse ?? 1));
      bounds.stopAt = stopAtOf(verses, Math.max(at, 0), range);
    }
    void player.playChapter(chapter, ayahs, verse ? `${chapter}:${verse}` : undefined, { range, bounds, meta });
  };

  return {
    play,
    mine,
    playing,
    loading,
    index,
    total,
    disabled: !mine && !ayahs,
    error: error ?? null,
    retry: () => void refetch(),
  };
}
