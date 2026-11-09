import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { haptics } from '../haptics';
import { useReaderPosition } from '../state/readerPosition';
import { useTabBar } from '../state/tabBar';
import { FADE_MS, springs } from '../theme/motion';
import { useJariya } from '../theme/theme';
import { useA11y } from './a11y';
import { Glass } from './Glass';

const TABS = {
  today: 'Today',
  read: 'Read',
  memorize: 'Memorize',
  family: 'Family',
} as const;
type TabName = keyof typeof TABS;

const isTab = (name: string): name is TabName => name in TABS;

const BAR_HEIGHT = 64;
const BAR_RADIUS = 28;
const FLOAT = 12;
const CONTINUE_SIZE = 52;
const PILL_WIDTH = 150;
const GAP = 10;

function TabIcon({ name, color }: { name: TabName; color: string }) {
  const p = { stroke: color, strokeWidth: 1.8, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      {name === 'today' && (
        <>
          <Circle cx="12" cy="12" r="4" {...p} />
          <Path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" {...p} />
        </>
      )}
      {name === 'read' && <Path d="M12 6c-2-1.5-5-2-8-1.5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-13C17 4 14 4.5 12 6zM12 6v13" {...p} />}
      {name === 'memorize' && <Path d="M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5" {...p} />}
      {name === 'family' && (
        <>
          <Circle cx="9" cy="8" r="3" {...p} />
          <Path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 5.5a3 3 0 010 5.5M18 14.5c2 .7 3 2.5 3 5.5" {...p} />
        </>
      )}
    </Svg>
  );
}

export function TabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
  continuePath,
}: BottomTabBarProps & { continuePath?: string | null }) {
  const j = useJariya();
  const { width: screenWidth } = useWindowDimensions();
  const { reduceMotion } = useA11y();
  const tucked = useTabBar((s) => s.tucked);
  const expand = useTabBar((s) => s.expand);
  const storedPath = useReaderPosition((s) => s.lastReaderPath);
  const lastReaderPath = continuePath === undefined ? storedPath : continuePath;

  const expandedWidth = screenWidth - 2 * FLOAT;
  const tuckedWidth = PILL_WIDTH + (lastReaderPath ? GAP + CONTINUE_SIZE : 0);
  const progress = useSharedValue(tucked ? 1 : 0);
  const opacity = useSharedValue(1);
  useEffect(() => {
    // The incoming layout fades in while the row width springs; Reduce Motion
    // swaps the width spring for a plain 200 ms opacity fade.
    if (reduceMotion) {
      progress.value = tucked ? 1 : 0;
      opacity.value = 0;
      opacity.value = withTiming(1, { duration: FADE_MS });
    } else {
      progress.value = withSpring(tucked ? 1 : 0, springs.snappy);
      opacity.value = 0;
      opacity.value = withSpring(1, springs.snappy);
    }
  }, [tucked, reduceMotion, progress, opacity]);

  const widthStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    width: expandedWidth + (tuckedWidth - expandedWidth) * progress.value,
  }));

  const routes = state.routes.filter((r) => isTab(r.name));
  const current = state.routes[state.index];

  const select = (key: string, focused: boolean) => {
    const event = emitter.emit({ type: 'tabPress', target: key, canPreventDefault: true });
    if (focused || event.defaultPrevented) return;
    void haptics.select();
    navigateToTab(key);
  };

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { bottom: insets.bottom + FLOAT, alignItems: tucked ? 'flex-start' : 'center' }]}
    >
      <Animated.View style={[styles.row, widthStyle, tucked && { marginLeft: FLOAT }]}>
        {tucked && current && isTab(current.name) ? (
          <>
            <Pressable
              testID="tab-pill"
              accessibilityRole="button"
              accessibilityLabel={`${TABS[current.name]}, show tab bar`}
              onPress={expand}
              style={{ width: PILL_WIDTH }}
            >
              <Glass kind="chrome" strength="bar" radius={26} style={styles.pill}>
                <TabIcon name={current.name} color={j.ink} />
                <Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={[styles.label, { color: j.ink }]}>
                  {TABS[current.name]}
                </Text>
              </Glass>
            </Pressable>
            {lastReaderPath ? (
              <Pressable
                testID="continue-button"
                accessibilityRole="button"
                accessibilityLabel="Continue reading"
                onPress={() => router.push(lastReaderPath as never)}
                style={{ marginLeft: GAP }}
              >
                <Glass kind="chrome" strength="bar" radius={CONTINUE_SIZE / 2} style={styles.continue}>
                  <Svg width={22} height={22} viewBox="0 0 24 24">
                    <Path d="M9 5l7 7-7 7" stroke={j.ink} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                  </Svg>
                </Glass>
              </Pressable>
            ) : null}
          </>
        ) : (
          <View style={{ flex: 1 }}>
            <Glass kind="chrome" strength="bar" radius={BAR_RADIUS} style={styles.bar}>
              {routes.map((route) => {
                const name = route.name as TabName;
                const focused = route.key === current?.key;
                const color = focused ? j.accent : j.muted;
                return (
                  <Pressable
                    key={route.key}
                    testID={`tab-${name}`}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: focused }}
                    accessibilityLabel={TABS[name]}
                    onPress={() => select(route.key, focused)}
                    style={styles.item}
                  >
                    <TabIcon name={name} color={color} />
                    <Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={[styles.itemLabel, { color }]}>
                      {TABS[name]}
                    </Text>
                  </Pressable>
                );
              })}
            </Glass>
          </View>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0 },
  row: { flexDirection: 'row', alignItems: 'center' },
  bar: { height: BAR_HEIGHT, flexDirection: 'row', alignItems: 'stretch' },
  item: { flex: 1, minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', gap: 2 },
  itemLabel: { fontFamily: 'Inter-Medium', fontSize: 11 },
  pill: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 14 },
  label: { fontFamily: 'Inter-SemiBold', fontSize: 14, flexShrink: 1 },
  continue: { width: CONTINUE_SIZE, height: CONTINUE_SIZE, alignItems: 'center', justifyContent: 'center' },
});
