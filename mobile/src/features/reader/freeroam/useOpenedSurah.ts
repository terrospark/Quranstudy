import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useVersesByPage } from '../../../api/queries';
import { mushafEdition } from '../mushafEditions';
import { groupMushafPages } from '../mushafPages';
import type { Script } from '../readerSettings';
import { lineFraction, type RecitedFollowList } from './useRecitedAyah';

interface Options {
  /** The surah the reader was opened on. */
  chapter: number;
  /** The page that surah starts on, where the list opens. */
  page: number;
  /** False when the reader was opened at an ayah or a page, which already say where to be. */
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

/**
 * A surah picked from the surah list opens on the page where it starts, and most surahs start part
 * way down a page, under the end of the one before. This scrolls down to the surah's first line and
 * holds the opened surah as the surah in view, until the Learner scrolls or the page moves on.
 */
export function useOpenedSurah({ chapter, page, enabled, script, listRef, viewTop, currentPage }: Options): {
  chapter: number | null;
  release: () => void;
} {
  const [held, setHeld] = useState(enabled);
  const release = useCallback(() => setHeld(false), []);
  // The page moved on: let go for good (set while rendering, so no frame shows the stale surah).
  if (held && currentPage !== page) setHeld(false);

  const { data } = useVersesByPage(page, undefined, mushafEdition(script));
  const lines = useMemo(
    () => groupMushafPages(data ?? [], script).find((entry) => entry.pageNumber === page)?.lines ?? [],
    [data, script, page],
  );
  const scrolled = useRef(false);
  useEffect(() => {
    if (!held || scrolled.current || lines.length === 0) return;
    const lineIndex = lines.findIndex((line) => line.verseKeys.includes(`${chapter}:1`));
    if (lineIndex <= 0) return; // it starts the page, which is where the list already is
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const attempt = () => {
      const list = listRef.current;
      const layout = list && typeof list.getLayout === 'function' ? list.getLayout(page - 1) : undefined;
      if (!list || !layout || layout.height <= 0) {
        if ((tries += 1) < MAX_TRIES) timer = setTimeout(attempt, RETRY_MS);
        return;
      }
      scrolled.current = true;
      const top = (list.getFirstItemOffset?.() ?? 0) + layout.y + lineFraction(lineIndex, lines.length) * layout.height;
      list.scrollToOffset({ offset: Math.max(0, top - viewTop), animated: false });
    };
    attempt();
    return () => clearTimeout(timer);
  }, [held, lines, chapter, page, listRef, viewTop]);

  return { chapter: held ? chapter : null, release };
}
