import { router } from 'expo-router';
import { useState } from 'react';
import { useChapters, useVerses } from '../../../api/queries';
import { haptics } from '../../../haptics';
import { shareAyahCard } from '../AyahShareCard';
import { readerMenuItems, showReaderMenu } from '../readerMenu';
import { useBookmark } from '../readerChrome';
import { useReaderSettings } from '../readerSettings';
import { usePlayAction } from '../usePlayAction';
import { translationForDisplay } from '../VerseTile';

interface Options {
  chapter: number;
  visibleVerse: () => number | null;
  page: number;
  tappedVerseKey: string | null;
  onPlay?: () => void;
}

/** What the six buttons do, shared by the glass bar and its fallback. */
export function useFreeroamBarActions({ chapter, visibleVerse, page, tappedVerseKey, onPlay }: Options) {
  const translationId = useReaderSettings((s) => s.translationId);
  const showTranslation = useReaderSettings((s) => s.showTranslation);
  const setShowTranslation = useReaderSettings((s) => s.setShowTranslation);
  // With no Play choice made, Play reads on from the selected ayah or the Ayah in view.
  const { play, playing } = usePlayAction(chapter, visibleVerse, 'from');
  const bookmark = useBookmark(chapter, visibleVerse, page);
  const verses = useVerses(chapter, translationId).data;
  const meta = useChapters().data?.find((c) => c.id === chapter);
  const [sheetKey, setSheetKey] = useState<string | null>(null);

  const targetKey = () => tappedVerseKey ?? `${chapter}:${visibleVerse() ?? 1}`;

  const share = () => {
    const verse = verses?.find((v) => v.verseNumber === (visibleVerse() ?? 1)) ?? verses?.[0];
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
      styleId: useReaderSettings.getState().mushafStyle,
    });
  };

  return {
    playing,
    play: () => {
      void play();
      onPlay?.();
    },
    bookmark,
    share,
    openTranslation: () => {
      void haptics.select();
      setSheetKey(targetKey());
    },
    more: () => showReaderMenu(readerMenuItems({ showTranslation, setShowTranslation, push: (path) => router.push(path as never) })),
    sheetKey,
    closeSheet: () => setSheetKey(null),
  };
}

export type FreeroamBarActions = ReturnType<typeof useFreeroamBarActions>;
