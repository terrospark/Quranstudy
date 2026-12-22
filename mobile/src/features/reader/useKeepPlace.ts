import { useCallback, useEffect, useRef, type RefObject } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import type { FlashListRef } from '@shopify/flash-list';

/** At or above this offset the list is at its top, and stays there. */
const AT_TOP = 8;
/** An ayah with less than this left below the header has been read past: the next one is the place. */
const SLIVER = 24;
/** A list this much wider or narrower than at its last report has been laid out for another width. */
const RELAID = 40;

interface Options<T> {
  listRef: RefObject<FlashListRef<T> | null>;
  keys: readonly string[] | undefined;
  /** The width the text is laid out in; when it changes, the place is found again. */
  width: number;
  /** Where the text starts, below the header. */
  top: number;
  /** The ayah the list opened at by itself, if it was not the first. */
  openedAt: string | null;
  /** The list is the surface on screen. */
  active: boolean;
  /** Called just before the list is moved. */
  onMove?: () => void;
}

/**
 * Keeps the reader's ayah at the top when the width changes (the phone is turned, an iPad window is
 * resized): every ayah above it is then a different height, so the same offset is another place.
 *
 * The ayah is noted from the list's own layout as it scrolls, so it is known before the new layout
 * arrives. It is the first one with text below the header, not the first the list calls visible:
 * that one can be wholly behind the header, and each turn would slip back by an ayah.
 *
 * Give the list's scroll events to the returned function.
 */
export function useKeepPlace<T>({ listRef, keys, width, top, openedAt, active, onMove }: Options<T>) {
  /** The ayah at the top; null at the very top of the surah; undefined until the list has scrolled. */
  const place = useRef<string | null | undefined>(undefined);
  /** The list's width at its last report, to tell a report that already belongs to a new layout. */
  const listWidth = useRef<number | null>(null);
  /** Counts moves; while one is under way the list's reports are not the reader's place. */
  const moveId = useRef(0);
  const moving = useRef(false);

  // Another surah, another opening place or another surface: the old place means nothing there.
  const first = keys?.[0];
  useEffect(() => {
    place.current = undefined;
    listWidth.current = null;
    moveId.current++;
    moving.current = false;
  }, [first, openedAt, active]);

  const latest = useRef({ keys, top, openedAt, active, onMove });
  useEffect(() => {
    latest.current = { keys, top, openedAt, active, onMove };
  });

  const lastWidth = useRef(width);
  useEffect(() => {
    if (lastWidth.current === width) return;
    lastWidth.current = width;
    listWidth.current = null;
    const now = latest.current;
    const ref = listRef.current;
    const key = place.current === undefined ? now.openedAt : place.current;
    if (!ref || !now.active || !now.keys || !key) return;
    const index = now.keys.indexOf(key);
    if (index < 0) return;
    now.onMove?.();
    const id = ++moveId.current;
    moving.current = true;
    // Negative: FlashList adds viewOffset to the offset, and the ayah belongs below the header.
    const done = ref.scrollToIndex({ index, viewPosition: 0, viewOffset: -now.top, animated: false });
    void Promise.resolve(done).then(() => {
      if (moveId.current === id) moving.current = false;
    });
  }, [width, listRef]);

  return useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const ref = listRef.current;
      const { keys: all, top: line } = latest.current;
      if (moving.current || !ref || !all) return;
      const { contentOffset, layoutMeasurement } = e.nativeEvent;
      const w = layoutMeasurement?.width;
      if (w) {
        if (listWidth.current !== null && Math.abs(w - listWidth.current) > RELAID) return;
        listWidth.current = w;
      }
      const y = contentOffset?.y ?? 0;
      if (y <= AT_TOP) {
        place.current = null;
        return;
      }
      // Ayat are laid out in order, so the first one ending below the line is found by halving.
      const offset = (ref.getFirstItemOffset?.() ?? 0) - y;
      let low = 0;
      let high = all.length - 1;
      while (low < high) {
        const middle = (low + high) >> 1;
        const box = ref.getLayout?.(middle);
        if (!box) return;
        if (box.y + box.height + offset > line + SLIVER) high = middle;
        else low = middle + 1;
      }
      place.current = all[low] ?? null;
    },
    [listRef],
  );
}
