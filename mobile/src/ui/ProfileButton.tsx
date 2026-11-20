import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { AccessibleText as Text } from './AccessibleText';
import { useActiveLearnerId, useMe } from '../api/queries';
import { useJariya } from '../theme/theme';
import { Glass } from './Glass';
import { MAX_FONT_SCALE, type as font } from '../theme/type';

/** Glass circle with the active learner's initial; opens Settings. */
export function ProfileButton() {
  const j = useJariya();
  const { data: me } = useMe();
  const id = useActiveLearnerId();
  const name = me?.learners.find((l) => l.id === id)?.displayName ?? '';
  const initial = name.trim().charAt(0).toUpperCase() || '?';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Profile and settings"
      onPress={() => router.navigate('/settings')}
      hitSlop={4}
    >
      <Glass strength="bar" radius={22} style={styles.circle}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.initial, { color: j.ink }]}>
          {initial}
        </Text>
      </Glass>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  circle: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  initial: { fontFamily: font.uiSemiBold, fontSize: 17 },
});
