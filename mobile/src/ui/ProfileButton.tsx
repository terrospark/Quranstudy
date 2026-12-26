import { copy } from '../copy';
import { router } from '../navigation/router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from './AccessibleText';
import { useActiveLearnerId, useMe } from '../api/queries';
import { useSettingsClosed } from '../state/childPhone';
import { settingsHref } from './settingsHref';
import { useJariya } from '../theme/theme';
import { Glass } from './Glass';
import { Icon } from './icons';
import { MAX_FONT_SCALE } from '../theme/type';
import { radius } from '../theme/scale';

interface Props {
  /**
   * 'initial' (the default, every tab but Today): a glass circle with the active learner's initial.
   * 'settings': the Today board's header button, a card-coloured circle with the sliders icon.
   * A younger child's device keeps the initial either way, since its button opens their own menu.
   */
  look?: 'initial' | 'settings';
}

/** The round header button; opens Settings (a younger child's own menu on their device). */
export function ProfileButton({ look = 'initial' }: Props) {
  const j = useJariya();
  const child = useSettingsClosed();
  const { data: me } = useMe();
  const id = useActiveLearnerId();
  const name = me?.learners.find((l) => l.id === id)?.displayName ?? '';
  const initial = name.trim().charAt(0).toUpperCase() || '?';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={child ? copy.profileMine : copy.profileAndSettings}
      onPress={() => router.navigate(settingsHref(child))}
      hitSlop={4}
    >
      {look === 'settings' && !child ? (
        <View testID="settings-button-icon" style={[styles.circle, styles.plain, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
          <Icon name="sliders" color={j.ink} size={20} />
        </View>
      ) : (
        <Glass strength="bar" radius={22} style={styles.circle}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.initial, { color: j.ink }]}>
            {initial}
          </Text>
        </Glass>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  circle: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  plain: { borderRadius: radius.pill, borderWidth: 1 },
  initial: { fontFamily: 'Inter-SemiBold', fontSize: 17 },
});
