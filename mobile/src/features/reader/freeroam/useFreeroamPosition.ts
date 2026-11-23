import { useCallback, useMemo, useState } from 'react';
import { useVersesByPage } from '../../../api/queries';
import { mushafEdition } from '../mushafEditions';
import { chapterIdOf, groupMushafPages } from '../mushafPages';
import { useReaderSettings } from '../readerSettings';

export interface FreeroamPosition {
  /**
   * Call with the page numbers now in view. `topFraction` (0 to 1) is how far down the topmost page
   * the top of the screen sits, so a page that holds two surahs names the right one.
   */
  onViewableChange: (pages: readonly number[], topFraction?: number) => void;
  page: number;
  juz: number;
  chapter: number;
  /** Ayah number of the first ayah at the top of the screen, or null before the page loads. */
  verse: number | null;
}

/** Where the reader is in the continuous scroll: the page, its juz and the surah at the top of the screen. */
export function useFreeroamPosition(initialPage = 1): FreeroamPosition {
  const script = useReaderSettings((s) => s.script);
  const [view, setView] = useState({ page: initialPage, topFraction: 0 });
  const query = useVersesByPage(view.page, undefined, mushafEdition(script));

  const onViewableChange = useCallback((pages: readonly number[], topFraction = 0) => {
    if (pages.length === 0) return;
    const page = Math.min(...pages);
    setView((previous) => (previous.page === page && previous.topFraction === topFraction ? previous : { page, topFraction }));
  }, []);

  return useMemo(() => {
    const data = query.data ?? [];
    const grouped = groupMushafPages(data, script).find((entry) => entry.pageNumber === view.page);
    const juz = grouped?.juzNumber ?? data[0]?.juzNumber ?? 0;
    const lines = grouped?.lines ?? [];
    const line = lines[Math.min(lines.length - 1, Math.max(0, Math.floor(view.topFraction * lines.length)))];
    const verseKey = line?.verseKeys[0] ?? grouped?.verseKeys[0] ?? data[0]?.verseKey;
    return {
      onViewableChange,
      page: view.page,
      juz,
      chapter: verseKey ? chapterIdOf(verseKey) : 0,
      verse: verseKey ? Number(verseKey.split(':')[1]) || null : null,
    };
  }, [onViewableChange, query.data, script, view.page, view.topFraction]);
}
