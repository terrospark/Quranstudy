import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { Glass } from '../Glass';
import { Icon } from '../icons';
import { BAR_HEIGHT, SEARCH_ROUND, tabBarLayout } from './tabBarLayout';
import { useLayout } from './useLayout';

const openSearch = () => router.push('/search' as never);

/**
 * The floating search control beside the tab pill: a "Search" pill, or a 52 pt
 * round icon button on phones narrower than 480 pt.
 */
export function SearchPill({ onPress = openSearch }: { onPress?: () => void }) {
  const j = useJariya();
  const { width } = useLayout();
  const { search, searchCollapsed } = tabBarLayout(width);
  const size = searchCollapsed
    ? { width: SEARCH_ROUND, height: SEARCH_ROUND }
    : { width: search.w, height: BAR_HEIGHT };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={copy.search} onPress={onPress} hitSlop={4}>
      <Glass
        kind="chrome"
        strength="bar"
        radius={size.height / 2}
        testID="search-pill"
        style={[styles.pill, size, searchCollapsed && styles.round]}
      >
        <Icon name="search" color={j.ink} size={22} />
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
  round: { justifyContent: 'center', paddingHorizontal: 0 },
  text: { fontSize: 16, flexShrink: 1 },
});
