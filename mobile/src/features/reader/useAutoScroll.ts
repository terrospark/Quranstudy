import { useCallback, useEffect, useRef } from 'react';
import { type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import type { FlashListRef } from '@shopify/flash-list';
import { usePlayer } from '../../audio/player';
import { useA11y } from '../../ui/a11y';
import { useFollowPause } from './followPause';
import { grewAround } from './studyStart';
import { ayahInView, ayahLead, ayahOutOfBand, setWordFollower, wordScrollDelta, type Band } from './follow';
import { useContentDimensions } from '../../ui/primitives/contentWidth';

/** Longest a scroll to an ayah is expected to take; word reports wait for it, never longer than this. */
const AYAH_SCROLL_MS = 1000;

/**
 * Keeps the recitation readable in the band of screen between the header (`viewOffset` tall) and
 * the bottom controls (`bottomInset` tall), unless the user scrolled the list within the last 4 s.
 *
 * - A new ayah that already starts in the upper 60% of the band leaves the text still; otherwise it
 *   moves to the reading line, 15% down the band, whatever its height.
 * - Inside an ayah the text holds still while the recited row is in the upper 60% of the band,
 *   then moves once to bring that row back to the reading line. A long ayah is therefore read
 *   page by page and its recited row is never under the chrome.
 * - Pressing Play brings the playing ayah back at once, even straight after a drag. Once the pause
 *   after a drag runs out, the next recited word brings it back if it has left the screen.
 * - While the list travels to an ayah, the words it passes do not steer it.
 *
 * Give the FlashList the returned `list` ref and handlers; `scrollTo` places any ayah the same way.
 */
export function useAutoScroll<T>(
  chapter: number,
  keys: readonly string[] | undefined,
  viewOffset = 0,
  bottomInset = 0,
  indexForKey?: (key: string) => number,
  /** The index the list opens at by itself (its initialScrollIndex), if any. */
  startIndex = -1,
) {
  const list = useRef<FlashListRef<T>>(null);
  const { reduceMotion } = useA11y();
  const { height } = useContentDimensions();
  const verseKey = usePlayer((s) => (s.chapter === chapter ? s.verseKey : null));
  const playing = usePlayer((s) => s.chapter === chapter && s.playing);
  const pause = useFollowPause();
  /** True from the user's drag until its fling settles; programmatic scrolls clear it. */
  const userScrolling = useRef(false);
  /** Until when a scroll to an ayah is in flight (0 when none). */
  const movingUntil = useRef(0);
  const moveId = useRef(0);
  const scrollY = useRef(0);
  const band = useRef<Band>({ top: viewOffset, bottom: height - bottomInset });
  const motion = useRef(reduceMotion);
  useEffect(() => {
    band.current = { top: viewOffset, bottom: height - bottomInset };
    motion.current = reduceMotion;
  }, [viewOffset, bottomInset, height, reduceMotion]);

  const moving = () => Date.now() < movingUntil.current;

  const scrollTo = useCallback((index: number, animated: boolean) => {
    const ref = list.current;
    if (!ref) return;
    // FlashList v2 adds viewOffset to the scroll offset (FlatList subtracted it), so the distance
    // from the top of the screen goes in negative to push the ayah down to the reading line.
    const b = band.current;
    userScrolling.current = false;
    const id = ++moveId.current;
    movingUntil.current = Date.now() + AYAH_SCROLL_MS;
    const done = ref.scrollToIndex({ index, viewPosition: 0, viewOffset: -(b.top + ayahLead(b)), animated });
    void Promise.resolve(done).then(() => {
      if (moveId.current === id) movingUntil.current = 0;
    });
  }, []);

  /** Where the ayah's tile is in the window, if the list has a layout for it. */
  const placeOf = useCallback((index: number): { top: number; height: number } | null => {
    const ref = list.current;
    const layout = ref?.getLayout?.(index);
    if (!ref || !layout) return null;
    return { top: layout.y + (ref.getFirstItemOffset?.() ?? 0) - scrollY.current, height: layout.height };
  }, []);

  const prev = useRef<{ verseKey: string | null; keys: readonly string[] | undefined; playing: boolean }>({
    verseKey: null,
    keys: undefined,
    playing: false,
  });
  /** False until the first ayah has been placed after the verses arrived. */
  const opened = useRef(false);
  useEffect(() => {
    const last = prev.current;
    prev.current = { verseKey, keys, playing };
    const started = playing && !last.playing;
    // Play is the reader asking to follow again, even straight after scrolling away.
    if (started) pause.clear();
    if (!started && verseKey === last.verseKey && keys === last.keys) return;
    if (!verseKey || !keys || pause.paused()) return;
    // The rest of a long surah arrived below the ayat already listed: leave the reader where they are.
    if (!started && verseKey === last.verseKey && grewAround(last.keys, keys, verseKey)) return;
    const index = indexForKey ? indexForKey(verseKey) : keys.indexOf(verseKey);
    if (index < 0) return;
    // The list is already opening at this ayah. A second scroll while it measures its rows leaves
    // them laid out on stale offsets (tiles drawn over one another), so wait for it to settle.
    if (!opened.current) {
      opened.current = true;
      if (index === startIndex) {
        movingUntil.current = Date.now() + AYAH_SCROLL_MS;
        return;
      }
    }
    const place = placeOf(index);
    if (place && ayahInView(place.top, band.current)) return;
    scrollTo(index, !motion.current);
  }, [verseKey, keys, playing, scrollTo, placeOf, indexForKey, startIndex, pause]);

  // After the pause, the next word brings the playing ayah back if it has left the screen. (A word
  // on screen reports itself below; one scrolled out of the list cannot.) Subscribed outside React
  // so a word tick does not re-render the screen; the ayah effect handles a new ayah.
  useEffect(
    () =>
      usePlayer.subscribe((s, before) => {
        if (s.word === before.word || s.word === null || s.chapter !== chapter || !s.verseKey) return;
        if (!keys || pause.paused() || moving()) return;
        const index = indexForKey ? indexForKey(s.verseKey) : keys.indexOf(s.verseKey);
        if (index < 0) return;
        const place = placeOf(index);
        if (place && ayahOutOfBand(place.top, place.height, band.current)) scrollTo(index, !motion.current);
      }),
    [chapter, keys, indexForKey, placeOf, scrollTo, pause],
  );

  // The recited word reports where it is on screen; move the text only when it needs it.
  useEffect(() => {
    setWordFollower((row) => {
      if (pause.paused() || moving()) return;
      const delta = wordScrollDelta(row, band.current);
      if (delta === null) return;
      userScrolling.current = false;
      list.current?.scrollToOffset({ offset: Math.max(0, scrollY.current + delta), animated: !motion.current });
    });
    return () => setWordFollower(null);
  }, [pause]);

  const onScrollBeginDrag = useCallback(() => {
    pause.note();
    userScrolling.current = true;
  }, [pause]);

  // The pause runs from when the reader lets go, and again from when their fling comes to rest.
  const onScrollEndDrag = useCallback(() => {
    if (userScrolling.current) pause.note();
  }, [pause]);

  const onMomentumScrollEnd = useCallback(() => {
    if (!userScrolling.current) return;
    pause.note();
    userScrolling.current = false;
  }, [pause]);

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollY.current = e.nativeEvent.contentOffset.y;
    if (userScrolling.current) pause.note();
  }, [pause]);

  const resumeFollow = useCallback(() => {
    const key = usePlayer.getState().verseKey;
    if (!key || !keys) return;
    pause.clear();
    const index = indexForKey ? indexForKey(key) : keys.indexOf(key);
    if (index >= 0) scrollTo(index, !motion.current);
  }, [keys, indexForKey, scrollTo, pause]);

  return { list, onScrollBeginDrag, onScrollEndDrag, onMomentumScrollEnd, onScroll, scrollTo, resumeFollow };
}
