import { useCallback, useEffect, useRef } from 'react';
import { useVersesByPage } from '../../../api/queries';
import { usePlayer } from '../../../audio/player';
import { FOLLOW_PAUSE_MS } from '../useAutoScroll';
import { mushafEdition, pageForLocation } from '../mushafEditions';
import { groupMushafPages } from '../mushafPages';
import type { Script } from '../readerSettings';

/** Where a page sits in the list, as the list measured it. */
type Layout = { y: number; height: number };

export interface RecitedFollowList {
  getLayout: (index: number) => Layout | undefined;
  /** The list's top padding: page layouts start below it. */
  getFirstItemOffset?: () => number;
  scrollToOffset: (params: { offset: number; animated?: boolean }) => void;
  scrollToIndex: (params: { index: number; animated?: boolean; viewOffset?: number }) => unknown;
}

interface Options {
  script: Script;
  listRef: { current: RecitedFollowList | null };
  offsetRef: { current: number };
  /** The visible band of the list, in points from its top: just under the header to just over the bar. */
  viewTop: number;
  viewBottom: number;
  reduceMotion: boolean;
}

/** How far a line's top is down its page, from 0 to 1; reading the fraction of lines before it. */
export function lineFraction(lineIndex: number, lineCount: number): number {
  return lineCount > 0 ? Math.min(1, Math.max(0, lineIndex / lineCount)) : 0;
}

/**
 * The Recited ayah, whichever surah it is in, and the page following it: when it moves out of view
 * the list scrolls to bring it back, unless the Learner has scrolled in the last few seconds.
 */
export function useRecitedAyah({ script, listRef, offsetRef, viewTop, viewBottom, reduceMotion }: Options) {
  const recited = usePlayer((s) => (s.playing && s.phase !== 'bismillah' ? s.verseKey : null));
  const edition = mushafEdition(script);
  const [chapter, verse] = recited ? recited.split(':').map(Number) : [0, 0];
  const page = recited ? pageForLocation(edition, chapter, verse) : 0;
  const { data } = useVersesByPage(page || 1, undefined, edition);
  const lastDrag = useRef(0);
  const noteUserDrag = useCallback(() => {
    lastDrag.current = Date.now();
  }, []);

  useEffect(() => {
    if (!recited || !page || Date.now() - lastDrag.current < FOLLOW_PAUSE_MS) return;
    const list = listRef.current;
    if (!list || typeof list.getLayout !== 'function') return;
    const layout = list.getLayout(page - 1);
    if (!layout) {
      // Not measured yet (far away): land on its page first; the next ayah refines the spot.
      void list.scrollToIndex({ index: page - 1, animated: !reduceMotion, viewOffset: viewTop });
      return;
    }
    const lines = groupMushafPages(data ?? [], script).find((entry) => entry.pageNumber === page)?.lines ?? [];
    const lineIndex = lines.findIndex((line) => line.verseKeys.includes(recited));
    const top = (list.getFirstItemOffset?.() ?? 0) + layout.y + lineFraction(Math.max(0, lineIndex), lines.length) * layout.height;
    const shownTop = offsetRef.current + viewTop;
    const shownBottom = offsetRef.current + viewBottom;
    // Already comfortably in view: leave the page still.
    if (top >= shownTop && top <= shownBottom - (viewBottom - viewTop) * 0.25) return;
    list.scrollToOffset({ offset: Math.max(0, top - viewTop - 24), animated: !reduceMotion });
  }, [recited, page, data, script, listRef, offsetRef, viewTop, viewBottom, reduceMotion]);

  return { recitedVerseKey: recited, noteUserDrag };
}
