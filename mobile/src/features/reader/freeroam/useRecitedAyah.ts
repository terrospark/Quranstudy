import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useVersesByPage } from '../../../api/queries';
import { useRecitedVerseKey } from '../recitation';
import { useFollowPause } from '../followPause';
import { mushafEdition, pageForLocation } from '../mushafEditions';
import { groupMushafPages } from '../mushafPages';
import type { Script } from '../readerSettings';
import { reflowedLineKeys } from './FreeroamPage';
import { isFixedPage } from './zoom';

/** Where a page sits in the list, as the list measured it. */
type Layout = { y: number; height: number; isHeightMeasured?: boolean };

export interface RecitedFollowList {
  getLayout: (index: number) => Layout | undefined;
  /** The list's top padding: page layouts start below it. */
  getFirstItemOffset?: () => number;
  scrollToOffset: (params: { offset: number; animated?: boolean }) => void;
  scrollToIndex: (params: { index: number; animated?: boolean; viewOffset?: number }) => unknown;
  getFirstVisibleIndex?: () => number;
}

interface Options {
  script: Script;
  listRef: { current: RecitedFollowList | null };
  offsetRef: { current: number };
  /** The visible band of the list, in points from its top: just under the header to just over the bar. */
  viewTop: number;
  viewBottom: number;
  reduceMotion: boolean;
  /**
   * The surah the reader was opened at. A recitation of another surah that was already going is
   * not followed until it reaches this surah or its ayah has been on screen; the Return pill offers
   * the way there meanwhile.
   */
  openedChapter?: number;
  /**
   * The zoom and width the pages are drawn at. Zoomed in, a page's text is reflowed into more lines than the
   * printed page has, and the Recited ayah is found among those; without these the printed lines are used.
   */
  zoom?: number;
  width?: number;
  tajweed?: boolean;
}

/** How far a line's top is down its page, from 0 to 1; reading the fraction of lines before it. */
export function lineFraction(lineIndex: number, lineCount: number): number {
  return lineCount > 0 ? Math.min(1, Math.max(0, lineIndex / lineCount)) : 0;
}

/**
 * The Recited ayah, whichever surah it is in, and the page following it: when it moves out of view
 * the list scrolls to bring it back, unless the Learner has scrolled in the last few seconds.
 */
export function useRecitedAyah({ script, listRef, offsetRef, viewTop, viewBottom, reduceMotion, openedChapter, zoom, width, tajweed = false }: Options) {
  const recited = useRecitedVerseKey();
  const followArmed = useRef(openedChapter === undefined);
  const edition = mushafEdition(script);
  const [chapter, verse] = recited ? recited.split(':').map(Number) : [0, 0];
  const page = recited ? pageForLocation(edition, chapter, verse) : 0;
  const { data } = useVersesByPage(page || 1, undefined, edition, { arabicOnly: true });
  const pause = useFollowPause();
  const noteUserDrag = pause.note;
  /** Which way the Recited ayah lies when it is off screen, for the Return pill. */
  const [away, setAway] = useState<'up' | 'down' | null>(null);

  // Grouping a page into lines is not free, and the in-view check runs as the page scrolls: do it once.
  // Each entry is one line as drawn, holding the ayahs on it.
  const lines = useMemo((): readonly (readonly string[])[] => {
    const entry = groupMushafPages(data ?? [], script).find((candidate) => candidate.pageNumber === page);
    if (!entry) return [];
    if (zoom !== undefined && width !== undefined && !isFixedPage(zoom)) return reflowedLineKeys(entry, script, zoom, width, tajweed);
    return entry.lines.map((line) => line.verseKeys);
  }, [data, script, page, zoom, width, tajweed]);

  /** Where the Recited ayah's first line starts and its last line ends, in scroll offset; null when its page is not measured. */
  const recitedSpan = useCallback((): { top: number; bottom: number } | null => {
    const list = listRef.current;
    if (!recited || !page || !list || typeof list.getLayout !== 'function') return null;
    const layout = list.getLayout(page - 1);
    if (!layout) return null;
    const first = Math.max(0, lines.findIndex((line) => line.includes(recited)));
    let last = first;
    for (let i = lines.length - 1; i > first; i -= 1) {
      if (lines[i]!.includes(recited)) {
        last = i;
        break;
      }
    }
    const pageTop = (list.getFirstItemOffset?.() ?? 0) + layout.y;
    return {
      top: pageTop + lineFraction(first, lines.length) * layout.height,
      bottom: pageTop + lineFraction(last + 1, lines.length) * layout.height,
    };
  }, [recited, page, lines, listRef]);

  const recitedTop = useCallback((): number | null => recitedSpan()?.top ?? null, [recitedSpan]);

  /** The middle of the Recited ayah's first line, in scroll offset, for the Translation card to open beside. */
  const recitedMiddle = useCallback((): number | null => {
    const top = recitedTop();
    const layout = page ? listRef.current?.getLayout?.(page - 1) : null;
    if (top === null || !layout || lines.length === 0) return top;
    return top + layout.height / lines.length / 2;
  }, [recitedTop, page, lines.length, listRef]);

  const scrollToRecited = useCallback(() => {
    const list = listRef.current;
    if (!list || !page) return;
    const top = recitedTop();
    if (top === null) {
      // Not measured yet (far away): land on its page first; the next ayah refines the spot.
      void list.scrollToIndex({ index: page - 1, animated: !reduceMotion, viewOffset: viewTop });
      return;
    }
    list.scrollToOffset({ offset: Math.max(0, top - viewTop - 24), animated: !reduceMotion });
  }, [listRef, page, recitedTop, reduceMotion, viewTop]);

  /** Called as the page scrolls: notes whether the Recited ayah has gone off screen, and which way. */
  const checkInView = useCallback(() => {
    if (!recited || !page) {
      setAway(null);
      return;
    }
    const top = recitedTop();
    const shownTop = offsetRef.current + viewTop;
    const shownBottom = offsetRef.current + viewBottom;
    let next: 'up' | 'down' | null;
    if (top === null) {
      // Its page is not laid out, so it is far away: tell the direction from the page on screen.
      const first = listRef.current?.getFirstVisibleIndex?.() ?? -1;
      next = first < 0 ? null : page - 1 < first ? 'up' : 'down';
    }
    // Away only once none of it shows: a long ayah whose first line has scrolled off is still on screen.
    else if ((recitedSpan()?.bottom ?? top) < shownTop + 40) next = 'up';
    else if (top > shownBottom - 40) next = 'down';
    else next = null;
    setAway((current) => (current === next ? current : next));
  }, [recited, page, recitedTop, recitedSpan, offsetRef, viewTop, viewBottom, listRef]);

  useEffect(() => {
    if (!recited || !page) return;
    if (chapter === openedChapter) followArmed.current = true;
    if (!followArmed.current) {
      const top0 = recitedTop();
      if (top0 !== null && top0 >= offsetRef.current + viewTop && top0 <= offsetRef.current + viewBottom) {
        followArmed.current = true;
      } else {
        checkInView();
        return;
      }
    }
    if (pause.paused()) {
      // The page stays where the Learner left it; this only notes which way the Recited ayah went.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      checkInView();
      return;
    }
    const top = recitedTop();
    const shownTop = offsetRef.current + viewTop;
    const shownBottom = offsetRef.current + viewBottom;
    // Already comfortably in view: leave the page still.
    if (top !== null && top >= shownTop && top <= shownBottom - (viewBottom - viewTop) * 0.25) return;
    scrollToRecited();
  }, [recited, page, chapter, openedChapter, recitedTop, scrollToRecited, checkInView, offsetRef, viewTop, viewBottom, pause]);

  /** The Return pill: go back to the Recited ayah and let the page follow it again. */
  const returnToRecited = useCallback(() => {
    followArmed.current = true;
    pause.clear();
    setAway(null);
    scrollToRecited();
  }, [scrollToRecited, pause]);

  // With nothing being recited there is nothing to return to, whatever the last check said.
  return { recitedVerseKey: recited, noteUserDrag, away: recited ? away : null, checkInView, returnToRecited, recitedMiddle };
}
