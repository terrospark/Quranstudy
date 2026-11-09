import { useRef, useState, type ReactElement, type ReactNode, type RefObject } from 'react';
import {
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type RefreshControlProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTabBar } from '../state/tabBar';
import { useJariya } from '../theme/theme';
import { Glass } from './Glass';
import { RippleLoader } from './ripple/RippleLoader';

const COLLAPSE_Y = 52;
const BAR_HEIGHT = 44;

interface Props {
  title: string;
  /** Replaces the large title text (the collapsed bar still shows `title`). */
  header?: ReactNode;
  /** Drawn behind the scroll content, e.g. a sky tint. */
  background?: ReactNode;
  right?: ReactNode;
  /** A row above the large title, e.g. a Back button on a pushed screen. */
  top?: ReactNode;
  onScroll?: (y: number) => void;
  refreshControl?: ReactElement<RefreshControlProps>;
  /** Shows a RippleLoader at the top while true (pair with rippleRefreshControl). */
  refreshing?: boolean;
  /** Extra space under the content, e.g. to clear the tab bar. */
  bottomInset?: number;
  /** Feed scroll position to the shared tab bar tuck state. Default true. */
  tabBarScroll?: boolean;
  /** Shown under the title; stays pinned under the collapsed bar once the title scrolls away. */
  pinned?: ReactNode;
  /** Gives the caller the scroll view, e.g. to restore an offset. */
  scrollRef?: RefObject<ScrollViewInstance | null>;
  children?: ReactNode;
}

export function LargeTitle({
  title,
  header,
  background,
  right,
  top,
  onScroll,
  refreshControl,
  refreshing = false,
  bottomInset = 0,
  tabBarScroll = true,
  pinned,
  scrollRef,
  children,
}: Props) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const ownRef = useRef<ScrollViewInstance>(null);
  const ref = scrollRef ?? ownRef;
  const [collapsed, setCollapsed] = useState(false);
  const feedTabBar = useTabBar((s) => s.onScroll);

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    setCollapsed(y > COLLAPSE_Y);
    if (tabBarScroll) feedTabBar(y);
    onScroll?.(y);
  };
  const toTop = () => ref.current?.scrollTo({ y: 0, animated: true });

  return (
    <View style={[styles.root, { backgroundColor: j.bg }]}>
      {background !== undefined && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {background}
        </View>
      )}
      <ScrollView
        ref={ref}
        testID="large-title-scroll"
        onScroll={handleScroll}
        scrollEventThrottle={16}
        refreshControl={refreshControl}
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: bottomInset + 24 }}
      >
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
                maxFontSizeMultiplier={1.3}
                numberOfLines={1}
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
        {children}
      </ScrollView>
      {refreshing && (
        <View testID="refresh-loader" pointerEvents="none" style={[styles.loader, { top: insets.top + 4 }]}>
          <RippleLoader size={32} />
        </View>
      )}
      {collapsed && (
        <Glass
          strength="bar"
          radius={0}
          testID="collapsed-title"
          style={[styles.bar, { height: insets.top + BAR_HEIGHT, paddingTop: insets.top }]}
        >
          <Pressable accessibilityRole="header" onPress={toTop} style={styles.barPress}>
            <Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={[styles.small, { color: j.ink }]}>
              {title}
            </Text>
          </Pressable>
        </Glass>
      )}
      {collapsed && pinned !== undefined && (
        <View testID="pinned-collapsed" style={[styles.pinned, styles.pinnedCollapsed, { top: insets.top + BAR_HEIGHT }]}>
          {pinned}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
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
  large: { fontFamily: 'Sora-SemiBold', fontSize: 34 },
  loader: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  bar: { position: 'absolute', top: 0, left: 0, right: 0 },
  barPress: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  small: { fontFamily: 'Sora-SemiBold', fontSize: 17 },
  pinned: { paddingHorizontal: 20, paddingVertical: 8 },
  pinnedCollapsed: { position: 'absolute', left: 0, right: 0 },
});
