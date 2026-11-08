import { useCallback, useEffect, useRef } from 'react';
import type { FlatList } from 'react-native';
import { usePlayer } from '../../audio/player';
import { useA11y } from '../../ui/a11y';

/** After the user drags, the list stops following the recitation for this long. */
export const FOLLOW_PAUSE_MS = 4000;
const MAX_RETRIES = 3;

/** Where a target ayah lands: 30% down the list, below `viewOffset` (the overlaid header). */
export const VIEW_POSITION = 0.3;

/**
 * Keeps the playing ayah of `chapter` at 30% from the top of the list, unless the user
 * dragged the list within the last 4 s. Give the FlatList the returned `list` ref and
 * handlers; `scrollTo` places any ayah the same way (used for the initial ayah).
 */
export function useAutoScroll<T>(
  chapter: number,
  keys: readonly string[] | undefined,
  viewOffset = 0,
) {
  const list = useRef<FlatList<T>>(null);
  const { reduceMotion } = useA11y();
  const verseKey = usePlayer((s) => (s.chapter === chapter ? s.verseKey : null));
  const lastDrag = useRef(-Infinity);
  const retries = useRef(0);
  const offset = useRef(viewOffset);
  useEffect(() => {
    offset.current = viewOffset;
  }, [viewOffset]);

  const scrollTo = useCallback(
    (index: number, animated: boolean) => {
      retries.current = 0;
      list.current?.scrollToIndex({ index, viewPosition: VIEW_POSITION, viewOffset: offset.current, animated });
    },
    [],
  );

  useEffect(() => {
    if (!verseKey || !keys) return;
    if (Date.now() - lastDrag.current < FOLLOW_PAUSE_MS) return;
    const index = keys.indexOf(verseKey);
    if (index < 0) return;
    scrollTo(index, !reduceMotion);
  }, [verseKey, keys, scrollTo, reduceMotion]);

  const onScrollBeginDrag = useCallback(() => {
    lastDrag.current = Date.now();
  }, []);

  /** Rows far off screen are not measured yet: jump near them, then retry. */
  const onScrollToIndexFailed = useCallback(
    (info: { index: number; averageItemLength: number }) => {
      const target = list.current;
      if (!target || retries.current >= MAX_RETRIES) return;
      retries.current += 1;
      target.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
      setTimeout(
        () => list.current?.scrollToIndex({ index: info.index, viewPosition: VIEW_POSITION, viewOffset: offset.current, animated: false }),
        50,
      );
    },
    [],
  );

  return { list, onScrollBeginDrag, onScrollToIndexFailed, scrollTo };
}
