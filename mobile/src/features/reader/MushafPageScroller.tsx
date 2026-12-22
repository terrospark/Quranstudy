import { createContext, useCallback, useContext, useLayoutEffect, useRef, type ComponentRef, type PropsWithChildren } from 'react';
import { Platform, ScrollView, StyleSheet, type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useA11y } from '../../ui/a11y';

/** What a printed page scrolls in on a phone held sideways. */
export interface SidewaysArea {
  /** Height of the glass; the page runs under the controls, which float over it. */
  height: number;
  /** Room kept above the page for the header, and below it for the dock. */
  headerRoom: number;
  dockRoom: number;
  /** The safe edges the page runs between once the controls are put away. */
  safeTop: number;
  safeBottom: number;
  chromeHidden: boolean;
  /** The Learner moved the page by hand. */
  onDrag: () => void;
}

const SidewaysAreaContext = createContext<SidewaysArea | null>(null);
export const SidewaysAreaProvider = SidewaysAreaContext.Provider;

/** Where the top of the page rests: under the header, or at the safe top once the header is away. */
export function pageRest(area: Pick<SidewaysArea, 'chromeHidden' | 'headerRoom' | 'safeTop'>): number {
  return area.chromeHidden ? Math.max(0, area.headerRoom - area.safeTop) : 0;
}

/**
 * The scroll view every printed page sits in. It is always there, so turning the phone never
 * remounts the page, but it only scrolls when there is a `SidewaysArea`: upright, and on a tablet,
 * its content is exactly the page's own box and it takes no touches.
 *
 * It reads the area from context, not props, so showing or hiding the controls moves the page
 * without drawing its words again.
 */
export function MushafPageScroller({ testID, contentStyle, children }: PropsWithChildren<{ testID: string; contentStyle: StyleProp<ViewStyle> }>) {
  const area = useContext(SidewaysAreaContext);
  const { reduceMotion } = useA11y();
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const y = useRef(0);
  // Where the app last put the page. Asked for again when the content changes height (the words
  // arriving after the skeleton), and forgotten once the Learner moves the page.
  const wanted = useRef<number | null>(null);
  const restedAt = useRef<number | null>(null);

  const scrollTo = useCallback((to: number, animated: boolean) => {
    wanted.current = to;
    y.current = to;
    ref.current?.scrollTo({ x: 0, y: to, animated });
  }, []);

  const rest = area ? pageRest(area) : null;
  useLayoutEffect(() => {
    const before = restedAt.current;
    restedAt.current = rest;
    if (rest === null) {
      // Upright again: the page fills the glass from its top.
      if (before !== null) scrollTo(0, false);
      wanted.current = null;
      return;
    }
    if (before === null) scrollTo(rest, false);
    // The controls came or went: a page still at its top stays at its top; further down it stays put.
    else if (before !== rest && y.current <= Math.max(before, rest) + 1) scrollTo(rest, !reduceMotion);
  }, [rest, reduceMotion, scrollTo]);

  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    y.current = event.nativeEvent.contentOffset.y;
  }, []);
  const onDrag = area?.onDrag;
  const dragged = useCallback(() => {
    wanted.current = null;
    onDrag?.();
  }, [onDrag]);
  const onContentSizeChange = useCallback(() => {
    if (wanted.current !== null) ref.current?.scrollTo({ x: 0, y: wanted.current, animated: false });
  }, []);

  const scrolls = area !== null;
  return (
    <ScrollView
      ref={ref}
      testID={testID}
      // On the web a disabled scroll view refuses every touch, sideways swipes between pages
      // included; there it is held still by its style instead.
      scrollEnabled={Platform.OS === 'web' ? true : scrolls}
      style={[styles.fill, Platform.OS === 'web' && !scrolls && styles.still]}
      contentContainerStyle={[!scrolls && styles.fill, contentStyle]}
      // The page keeps clear of the safe areas itself.
      contentInsetAdjustmentBehavior="never"
      automaticallyAdjustContentInsets={false}
      automaticallyAdjustsScrollIndicatorInsets={false}
      showsVerticalScrollIndicator={scrolls}
      bounces={false}
      overScrollMode="never"
      directionalLockEnabled
      scrollsToTop={false}
      scrollEventThrottle={32}
      onScroll={scrolls ? onScroll : undefined}
      onScrollBeginDrag={scrolls ? dragged : undefined}
      onScrollEndDrag={scrolls ? dragged : undefined}
      onContentSizeChange={scrolls ? onContentSizeChange : undefined}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  still: { overflow: 'hidden' },
});
