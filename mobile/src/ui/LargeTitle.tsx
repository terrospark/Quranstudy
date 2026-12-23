import { useCallback, useRef, useState, type ReactElement, type ReactNode, type RefObject } from 'react';
import {
  KeyboardAvoidingView, Platform, Pressable, type ScrollViewInstance, StyleSheet, View, type RefreshControlProps, type ViewProps } from 'react-native';
import { AccessibleText as Text } from './AccessibleText';
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FADE_MS } from '../theme/motion';
import { useJariya } from '../theme/theme';
import { Glass } from './Glass';
import { IDLE_TRACK, setTabBarCollapsed, trackDrag, trackEnd, trackScroll } from './tabs/tabBarCollapse';
import { RippleLoader } from './ripple/RippleLoader';
import { MAX_FONT_SCALE } from '../theme/type';
import { size } from '../theme/scale';

const COLLAPSE_Y = 52;
const BAR_HEIGHT = 44;

/**
 * Scrolls to an offset in the adjusted space `onScroll` reports (0 = title at rest).
 * iOS rests at -inset, so the system inset is taken back off; Android is unchanged.
 */
export function restoreOffset(
  ref: RefObject<ScrollViewInstance | null>,
  y: number,
  insetTop: number,
  animated = false,
) {
  ref.current?.scrollTo({ y: y - (Platform.OS === 'ios' ? insetTop : 0), animated });
}

/** What a scrolling list needs to behave as this screen's page: hand it to `Animated.FlatList`. */
export interface LargeTitleScrollProps {
  testID: string;
  keyboardShouldPersistTaps?: 'always' | 'never' | 'handled';
  contentInsetAdjustmentBehavior: 'automatic';
  onScroll: ReturnType<typeof useAnimatedScrollHandler>;
  scrollEventThrottle: number;
  refreshControl?: ReactElement<RefreshControlProps>;
  contentContainerStyle: { paddingTop: number; paddingBottom: number };
}

interface Props {
  title: string;
  /** Replaces the large title text (the collapsed bar still shows `title`). */
  header?: ReactNode;
  /** Drawn behind the scroll content, e.g. a sky tint. */
  background?: ReactNode;
  right?: ReactNode;
  /** A row above the large title, e.g. a Back button on a pushed screen. */
  top?: ReactNode;
  /**
   * Written on the UI thread with the offset in the adjusted space (0 = title at rest),
   * so a screen can read where it is without a JS hop per frame.
   */
  scrollY?: SharedValue<number>;
  refreshControl?: ReactElement<RefreshControlProps>;
  /** Shows a RippleLoader at the top while true (pair with rippleRefreshControl). */
  refreshing?: boolean;
  /** Extra space under the content, e.g. to clear the tab bar. */
  bottomInset?: number;
  /** On a tab's own page: scrolling it folds Android's floating tab bar and brings it back. */
  foldsTabBar?: boolean;
  /** Shown under the title; stays pinned under the collapsed bar once the title scrolls away. */
  pinned?: ReactNode;
  /** Gives the caller the scroll view, e.g. to restore an offset. */
  scrollRef?: RefObject<ScrollViewInstance | null>;
  /** Passed to the scroll view: 'handled' lets a tap on a row land while a search keyboard is up. */
  keyboardShouldPersistTaps?: 'always' | 'never' | 'handled';
  /**
   * For a long page: draws the page as this list in place of the scroll view, so rows are made as
   * they come into view. `head` (the back row, the title and anything pinned) goes in the list's
   * header; `scrollProps` go on the list. `children` are not drawn then.
   */
  renderList?: (parts: { head: ReactNode; scrollProps: LargeTitleScrollProps }) => ReactNode;
  /** Centres the title and the children in a column no wider than this (the page's own margins included). */
  maxWidth?: number;
  children?: ReactNode;
}

/**
 * The page's own box. Android 16 draws the app behind the keyboard, so there the page shrinks above
 * it and a text box low on the page can still be scrolled to. iPhone and web keep the plain view.
 */
function Root(props: ViewProps) {
  return Platform.OS === 'android' ? <KeyboardAvoidingView {...props} behavior="padding" /> : <View {...props} />;
}

export function LargeTitle({
  title,
  header,
  background,
  right,
  top,
  scrollY,
  refreshControl,
  refreshing = false,
  bottomInset = 0,
  foldsTabBar = false,
  pinned,
  scrollRef,
  keyboardShouldPersistTaps,
  renderList,
  maxWidth,
  children,
}: Props) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const ownRef = useRef<ScrollViewInstance>(null);
  const ref = scrollRef ?? ownRef;
  const [collapsed, setCollapsedState] = useState(false);
  const [barMounted, setBarMounted] = useState(false);
  const setCollapsed = useCallback((c: boolean) => {
    setCollapsedState(c);
    if (c) setBarMounted(true);
  }, []);
  // UI-thread copy of `collapsed`: scroll frames cross to JS only when it flips.
  const collapsedUI = useSharedValue(0);

  // iOS adds the safe-area top inset itself (automatic content insets), so offsets start at -inset.
  const systemTop = Platform.OS === 'ios' ? insets.top : 0;
  const folds = foldsTabBar && Platform.OS === 'android';
  const track = useSharedValue(IDLE_TRACK);
  const handleScroll = useAnimatedScrollHandler({
    onBeginDrag: () => {
      if (folds) track.value = trackDrag();
    },
    onEndDrag: (e) => {
      // With a fling, momentum carries on until it stops.
      if (folds && !e.velocity?.y) track.value = trackEnd(track.value);
    },
    onMomentumEnd: () => {
      if (folds) track.value = trackEnd(track.value);
    },
    onScroll: (e) => {
      const y = e.contentOffset.y + systemTop;
      if (scrollY) scrollY.set(y);
      const next = y > COLLAPSE_Y ? 1 : 0;
      if (next !== collapsedUI.value) {
        collapsedUI.value = next;
        scheduleOnRN(setCollapsed, next === 1);
      }
      if (folds) {
        const before = track.value.collapsed;
        const after = trackScroll(track.value, y);
        track.value = after;
        if (after.collapsed !== null && after.collapsed !== before) scheduleOnRN(setTabBarCollapsed, after.collapsed);
      }
    },
  });
  const barStyle = useAnimatedStyle(() => ({
    opacity: withTiming(collapsedUI.value, { duration: FADE_MS }),
  }));
  const toTop = () => restoreOffset(ref, 0, insets.top, true);

  const head = (
    <>
      {top !== undefined && (
        <View
          testID="large-title-top"
          accessibilityElementsHidden={collapsed}
          importantForAccessibility={collapsed ? 'no-hide-descendants' : 'auto'}
          style={styles.top}
        >
          {top}
        </View>
      )}
      <View style={styles.titleRow}>
        {header !== undefined ? (
          <View
            accessibilityElementsHidden={collapsed}
            importantForAccessibility={collapsed ? 'no-hide-descendants' : 'auto'}
            style={[styles.titlePress, { opacity: collapsed ? 0 : 1 }]}
          >
            {header}
          </View>
        ) : (
          <Pressable
            accessibilityRole="header"
            accessibilityElementsHidden={collapsed}
            importantForAccessibility={collapsed ? 'no-hide-descendants' : 'auto'}
            onPress={toTop}
            style={styles.titlePress}
          >
            <Text
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              numberOfLines={2}
              style={[styles.large, { color: j.ink, opacity: collapsed ? 0 : 1 }]}
            >
              {title}
            </Text>
          </Pressable>
        )}
        {right}
      </View>
      {pinned !== undefined && (
        // Hidden once collapsed: the copy under the bar takes over.
        <View style={[styles.pinned, { opacity: collapsed ? 0 : 1 }]} importantForAccessibility={collapsed ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={collapsed}>
          {pinned}
        </View>
      )}
    </>
  );
  const scrollProps: LargeTitleScrollProps = {
    testID: 'large-title-scroll',
    keyboardShouldPersistTaps,
    contentInsetAdjustmentBehavior: 'automatic',
    onScroll: handleScroll,
    scrollEventThrottle: 16,
    refreshControl,
    contentContainerStyle: { paddingTop: insets.top - systemTop + (Platform.OS === 'web' ? 68 : 8), paddingBottom: bottomInset + 24 },
  };

  return (
    <Root collapsable={false} testID="large-title" style={[styles.root, { backgroundColor: j.bg }]}>
      {renderList ? (
        renderList({ head, scrollProps })
      ) : (
        <Animated.ScrollView ref={ref} {...scrollProps}>
          {maxWidth === undefined ? (
            <>
              {head}
              {children}
            </>
          ) : (
            <View style={[styles.page, { maxWidth }]}>
              {head}
              {children}
            </View>
          )}
        </Animated.ScrollView>
      )}
      {/* After the scroll view, so that stays the first child the system tab bar tracks; zIndex keeps it behind. */}
      {background !== undefined && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.background]}>
          {background}
        </View>
      )}
      {refreshing && (
        <View testID="refresh-loader" pointerEvents="none" style={[styles.loader, { top: insets.top + 4 }]}>
          <RippleLoader size={32} />
        </View>
      )}
      {/* Mounted once collapsed, then kept: its opacity follows the scroll on the UI thread. */}
      {barMounted && (
        <Animated.View
          pointerEvents={collapsed ? 'auto' : 'none'}
          accessibilityElementsHidden={!collapsed}
          importantForAccessibility={collapsed ? 'auto' : 'no-hide-descendants'}
          style={[styles.bar, barStyle]}
        >
          <Glass
            kind="chrome"
            strength="bar"
            radius={0}
            testID="collapsed-title"
             style={{ minHeight: insets.top + BAR_HEIGHT, paddingTop: insets.top }}
          >
            <Pressable accessibilityRole="header" onPress={toTop} style={styles.barPress}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={2} style={[styles.small, { color: j.ink }]}>
                {title}
              </Text>
            </Pressable>
          </Glass>
        </Animated.View>
      )}
      {collapsed && pinned !== undefined && (
        <View testID="pinned-collapsed" style={[styles.pinned, styles.pinnedCollapsed, { top: insets.top + BAR_HEIGHT }]}>
          {pinned}
        </View>
      )}
    </Root>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  page: { width: '100%', alignSelf: 'center' },
  background: { zIndex: -1 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
    minHeight: 52,
  },
  top: { paddingHorizontal: 20, alignItems: 'flex-start' },
  titlePress: { flex: 1, justifyContent: 'center' },
  large: { fontFamily: 'Fraunces-SemiBold', fontSize: 34 },
  loader: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  bar: { position: 'absolute', top: 0, left: 0, right: 0 },
  barPress: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  small: { fontFamily: 'Fraunces-SemiBold', fontSize: size.body },
  pinned: { paddingHorizontal: 20, paddingVertical: 8 },
  pinnedCollapsed: { position: 'absolute', left: 0, right: 0 },
});
