import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { Glass } from '../Glass';
import { Icon } from '../icons';
import { barRow, tabBarLayout } from './tabBarLayout';
import { useLayout } from './useLayout';

const openSearch = () => router.push('/search');

/**
 * The floating search control beside the tab pill: a "Search" pill, or a 52 pt
 * round icon button on phones narrower than 480 pt. `tucked` follows the tab bar.
 */
export function SearchPill({ onPress = openSearch, tucked = false }: { onPress?: () => void; tucked?: boolean }) {
  const j = useJariya();
  const { width } = useLayout();
  const { searchCollapsed } = tabBarLayout(width);
  // Shrinks with the tucked tab pill, so the row (and NowPlaying above it) is 52 tall.
  const { search } = barRow(width, tucked);
  const size = { width: search.w, height: search.h };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={copy.search} onPress={onPress} hitSlop={4}>
      <Glass
        kind="chrome"
        strength="bar"
        radius={size.height / 2}
        testID="search-pill"
        style={[styles.pill, size, searchCollapsed && styles.round]}
      >
        {/* position: relative keeps the icon above the glass layers on web, where positioned layers paint over static ones. */}
        <View style={styles.icon}>
          <Icon name="search" color={j.ink} size={22} />
        </View>
        {searchCollapsed ? null : (
          <Text
            maxFontSizeMultiplier={1.3}
            numberOfLines={1}
            style={[styles.text, { color: j.muted, fontFamily: font.uiMedium }]}
          >
            {copy.search}
          </Text>
        )}
      </Glass>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18 },
  icon: { position: 'relative' },
  round: { justifyContent: 'center', paddingHorizontal: 0 },
  text: { fontSize: 16, flexShrink: 1 },
});
