import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import type { DailyPortionSlice } from '../../api/types';
import { useJariya } from '../../theme/theme';
import { Icon } from '../../ui/icons';
import { useSessionAction } from './useSessionAction';
import { MAX_FONT_SCALE } from '../../theme/type';

interface Props {
  learnerId: string;
  /** Today's portion, or null with no daily goal. */
  portion: DailyPortionSlice | null;
  dueCount: number;
}

/**
 * The one way into the guided session: Start, then Continue where you left off, then (once every
 * step is done or skipped) a way to keep reading. Rendered only once the portion and the due
 * count are known, so reading starts in the right place and the review is not dropped by mistake.
 */
export function SessionButton({ learnerId, portion, dueCount }: Props) {
  const j = useJariya();
  const { label, press } = useSessionAction(learnerId, portion, dueCount);
  const done = label.includes('✓');

  return (
    <View style={styles.pad}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={press}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: j.buttonFill, shadowColor: j.ink },
          pressed && styles.pressed,
        ]}
      >
        <Icon name={done ? 'check' : 'play'} size={16} color={j.buttonInk} />
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.text, { color: j.buttonInk }]}>
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  button: {
    minHeight: 52,
    borderRadius: 26,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 4,
  },
  pressed: { opacity: 0.9, transform: [{ scale: 0.985 }] },
  text: { fontFamily: 'Inter-SemiBold', fontSize: 17 },
});
