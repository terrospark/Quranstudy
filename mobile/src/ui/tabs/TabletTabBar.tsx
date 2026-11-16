import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../AccessibleText';
import { SymbolView } from 'expo-symbols';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { Glass } from '../Glass';
import { Icon, type IconName } from '../icons';
import { useLayout } from '../primitives/useLayout';
import { SEARCH_TAB, TAB_ITEMS, TABLET_BAR_GAP, TABLET_BAR_HEIGHT } from './tabItems';
import { MAX_FONT_SCALE } from '../../theme/type';

const ICON = 26;
const SEARCH_ICON = 22;
const INDICATOR_HEIGHT = TABLET_BAR_HEIGHT - 8;

function TabGlyph({ sf, icon, color, size }: { sf: string; icon: IconName; color: string; size: number }) {
  if (Platform.OS === 'ios') {
    return <SymbolView name={sf as never} tintColor={color} size={size} style={{ width: size, height: size }} />;
  }
  return <Icon name={icon} color={color} size={size} />;
}

/**
 * The bottom tab bar on iPad, drawn like the phone's iOS 26 bar: a floating chrome-glass pill
 * spanning the window inside the page margin, whose four tabs share the width, the selected one on a tabActive capsule, and a separate
 * round Search button the bar's height. iPadOS puts the system bar at the top; this one stays
 * at the bottom, where the reference has it. It never minimises.
 */
export function TabletTabBar({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const j = useJariya();
  const { margin } = useLayout();
  const byName = new Map(state.routes.map((r) => [r.name, r]));
  const current = state.routes[state.index]?.name;

  const press = (name: string) => {
    const route = byName.get(name);
    if (!route) return;
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (name !== current && !event.defaultPrevented) {
      void haptics.select();
      navigateToTab(route.key);
    }
  };

  const searchSelected = current === SEARCH_TAB.name;
  return (
    <View
      testID="tablet-tab-bar"
      pointerEvents="box-none"
      style={[styles.root, { bottom: insets.bottom + TABLET_BAR_GAP, paddingHorizontal: margin }]}
    >
      <View accessibilityRole="tablist" testID="tablet-tab-row" style={styles.row}>
        <Glass kind="chrome" strength="bar" radius={TABLET_BAR_HEIGHT / 2} testID="tablet-tab-pill" style={styles.pill}>
          {TAB_ITEMS.map((t) => {
            const selected = t.name === current;
            const color = selected ? j.tabActiveInk : j.muted;
            return (
              <Pressable
                key={t.name}
                accessibilityRole="tab"
                accessibilityLabel={t.label}
                accessibilityState={{ selected }}
                onPress={() => press(t.name)}
                style={styles.tab}
              >
                {selected && <View testID="tab-indicator" style={[styles.indicator, { backgroundColor: j.tabActive }]} />}
                <TabGlyph sf={selected ? t.sfSelected : t.sf} icon={t.icon} color={color} size={ICON} />
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={2} style={[styles.label, { color }]}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </Glass>
        <Glass kind="chrome" strength="bar" radius={TABLET_BAR_HEIGHT / 2} testID="tablet-tab-search" style={styles.search}>
          <Pressable
            accessibilityRole="tab"
            accessibilityLabel={SEARCH_TAB.label}
            accessibilityState={{ selected: searchSelected }}
            onPress={() => press(SEARCH_TAB.name)}
            style={styles.searchHit}
          >
            <TabGlyph sf={SEARCH_TAB.sf} icon={SEARCH_TAB.icon} color={searchSelected ? j.tabActiveInk : j.muted} size={SEARCH_ICON} />
          </Pressable>
        </Glass>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  row: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 8 },
  pill: { flex: 1, minHeight: TABLET_BAR_HEIGHT, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 },
  tab: { flex: 1, minHeight: INDICATOR_HEIGHT, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 4 },
  indicator: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, borderRadius: INDICATOR_HEIGHT / 2 },
  label: { fontFamily: font.uiMedium, fontSize: 11 },
  search: { width: TABLET_BAR_HEIGHT, height: TABLET_BAR_HEIGHT },
  searchHit: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
