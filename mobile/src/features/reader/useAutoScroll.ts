import { useCallback, useEffect, useRef, type RefObject } from 'react';
import type { FlatList } from 'react-native';
import { usePlayer } from '../../audio/player';
import { useA11y } from '../../ui/a11y';

/** After the user drags, the list stops following the recitation for this long. */
export const FOLLOW_PAUSE_MS = 4000;
const MAX_RETRIES = 3;

/**
 * Keeps the playing ayah of `chapter` at 30% from the top of the list, unless the user
 * dragged the list within the last 4 s. Spread the returned handlers onto the FlatList.
 */
export function useAutoScroll<T>(list: RefObject<FlatList<T> | null>, chapter: number, keys: readonly string[] | undefined) {
  const { reduceMotion } = useA11y();
  const verseKey = usePlayer((s) => (s.chapter === chapter ? s.verseKey : null));
  const lastDrag = useRef(-Infinity);
  const retries = useRef(0);

  useEffect(() => {
    if (!verseKey || !keys) return;
    if (Date.now() - lastDrag.current < FOLLOW_PAUSE_MS) return;
    const index = keys.indexOf(verseKey);
    if (index < 0) return;
    retries.current = 0;
    list.current?.scrollToIndex({ index, viewPosition: 0.3, animated: !reduceMotion });
  }, [verseKey, keys, list, reduceMotion]);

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
      setTimeout(() => list.current?.scrollToIndex({ index: info.index, viewPosition: 0.3, animated: false }), 50);
    },
    [list],
  );

  return { onScrollBeginDrag, onScrollToIndexFailed };
}
