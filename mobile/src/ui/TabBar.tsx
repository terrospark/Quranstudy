import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { haptics } from '../haptics';
import { useTabBar } from '../state/tabBar';
import { FADE_MS, springs } from '../theme/motion';
import { useJariya } from '../theme/theme';
import { type as font } from '../theme/type';
import { useA11y } from './a11y';
import { Glass } from './Glass';
import { Icon, type IconName } from './icons';
import { SearchPill } from './sand/SearchPill';
import {
  BAR_FLOAT,
  BAR_HEIGHT,
  BAR_PAD,
  TUCKED_HEIGHT,
  TUCKED_WIDTH,
  tabBarLayout,
  tabShares,
  tabsInner,
} from './sand/tabBarLayout';
import { useLayout } from './sand/useLayout';

/** Route key to label. The `memorize` route keeps its key; the tab is called Practice. */
const TABS = {
  today: 'Today',
  read: 'Read',
  memorize: 'Practice',
  settings: 'Settings',
} as const;
type TabName = keyof typeof TABS;

const ICONS: Record<TabName, IconName> = { today: 'sun', read: 'book', memorize: 'dumbbell', settings: 'gear' };

const isTab = (name: string): name is TabName => name in TABS;

const CAPSULE_MS = 200;

export function TabBar({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const j = useJariya();
  const { width } = useLayout();
  const { reduceMotion } = useA11y();
  const tucked = useTabBar((s) => s.tucked);
  const expand = useTabBar((s) => s.expand);
  const layout = tabBarLayout(width);
  const tabsW = layout.tabs.w;

  const progress = useSharedValue(tucked ? 1 : 0);
  const opacity = useSharedValue(1);
  useEffect(() => {
    // The incoming layout fades in while the pill width springs; Reduce Motion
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
    width: tabsW + (TUCKED_WIDTH - tabsW) * progress.value,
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
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + BAR_FLOAT }]}>
      <View pointerEvents="box-none" style={[styles.row, { marginLeft: layout.tabs.x }]}>
        <Animated.View style={widthStyle}>
          {tucked && current && isTab(current.name) ? (
            <Pressable
              testID="tab-pill"
              accessibilityRole="button"
              accessibilityLabel={`${TABS[current.name]}, show tab bar`}
              onPress={expand}
            >
              <Glass kind="chrome" strength="bar" radius={TUCKED_HEIGHT / 2} style={styles.tucked}>
                <Icon name={ICONS[current.name]} color={j.ink} />
                <Text
                  maxFontSizeMultiplier={1.3}
                  numberOfLines={1}
                  style={[styles.label, { color: j.ink, fontFamily: font.uiSemiBold }]}
                >
                  {TABS[current.name]}
                </Text>
              </Glass>
            </Pressable>
          ) : (
            <TabsPill
              names={routes.map((r) => r.name as TabName)}
              keys={routes.map((r) => r.key)}
              activeKey={current?.key}
              showLabels={layout.showLabels}
              tabsW={tabsW}
              progress={progress}
              onSelect={select}
            />
          )}
        </Animated.View>
        <View style={{ marginLeft: layout.search.x - layout.tabs.x - tabsW }}>
          <SearchPill tucked={tucked} />
        </View>
      </View>
    </View>
  );
}

function TabsPill({
  names,
  keys,
  activeKey,
  showLabels,
  tabsW,
  progress,
  onSelect,
}: {
  names: TabName[];
  keys: string[];
  activeKey: string | undefined;
  showLabels: boolean;
  tabsW: number;
  progress: SharedValue<number>;
  onSelect: (key: string, focused: boolean) => void;
}) {
  const j = useJariya();
  const { reduceMotion } = useA11y();
  const active = keys.findIndex((k) => k === activeKey);
  const shares = tabShares(tabsInner(tabsW), names.length, active, showLabels);
  const start = shares.slice(0, Math.max(active, 0)).reduce((a, b) => a + b, 0);
  const share = active >= 0 ? shares[active] : 0;

  // Capsule position and width as fractions of the inner width, so it tracks the
  // pill while the pill springs open.
  const x = useSharedValue(start);
  const w = useSharedValue(share);
  const placed = useRef(false);
  useEffect(() => {
    if (!placed.current || reduceMotion) {
      // First layout (and Reduce Motion): put the capsule in place with no slide.
      placed.current = true;
      x.value = start;
      w.value = share;
      return;
    }
    x.value = withTiming(start, { duration: CAPSULE_MS });
    w.value = withTiming(share, { duration: CAPSULE_MS });
  }, [start, share, reduceMotion, x, w]);

  const capsule = useAnimatedStyle(() => {
    const inner = tabsInner(tabsW + (TUCKED_WIDTH - tabsW) * progress.value);
    return { left: BAR_PAD + x.value * inner, width: w.value * inner };
  });

  return (
    <Glass kind="chrome" strength="bar" radius={BAR_HEIGHT / 2} style={styles.bar}>
      {active >= 0 ? (
        <Animated.View
          testID="tab-capsule"
          pointerEvents="none"
          style={[styles.capsule, { backgroundColor: j.tabActive, borderColor: j.goldText }, capsule]}
        />
      ) : null}
      <View accessibilityRole="tablist" style={styles.slots}>
        {names.map((name, i) => {
          const focused = i === active;
          const color = focused ? j.tabActiveInk : j.muted;
          return (
            <Pressable
              key={keys[i]}
              testID={`tab-${name}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={TABS[name]}
              onPress={() => onSelect(keys[i], focused)}
              style={[styles.item, { flex: shares[i] * 100 }]}
            >
              <Icon name={ICONS[name]} color={color} size={24} />
              {focused && showLabels ? (
                <Text
                  maxFontSizeMultiplier={1.3}
                  numberOfLines={1}
                  style={[styles.label, { color, fontFamily: font.uiSemiBold }]}
                >
                  {TABS[name]}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </Glass>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0 },
  row: { flexDirection: 'row', alignItems: 'center' },
  bar: { height: BAR_HEIGHT, padding: BAR_PAD },
  slots: { flex: 1, flexDirection: 'row', alignItems: 'stretch' },
  capsule: { position: 'absolute', top: BAR_PAD, bottom: BAR_PAD, borderRadius: 999, borderWidth: 1 },
  item: {
    minWidth: 44,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 6,
    // Same 1 pt as the capsule's ring, so nothing shifts under it.
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tucked: {
    height: TUCKED_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  label: { fontSize: 14, flexShrink: 1 },
});
