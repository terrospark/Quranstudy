import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { Glass } from '../Glass';
import { Icon, type IconName } from '../icons';
import { SEARCH_TAB, TAB_ITEMS, TABLET_BAR_GAP, TABLET_BAR_HEIGHT } from './tabItems';

const ICON = 22;
const SEARCH_ICON = 20;
const SEARCH_SIZE = 56;

function TabGlyph({ sf, icon, color, size }: { sf: string; icon: IconName; color: string; size: number }) {
  if (Platform.OS === 'ios') {
    return <SymbolView name={sf as never} tintColor={color} size={size} style={{ width: size, height: size }} />;
  }
  return <Icon name={icon} color={color} size={size} />;
}

/**
 * The bottom tab bar on iPad: a floating chrome-glass pill with the four tabs and a separate
 * round Search button. iPadOS puts the system bar at the top; this one stays at the bottom,
 * where the reference has it. It never minimises.
 */
export function TabletTabBar({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const j = useJariya();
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
      style={[styles.root, { bottom: insets.bottom + TABLET_BAR_GAP }]}
    >
      <View accessibilityRole="tablist" style={styles.row}>
        <Glass kind="chrome" strength="bar" radius={TABLET_BAR_HEIGHT / 2} testID="tablet-tab-pill" style={styles.pill}>
          {TAB_ITEMS.map((t) => {
            const selected = t.name === current;
            const color = selected ? j.ink : j.muted;
            return (
              <Pressable
                key={t.name}
                accessibilityRole="tab"
                accessibilityLabel={t.label}
                accessibilityState={{ selected }}
                onPress={() => press(t.name)}
                style={styles.tab}
              >
                <TabGlyph sf={selected ? t.sfSelected : t.sf} icon={t.icon} color={color} size={ICON} />
                <Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={[styles.label, { color }]}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </Glass>
        <Glass kind="chrome" strength="bar" radius={SEARCH_SIZE / 2} style={styles.search}>
          <Pressable
            accessibilityRole="tab"
            accessibilityLabel={SEARCH_TAB.label}
            accessibilityState={{ selected: searchSelected }}
            onPress={() => press(SEARCH_TAB.name)}
            style={styles.searchHit}
          >
            <TabGlyph sf={SEARCH_TAB.sf} icon={SEARCH_TAB.icon} color={searchSelected ? j.ink : j.muted} size={SEARCH_ICON} />
          </Pressable>
        </Glass>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pill: { height: TABLET_BAR_HEIGHT, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 },
  tab: { minWidth: 84, height: TABLET_BAR_HEIGHT - 8, alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 10 },
  label: { fontFamily: font.uiMedium, fontSize: 11 },
  search: { width: SEARCH_SIZE, height: SEARCH_SIZE },
  searchHit: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
