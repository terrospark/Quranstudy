import { useCallback, useRef, useState } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

/** How far the reader drags in one direction before the bar changes. */
export const COLLAPSE_DISTANCE = 24;
/** At or above this offset (the top of the surah) the bar is always shown. */
const TOP_EDGE = 8;

type ScrollEvent = NativeSyntheticEvent<NativeScrollEvent>;

/**
 * Collapses a bar while the reader scrolls the text down and brings it back on the way up, at
 * the top, or on `expand()`. Only the reader's own scrolling counts (a drag and its momentum): the
 * list following the recitation scrolls by itself and must not hide the bar. Give the list the
 * returned handlers.
 */
export function useCollapsingBar() {
  const [collapsed, setCollapsed] = useState(false);
  const touching = useRef(false);
  const last = useRef<number | null>(null);
  const travelled = useRef(0);

  const onScrollBeginDrag = useCallback(() => {
    touching.current = true;
    last.current = null;
    travelled.current = 0;
  }, []);

  const onScrollEndDrag = useCallback((e: ScrollEvent) => {
    // No fling: nothing follows the release. With one, momentum carries on until it stops.
    if (!e.nativeEvent.velocity?.y) touching.current = false;
  }, []);

  const onMomentumScrollEnd = useCallback(() => {
    touching.current = false;
  }, []);

  const onScroll = useCallback((e: ScrollEvent) => {
    if (!touching.current) return;
    const y = e.nativeEvent.contentOffset.y;
    const before = last.current;
    last.current = y;
    if (y <= TOP_EDGE) {
      travelled.current = 0;
      setCollapsed(false);
      return;
    }
    if (before === null) return;
    const dy = y - before;
    if (Math.sign(dy) !== Math.sign(travelled.current)) travelled.current = 0;
    travelled.current += dy;
    if (travelled.current > COLLAPSE_DISTANCE) setCollapsed(true);
    else if (travelled.current < -COLLAPSE_DISTANCE) setCollapsed(false);
  }, []);

  const expand = useCallback(() => setCollapsed(false), []);

  return { collapsed, expand, onScroll, onScrollBeginDrag, onScrollEndDrag, onMomentumScrollEnd };
}
