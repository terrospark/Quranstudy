import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { useEffect } from 'react';
import { I18nManager, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { AccessibleText as Text } from '../AccessibleText';
import { SymbolView } from 'expo-symbols';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { Glass } from '../Glass';
import { Icon, type IconName } from '../icons';
import { useLayout } from '../primitives/useLayout';
import { SEARCH_TAB, TAB_ITEMS, FLOATING_BAR_GAP, FLOATING_BAR_HEIGHT } from './tabItems';
import {
  BAR_PAD,
  capsuleShift,
  capsuleWidth,
  COLLAPSED_BAR_HEIGHT,
  setTabBarCollapsed,
  useTabBarCollapse,
  useWholeBarForScreenReader,
} from './tabBarCollapse';
import { MAX_FONT_SCALE } from '../../theme/type';

const ICON = 22;
const INDICATOR_HEIGHT = FLOATING_BAR_HEIGHT - 2 * BAR_PAD;
const TABS = [...TAB_ITEMS, SEARCH_TAB];
/**
 * The bar keeps one height, because screens and the now-playing pill are placed against it. So the
 * label grows only as far as fits under the icon; larger text settings are served by the icon,
 * the selected capsule and the accessibility label.
 */
const LABEL_MAX_SCALE = Math.min(MAX_FONT_SCALE, 1.3);

function TabGlyph({ sf, icon, color, size }: { sf: string; icon: IconName; color: string; size: number }) {
  if (Platform.OS === 'ios') {
    return <SymbolView name={sf as never} tintColor={color} size={size} style={{ width: size, height: size }} />;
  }
  return <Icon name={icon} color={color} size={size} />;
}

/**
 * Jariya's own bottom tab bar: a floating chrome-glass pill spanning the window inside the page
 * margin, whose tabs share the width, the selected one on a tabActive capsule. It is the bar
 * everywhere the system does not draw a Liquid Glass one at the bottom: Android, older iOS,
 * glass reduced, and iPad (where iPadOS puts the system bar at the top). On an Android phone it
 * folds to its current tab as the page scrolls down (tabBarCollapse), as the system bar does on iPhone.
 */
export function FloatingTabBar({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const j = useJariya();
  const { margin, width } = useLayout();
  const byName = new Map(state.routes.map((r) => [r.name, r]));
  const current = state.routes[state.index]?.name;
  const { collapses, collapsed, progress } = useTabBarCollapse();
  useWholeBarForScreenReader();
  // Every tab opens with the whole bar.
  useEffect(() => setTabBarCollapsed(false), [current]);

  const barWidth = width - 2 * margin;
  const folded = capsuleWidth(barWidth, TABS.length);
  const at = Math.max(0, TABS.findIndex((t) => t.name === current));
  const shift = capsuleShift(barWidth, TABS.length, at) * (I18nManager.isRTL ? 1 : -1);
  const frame = useAnimatedStyle(() => ({
    width: barWidth + (folded - barWidth) * progress.value,
    height: FLOATING_BAR_HEIGHT + (COLLAPSED_BAR_HEIGHT - FLOATING_BAR_HEIGHT) * progress.value,
  }));
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: shift * progress.value }] }));

  const press = (name: string) => {
    if (collapsed) {
      void haptics.select();
      setTabBarCollapsed(false);
      return;
    }
    const route = byName.get(name);
    if (!route) return;
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (name !== current && !event.defaultPrevented) {
      void haptics.select();
      navigateToTab(route.key);
    }
  };

  const tabs = TABS.map((t) => {
    const selected = t.name === current;
    const color = selected ? j.tabActiveInk : j.ink;
    return (
      <Pressable
        key={t.name}
        accessibilityRole="tab"
        accessibilityLabel={t.label}
        accessibilityState={{ selected }}
        testID={`floating-tab-${t.name}`}
        onPress={() => press(t.name)}
        style={styles.tab}
      >
        {selected && <View testID="tab-indicator" style={[styles.indicator, { backgroundColor: j.tabActive }]} />}
        <TabGlyph sf={selected ? t.sfSelected : t.sf} icon={t.icon} color={color} size={ICON} />
        <Text
          maxFontSizeMultiplier={LABEL_MAX_SCALE}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
          style={[styles.label, { color }]}
        >
          {t.label}
        </Text>
      </Pressable>
    );
  });

  return (
    <View
      testID="floating-tab-bar"
      pointerEvents="box-none"
      style={[styles.root, { bottom: insets.bottom + FLOATING_BAR_GAP, paddingHorizontal: margin }]}
    >
      <View accessibilityRole="tablist" testID="floating-tab-row" pointerEvents="box-none" style={styles.row}>
        {collapses ? (
          <Animated.View testID="floating-tab-frame" style={frame}>
            <Glass kind="chrome" strength="bar" radius={FLOATING_BAR_HEIGHT / 2} testID="floating-tab-pill" style={styles.window}>
              {/* The row keeps its full width, so folding clips the other tabs and never squeezes them. */}
              <Animated.View style={[styles.tabs, { width: barWidth - 2 }, slide]}>{tabs}</Animated.View>
            </Glass>
          </Animated.View>
        ) : (
          <Glass kind="chrome" strength="bar" radius={FLOATING_BAR_HEIGHT / 2} testID="floating-tab-pill" style={styles.pill}>
            {tabs}
          </Glass>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  row: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 8 },
  pill: { flex: 1, height: FLOATING_BAR_HEIGHT, flexDirection: 'row', alignItems: 'center', paddingHorizontal: BAR_PAD },
  window: { flex: 1, flexDirection: 'row', alignItems: 'center', overflow: 'hidden' },
  tabs: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', paddingHorizontal: BAR_PAD },
  // Icon, gap and label are sized to fit the capsule at the largest text setting (floatingtabbar.test), so they stay off the scale.
  // eslint-disable-next-line jariya/design-scale
  tab: { flex: 1, minWidth: 0, minHeight: INDICATOR_HEIGHT, alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 4, paddingHorizontal: 2 },
  // start/end, so nothing on the capsule is pinned to a physical side.
  indicator: { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, borderRadius: INDICATOR_HEIGHT / 2 },
  // eslint-disable-next-line jariya/design-scale
  label: { fontFamily: font.uiSemiBold, fontSize: 11, alignSelf: 'stretch', textAlign: 'center' },
});
