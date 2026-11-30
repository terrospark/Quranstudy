import { useGuestNudges } from '../guest/guestNudges';
import { useChapters } from '../../api/queries';
import type { Chapter } from '../../api/types';
import { usePlayer } from '../../audio/player';
import { haptics } from '../../haptics';
import { useBookmarks } from '../../state/bookmarks';
import { useReaderPosition } from '../../state/readerPosition';

// What the reader's chrome needs on both paths (React Native and SwiftUI).

/** Saves the playing ayah, else the first one on screen, as the place to come back to. */
export function useBookmark(chapter: number, visibleVerse: () => number | null, currentPage?: number): () => void {
  return () => {
    const { chapter: playingChapter, verseKey } = usePlayer.getState();
    const playingVerse = playingChapter === chapter && verseKey ? Number(verseKey.split(':')[1]) : null;
    const verse = playingVerse ?? visibleVerse();
    useReaderPosition.getState().set(`/reader/${chapter}${verse ? `?verse=${verse}` : ''}`);
    useBookmarks.getState().toggleBookmark(chapter, verse ?? 1, currentPage);
    // A saved bookmark earns a guest one gentle invitation later (on Today, never while reading).
    useGuestNudges.getState().noteBookmark();
    void haptics.tick();
  };
}

/** The surah the header chip names: the one playing, when it is not the open one; else the open one. */
export function useChipName(chapter: number, meta: Chapter | undefined): string {
  const playingChapter = usePlayer((s) => (s.verseKey !== null ? s.chapter : null));
  const chapters = useChapters().data;
  const shown = playingChapter !== null && playingChapter !== chapter ? chapters?.find((c) => c.id === playingChapter) : meta;
  return shown?.nameSimple ?? `Surah ${playingChapter ?? chapter}`;
}
