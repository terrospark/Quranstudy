import { useEffect, useMemo, useRef } from 'react';
import { AccessibilityInfo, Platform, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import { create } from 'zustand';
import { springs } from '../../theme/motion';
import { useA11y } from '../a11y';
import { useLayout } from '../primitives/useLayout';

/** How far the reader drags in one direction before the bar changes. */
export const COLLAPSE_DISTANCE = 24;
/** At or above this offset the bar is always whole. */
const TOP_EDGE = 8;

/** The collapsed bar's height: the now-playing pill's, so the two sit side by side. */
export const COLLAPSED_BAR_HEIGHT = 56;
/** Space inside the whole bar, either side of its tabs. */
export const BAR_PAD = 8;
const BAR_BORDER = 1;
const MAX_CAPSULE = 76;

/**
 * Android's floating bar, folded to its current tab or whole. The bar, the now-playing pill and the
 * tab screens are not in one tree, so they share this. An iPhone's system bar minimises by itself.
 */
export const useTabBar = create<{ collapsed: boolean }>(() => ({ collapsed: false }));

let screenReader = false;

export function setTabBarCollapsed(next: boolean): void {
  // Someone moving by touch exploration should find every tab where it was.
  const collapsed = next && !screenReader;
  if (useTabBar.getState().collapsed !== collapsed) useTabBar.setState({ collapsed });
}

/** One scroll view's progress towards a change. `collapsed` is null until this drag has settled it. */
export interface ScrollTrack {
  active: boolean;
  y: number | null;
  travelled: number;
  collapsed: boolean | null;
}

export const IDLE_TRACK: ScrollTrack = { active: false, y: null, travelled: 0, collapsed: null };

/** A drag starts. What an earlier one settled is forgotten, as the bar may have changed since. */
export function trackDrag(): ScrollTrack {
  'worklet';
  return { active: true, y: null, travelled: 0, collapsed: null };
}

/**
 * The track after a scroll to `y`: down folds the bar, up or the top brings it back. Away from the
 * top only the reader's own scrolling counts (a drag and its momentum), not the page moving itself.
 */
export function trackScroll(track: ScrollTrack, y: number): ScrollTrack {
  'worklet';
  if (y <= TOP_EDGE) return { active: track.active, y, travelled: 0, collapsed: false };
  if (!track.active) return track;
  if (track.y === null) return { active: true, y, travelled: 0, collapsed: track.collapsed };
  const dy = y - track.y;
  const travelled = dy * track.travelled < 0 ? dy : track.travelled + dy;
  let collapsed = track.collapsed;
  if (travelled > COLLAPSE_DISTANCE) collapsed = true;
  else if (travelled < -COLLAPSE_DISTANCE) collapsed = false;
  return { active: true, y, travelled, collapsed };
}

export function trackEnd(track: ScrollTrack): ScrollTrack {
  'worklet';
  return { active: false, y: track.y, travelled: 0, collapsed: track.collapsed };
}

type ScrollEvent = NativeSyntheticEvent<NativeScrollEvent>;

/** For a tab screen on a plain scroll view: spread these on it. Nothing except on Android. */
export function useTabBarScroll() {
  const track = useRef(IDLE_TRACK);
  return useMemo(() => {
    if (Platform.OS !== 'android') return {};
    return {
      scrollEventThrottle: 16,
      onScrollBeginDrag: () => {
        track.current = trackDrag();
      },
      onScroll: (e: ScrollEvent) => {
        const before = track.current.collapsed;
        track.current = trackScroll(track.current, e.nativeEvent.contentOffset.y);
        const after = track.current.collapsed;
        if (after !== null && after !== before) setTabBarCollapsed(after);
      },
      onScrollEndDrag: (e: ScrollEvent) => {
        // With a fling, momentum carries on until it stops.
        if (!e.nativeEvent.velocity?.y) track.current = trackEnd(track.current);
      },
      onMomentumScrollEnd: () => {
        track.current = trackEnd(track.current);
      },
    };
  }, []);
}

/** The collapsed bar's width: its current tab and a hair around it. */
export function capsuleWidth(barWidth: number, tabs: number): number {
  return Math.min(MAX_CAPSULE, Math.max(COLLAPSED_BAR_HEIGHT, tabWidth(barWidth, tabs) + 2 * BAR_BORDER + 2));
}

export function tabWidth(barWidth: number, tabs: number): number {
  return (barWidth - 2 * BAR_BORDER - 2 * BAR_PAD) / tabs;
}

/** How far the row of tabs slides towards the start so tab `index` sits in the middle of the capsule. */
export function capsuleShift(barWidth: number, tabs: number, index: number): number {
  const inner = capsuleWidth(barWidth, tabs) - 2 * BAR_BORDER;
  return BAR_PAD + (index + 0.5) * tabWidth(barWidth, tabs) - inner / 2;
}

/** Whether the bar folds here at all, whether it is folded, and a 0 to 1 value that follows it. */
export function useTabBarCollapse(): { collapses: boolean; collapsed: boolean; progress: SharedValue<number> } {
  const { isTablet } = useLayout();
  const { reduceMotion } = useA11y();
  const collapses = Platform.OS === 'android' && !isTablet;
  const collapsed = useTabBar((s) => s.collapsed) && collapses;
  const progress = useSharedValue(collapsed ? 1 : 0);
  const settled = useRef(collapsed);
  useEffect(() => {
    if (settled.current === collapsed) return;
    settled.current = collapsed;
    const to = collapsed ? 1 : 0;
    progress.set(reduceMotion ? to : withSpring(to, { ...springs.snappy, overshootClamping: true }));
  }, [collapsed, reduceMotion, progress]);
  return { collapses, collapsed, progress };
}

/** Keeps the bar whole while a screen reader is on. The bar itself calls this. */
export function useWholeBarForScreenReader(): void {
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let live = true;
    const set = (on: boolean) => {
      if (!live) return;
      screenReader = on;
      if (on) setTabBarCollapsed(false);
    };
    void AccessibilityInfo.isScreenReaderEnabled().then(set).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', set);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
}
