import { useGuestNudges } from '../guest/guestNudges';
import type { Chapter } from '../../api/types';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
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

/**
 * The surah the header chip names: always the one opened. A recitation of another surah shows in
 * the audio pill; naming it here made the reader look as if it had opened the wrong surah.
 */
export function useChipName(chapter: number, meta: Chapter | undefined): string {
  return meta?.nameSimple ?? copy.surahNumber(chapter);
}
