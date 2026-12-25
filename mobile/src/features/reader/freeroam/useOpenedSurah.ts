import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useVersesByPage } from '../../../api/queries';
import { mushafEdition } from '../mushafEditions';
import { MUSHAF_HEADER_UNITS } from '../mushafLayout';
import type { MushafLineItem } from '../MushafLines';
import { groupMushafPages, lineStartsSurah } from '../mushafPages';
import type { Script } from '../readerSettings';
import type { RecitedFollowList } from './useRecitedAyah';

interface Options {
  /** The surah the reader was opened on. */
  chapter: number;
  /** The ayah to stand on: the one asked for, or 1 when the surah was opened alone. */
  verse?: number;
  /** The page that ayah is on, where the list opens. */
  page: number;
  /** False when the reader was opened at a page, which means the top of that page. */
  enabled: boolean;
  script: Script;
  listRef: { current: RecitedFollowList | null };
  /** Where the line just under the header sits, in points from the list's top. */
  viewTop: number;
  /** The page now in view. */
  currentPage: number;
}

const RETRY_MS = 50;
const MAX_TRIES = 40;
/** FlashList keeps re-applying initialScrollIndex for ~100 ms after its first layout; scroll again after it. */
const SETTLE_MS = 150;
/** How far the list may sit from where the opening put it before the move counts as the Learner's. */
const MOVED_SLACK = 40;

/**
 * How far down the page the top of line `index` sits, as a fraction of the page: each surah banner
 * is set MUSHAF_HEADER_UNITS lines tall (as FreeroamPage lays it out). A line that opens a surah is
 * measured from the top of its banner, so the banner shows above it.
 */
export function lineTopFraction(lines: readonly MushafLineItem[], index: number): number {
  const opens = (line: MushafLineItem) => Array.isArray(line.tokens) && lineStartsSurah(line);
  const banners = lines.filter(opens).length;
  const bannersAbove = lines.slice(0, Math.max(0, index)).filter(opens).length;
  const total = lines.length + banners * MUSHAF_HEADER_UNITS;
  return total > 0 ? Math.min(1, Math.max(0, (index + bannersAbove * MUSHAF_HEADER_UNITS) / total)) : 0;
}

/**
 * The list opens at the top of the page the ayah is on, and most surahs (and ayahs) start part way
 * down a page, under the end of the one before. This scrolls down to the ayah's line and holds it
 * as the place in view, until the Learner scrolls or the page moves on.
 */
export function useOpenedSurah({ chapter, verse = 1, page, enabled, script, listRef, viewTop, currentPage }: Options): {
  chapter: number | null;
  verse: number | null;
  release: () => void;
  noteOffset: (offset: number) => void;
} {
  const [held, setHeld] = useState(enabled);
  const release = useCallback(() => setHeld(false), []);
  // The page moved on: let go for good (set while rendering, so no frame shows the stale surah).
  if (held && currentPage !== page) setHeld(false);

  const { data } = useVersesByPage(page, undefined, mushafEdition(script), { arabicOnly: true });
  const lines = useMemo(
    () => groupMushafPages(data ?? [], script).find((entry) => entry.pageNumber === page)?.lines ?? [],
    [data, script, page],
  );
  // Where the ayah is on its page; a number, so words re-delivered as a new object do not restart the landing.
  const lineIndex = useMemo(() => lines.findIndex((line) => line.verseKeys.includes(`${chapter}:${verse}`)), [lines, chapter, verse]);
  const fraction = lineIndex > 0 ? lineTopFraction(lines, lineIndex) : 0;
  // The page is loaded and the ayah is not on it (a link past the surah's end): there is nothing to hold.
  if (held && data !== undefined && lineIndex < 0) setHeld(false);
  const scrolled = useRef(false);
  // Read when scrolling, not a reason to start over: a header measured late must not cancel the settle.
  const viewTopRef = useRef(viewTop);
  const openedViewTop = useRef(viewTop);
  // Where our own jumps put the list, from the page's top: their scroll events are not the Learner's.
  const issued = useRef<number[]>([]);
  // Where the list last reported itself while held, from the page's top (see noteOffset).
  const lastAt = useRef<number | null>(null);
  const live = useRef({ held, page, arrived: false });
  useEffect(() => {
    viewTopRef.current = viewTop;
  }, [viewTop]);
  useEffect(() => {
    if (!held || scrolled.current || lineIndex <= 0) return; // at the page top, the list is already there
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // From the page's layout as measured now: pages above it may be measured meanwhile and move it.
    const scrollToLine = (list: RecitedFollowList, layout: { y: number; height: number }) => {
      const pageTop = (list.getFirstItemOffset?.() ?? 0) + layout.y;
      const offset = Math.max(0, pageTop + fraction * layout.height - viewTopRef.current);
      issued.current.push(offset - pageTop);
      list.scrollToOffset({ offset, animated: false });
    };
    const attempt = () => {
      const list = listRef.current;
      const layout = list && typeof list.getLayout === 'function' ? list.getLayout(page - 1) : undefined;
      // An unmeasured page reports an estimated height, which would put the line in the wrong place.
      if (!list || !layout || layout.height <= 0 || layout.isHeightMeasured === false) {
        if ((tries += 1) < MAX_TRIES) timer = setTimeout(attempt, RETRY_MS);
        return;
      }
      scrolled.current = true;
      scrollToLine(list, layout);
      // Cancelled (by the cleanup) when the Learner drags, which releases the hold.
      timer = setTimeout(() => {
        const settled = list.getLayout(page - 1);
        scrollToLine(list, settled && settled.height > 0 ? settled : layout);
        // Near the end of the list the view clamps our jumps short of the line: wherever it rested
        // by now is ours too, and from here any move away from our marks is the Learner's.
        if (lastAt.current !== null) issued.current.push(lastAt.current);
        live.current.arrived = true;
      }, SETTLE_MS);
    };
    attempt();
    return () => clearTimeout(timer);
  }, [held, lineIndex, fraction, page, listRef]);

  // A scroll with no drag (a mouse wheel, trackpad, scrollbar or keyboard on the web; VoiceOver) is the
  // Learner's too. Once the list has been seen where the opening put it (the page top, or the ayah's
  // line), any move away from those lets go, so the landing and settle never pull them back.
  useEffect(() => {
    live.current = { ...live.current, held, page };
  }, [held, page]);
  const noteOffset = useCallback(
    (offset: number) => {
      const { held: holding, page: p, arrived } = live.current;
      const list = listRef.current;
      const layout = holding && list && typeof list.getLayout === 'function' ? list.getLayout(p - 1) : undefined;
      if (!list || !layout || layout.height <= 0) return;
      // Measured from the page's top, which moves with it when pages above it are measured.
      const pageTop = (list.getFirstItemOffset?.() ?? 0) + layout.y;
      const at = offset - pageTop;
      if (!arrived) lastAt.current = at;
      // FlashList's initial scroll (under the header as it was at open, or as it is now), then our own jumps.
      const ours = [-openedViewTop.current, -viewTopRef.current, ...issued.current];
      const near = ours.some((mark) => Math.abs(at - mark) <= MOVED_SLACK || (mark < 0 && offset <= 0 && pageTop + mark <= 0));
      // Before the list arrives (FlashList still placing its first page) its offsets are not the Learner's.
      if (near) live.current.arrived = true;
      else if (arrived) setHeld(false);
    },
    [listRef],
  );

  return { chapter: held ? chapter : null, verse: held ? verse : null, release, noteOffset };
}
