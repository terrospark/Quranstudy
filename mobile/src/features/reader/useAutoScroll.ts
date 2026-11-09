import { useCallback, useEffect, useRef } from 'react';
import type { FlashListRef } from '@shopify/flash-list';
import { usePlayer } from '../../audio/player';
import { useA11y } from '../../ui/a11y';

/** After the user drags, the list stops following the recitation for this long. */
export const FOLLOW_PAUSE_MS = 4000;

/** Where a target ayah lands: 30% down the list, below `viewOffset` (the overlaid header). */
export const VIEW_POSITION = 0.3;

/**
 * Keeps the playing ayah of `chapter` at 30% from the top of the list, unless the user
 * dragged the list within the last 4 s, `viewOffset` (the overlaid header's height) below
 * where it would sit otherwise. Give the FlashList the returned `list` ref and handlers;
 * `scrollTo` places any ayah the same way.
 */
export function useAutoScroll<T>(
  chapter: number,
  keys: readonly string[] | undefined,
  viewOffset = 0,
) {
  const list = useRef<FlashListRef<T>>(null);
  const { reduceMotion } = useA11y();
  const verseKey = usePlayer((s) => (s.chapter === chapter ? s.verseKey : null));
  const lastDrag = useRef(-Infinity);
  const offset = useRef(viewOffset);
  useEffect(() => {
    offset.current = viewOffset;
  }, [viewOffset]);

  const scrollTo = useCallback(
    (index: number, animated: boolean) => {
      // FlashList v2 adds viewOffset to the scroll offset (FlatList subtracted it), so the
      // header's height goes in negative to push the ayah down below the header.
      list.current?.scrollToIndex({ index, viewPosition: VIEW_POSITION, viewOffset: -offset.current, animated });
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

  return { list, onScrollBeginDrag, scrollTo };
}
