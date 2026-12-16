import { router } from '../../../navigation/router';
import { useChapters, useVerses } from '../../../api/queries';
import { haptics } from '../../../haptics';
import { shareAyahCard } from '../AyahShareCard';
import { useStartPortionHere } from '../../river/useStartPortionHere';
import { readerMenuItems, showReaderMenu } from '../readerMenu';
import { useBookmark } from '../readerChrome';
import { useReaderSettings } from '../readerSettings';
import { usePlayAction } from '../usePlayAction';
import { translationForDisplay } from '../VerseTile';
import { MATCH_APP_PAPER, type MushafPaperId, type MushafStyleId } from '../mushafStyles';

interface Options {
  chapter: number;
  visibleVerse: () => number | null;
  page: number;
  tappedVerseKey: string | null;
  onPlay?: () => void;
}

/** Shares one ayah of the surah as a card, with its Translation; nothing while the surah is loading. */
export function useShareAyah(chapter: number) {
  const translationId = useReaderSettings((s) => s.translationId);
  const verses = useVerses(chapter, translationId).data;
  const meta = useChapters().data?.find((c) => c.id === chapter);
  return (verseKey: string) => {
    const number = Number(verseKey.split(':')[1]);
    const verse = verses?.find((v) => v.verseNumber === number) ?? verses?.[0];
    if (!verse) return;
    const raw = verse.translations?.[0]?.text ?? '';
    void shareAyahCard({
      verseKey: verse.verseKey,
      verseNumber: verse.verseNumber,
      arabicText: verse.textUthmani ?? '',
      englishText: raw ? translationForDisplay(raw) : '',
      surahNameSimple: meta?.nameSimple ?? `Surah ${chapter}`,
      surahNameArabic: meta?.nameArabic,
      juzNumber: verse.juzNumber,
      pageNumber: verse.pageNumber,
      styleId: sharePaper(useReaderSettings.getState().mushafStyle),
    });
  };
}

/** What the six buttons do, shared by the glass bar and its fallback. */
export function useFreeroamBarActions({ chapter, visibleVerse, page, tappedVerseKey, onPlay }: Options) {
  // With no Play choice made, Play reads on from the selected ayah or the Ayah in view.
  const { play, playing } = usePlayAction(chapter, visibleVerse, 'from');
  const bookmark = useBookmark(chapter, visibleVerse, page);
  const startPortion = useStartPortionHere(chapter);

  const targetKey = () => tappedVerseKey ?? `${chapter}:${visibleVerse() ?? 1}`;


  return {
    playing,
    play: () => {
      void play();
      onPlay?.();
    },
    bookmark,
    /** Tafsir of the selected ayah, else the Ayah in view. */
    openTafsir: () => {
      void haptics.select();
      router.push(`/reader/tafsir?key=${targetKey()}` as never);
    },
    more: () => showReaderMenu(readerMenuItems({ push: (path) => router.push(path as never), portion: startPortion })),
  };
}

export type FreeroamBarActions = ReturnType<typeof useFreeroamBarActions>;

/** The share card is a printed page: "Match app" shares on the green paper. */
function sharePaper(id: MushafPaperId): MushafStyleId {
  return id === MATCH_APP_PAPER ? 'green' : id;
}
