import { useCallback, useEffect, useRef } from 'react';
import { useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import type { FlashListRef } from '@shopify/flash-list';
import { usePlayer } from '../../audio/player';
import { useA11y } from '../../ui/a11y';
import { ayahLead, setWordFollower, wordScrollDelta, type Band } from './follow';

/** After the user drags, the list stops following the recitation for this long. */
export const FOLLOW_PAUSE_MS = 4000;

/**
 * Keeps the recitation readable in the band of screen between the header (`viewOffset` tall) and
 * the bottom controls (`bottomInset` tall), unless the user dragged the list within the last 4 s.
 *
 * - A new ayah starts on the reading line, 15% down the band, whatever its height.
 * - Inside an ayah the text holds still while the recited row is in the upper 60% of the band,
 *   then moves once to bring that row back to the reading line. A long ayah is therefore read
 *   page by page and its recited row is never under the chrome.
 *
 * Give the FlashList the returned `list` ref and handlers; `scrollTo` places any ayah the same way.
 */
export function useAutoScroll<T>(
  chapter: number,
  keys: readonly string[] | undefined,
  viewOffset = 0,
  bottomInset = 0,
) {
  const list = useRef<FlashListRef<T>>(null);
  const { reduceMotion } = useA11y();
  const { height } = useWindowDimensions();
  const verseKey = usePlayer((s) => (s.chapter === chapter ? s.verseKey : null));
  const lastDrag = useRef(-Infinity);
  const scrollY = useRef(0);
  const band = useRef<Band>({ top: viewOffset, bottom: height - bottomInset });
  const motion = useRef(reduceMotion);
  useEffect(() => {
    band.current = { top: viewOffset, bottom: height - bottomInset };
    motion.current = reduceMotion;
  }, [viewOffset, bottomInset, height, reduceMotion]);

  const scrollTo = useCallback((index: number, animated: boolean) => {
    // FlashList v2 adds viewOffset to the scroll offset (FlatList subtracted it), so the distance
    // from the top of the screen goes in negative to push the ayah down to the reading line.
    const b = band.current;
    list.current?.scrollToIndex({ index, viewPosition: 0, viewOffset: -(b.top + ayahLead(b)), animated });
  }, []);

  useEffect(() => {
    if (!verseKey || !keys) return;
    if (Date.now() - lastDrag.current < FOLLOW_PAUSE_MS) return;
    const index = keys.indexOf(verseKey);
    if (index < 0) return;
    scrollTo(index, !reduceMotion);
  }, [verseKey, keys, scrollTo, reduceMotion]);

  // The recited word reports where it is on screen; move the text only when it needs it.
  useEffect(() => {
    setWordFollower((row) => {
      if (Date.now() - lastDrag.current < FOLLOW_PAUSE_MS) return;
      const delta = wordScrollDelta(row, band.current);
      if (delta === null) return;
      list.current?.scrollToOffset({ offset: Math.max(0, scrollY.current + delta), animated: !motion.current });
    });
    return () => setWordFollower(null);
  }, []);

  const onScrollBeginDrag = useCallback(() => {
    lastDrag.current = Date.now();
  }, []);

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollY.current = e.nativeEvent.contentOffset.y;
  }, []);

  return { list, onScrollBeginDrag, onScroll, scrollTo };
}
