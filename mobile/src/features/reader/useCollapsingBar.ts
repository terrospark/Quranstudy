import { useCallback, useEffect, useRef, useState } from 'react';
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
 *
 * With `playing`, the bar also folds away when the recitation starts, so nothing covers the text
 * while it follows along, and returns when the recitation pauses or ends.
 */
export function useCollapsingBar(playing = false, onReveal?: () => void) {
  const [collapsed, setCollapsed] = useState(playing);
  // Playback starting or stopping sets the state once; a reader's tap or scroll then overrides it.
  const [wasPlaying, setWasPlaying] = useState(playing);
  if (wasPlaying !== playing) {
    setWasPlaying(playing);
    setCollapsed(playing);
  }
  const touching = useRef(false);
  const last = useRef<number | null>(null);
  const travelled = useRef(0);
  const onRevealRef = useRef(onReveal);
  useEffect(() => {
    onRevealRef.current = onReveal;
  }, [onReveal]);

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
      onRevealRef.current?.();
      return;
    }
    if (before === null) return;
    const dy = y - before;
    if (Math.sign(dy) !== Math.sign(travelled.current)) travelled.current = 0;
    travelled.current += dy;
    if (travelled.current > COLLAPSE_DISTANCE) {
      setCollapsed(true);
    } else if (travelled.current < -COLLAPSE_DISTANCE) {
      setCollapsed(false);
      onRevealRef.current?.();
    }
  }, []);

  const expand = useCallback(() => {
    setCollapsed(false);
    onRevealRef.current?.();
  }, []);

  return { collapsed, expand, onScroll, onScrollBeginDrag, onScrollEndDrag, onMomentumScrollEnd };
}
