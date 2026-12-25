import { useCallback, useMemo, useState } from 'react';
import { useVersesByPage } from '../../../api/queries';
import { mushafEdition } from '../mushafEditions';
import type { MushafLineItem } from '../MushafLines';
import { chapterIdOf, groupMushafPages } from '../mushafPages';
import { useReaderSettings } from '../readerSettings';

export interface FreeroamPosition {
  /**
   * Call with the page numbers now in view. `topFraction` (0 to 1) is how far down the topmost page
   * the line just under the header sits, so the Ayah in view is read from that line.
   */
  onViewableChange: (pages: readonly number[], topFraction?: number) => void;
  page: number;
  juz: number;
  chapter: number;
  /** Ayah number of the Ayah in view, or null before the page loads. */
  verse: number | null;
}

/**
 * The Ayah in view: the first ayah that begins on or after the line at `fraction` down the page, so
 * an ayah cut off by the header is skipped. Past the last ayah to begin on the page, the line's own.
 */
export function ayahInView(lines: readonly MushafLineItem[], fraction: number): string | undefined {
  if (lines.length === 0) return undefined;
  const from = Math.min(lines.length - 1, Math.max(0, Math.floor(fraction * lines.length)));
  for (let index = from; index < lines.length; index += 1) {
    // A word's key is its location, "chapter:verse:word"; word 1 is where an ayah begins.
    const start = lines[index].tokens.find((token) => !token.marker && token.key.endsWith(':1') && token.key.split(':').length === 3);
    if (start) return start.verseKey;
  }
  return lines[from].verseKeys[0];
}

/** Where the reader is in the continuous scroll: the page, its juz, and the surah and Ayah in view. */
export function useFreeroamPosition(initialPage = 1): FreeroamPosition {
  const script = useReaderSettings((s) => s.script);
  const [view, setView] = useState({ page: initialPage, topFraction: 0 });
  const query = useVersesByPage(view.page, undefined, mushafEdition(script), { arabicOnly: true });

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
    const verseKey = ayahInView(lines, view.topFraction) ?? grouped?.verseKeys[0] ?? data[0]?.verseKey;
    return {
      onViewableChange,
      page: view.page,
      juz,
      chapter: verseKey ? chapterIdOf(verseKey) : 0,
      verse: verseKey ? Number(verseKey.split(':')[1]) || null : null,
    };
  }, [onViewableChange, query.data, script, view.page, view.topFraction]);
}
