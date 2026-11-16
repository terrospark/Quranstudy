import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import type { WirdPortion } from '../../api/types';
import { useJariya } from '../../theme/theme';
import { useSessionAction } from './useSessionAction';
import { MAX_FONT_SCALE } from '../../theme/type';

interface Props {
  learnerId: string;
  /** Today's portion, or null with no daily goal. */
  portion: WirdPortion | null;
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

  return (
    <View style={styles.pad}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={press}
        style={[styles.button, { backgroundColor: j.buttonFill }]}
      >
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.text, { color: j.buttonInk }]}>
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  button: { minHeight: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  text: { fontFamily: 'Inter-SemiBold', fontSize: 17 },
});
