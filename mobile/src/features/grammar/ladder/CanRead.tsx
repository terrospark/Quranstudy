import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { useJariya } from '../../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../../theme/type';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { levelRungs } from '../route';
import { useRoute } from '../routeStore';

/**
 * "I can already read Arabic": marks the Ground as climbed in one tap, for a Learner who does not
 * need the script. The rungs stay open and are not sent for steadying. It can be undone at once,
 * by the Learner who did it: the undo is never shown to another Learner on the same phone.
 */
export function CanRead({
  learnerId,
  done,
  onSkip,
}: {
  learnerId: string | null;
  done: readonly string[];
  onSkip?: () => void;
}) {
  const j = useJariya();
  const skip = useRoute((s) => s.skip);
  const unmark = useRoute((s) => s.unmark);
  const [skipped, setSkipped] = useState<{ learnerId: string; ids: readonly string[] } | null>(null);
  const left = levelRungs(0)
    .map((w) => w.id)
    .filter((id) => !done.includes(id));
  if (!learnerId) return null;
  if (skipped && skipped.learnerId === learnerId)
    return (
      <View style={styles.row} testID="ladder-can-read-done">
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.soft }]}>
          {copy.ladderCanReadDone}
        </Text>
        <Pressable
          testID="ladder-can-read-undo"
          accessibilityRole="button"
          onPress={() => {
            void haptics.select();
            unmark(learnerId, skipped.ids);
            setSkipped(null);
          }}
          style={({ pressed }) => [styles.press, pressed && styles.pressed]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.link, { color: j.accent }]}>
            {copy.ladderUndo}
          </Text>
        </Pressable>
      </View>
    );
  if (left.length === 0) return null;
  return (
    <Pressable
      testID="ladder-can-read"
      accessibilityRole="button"
      onPress={() => {
        void haptics.select();
        skip(learnerId, left);
        setSkipped({ learnerId, ids: left });
        onSkip?.();
      }}
      style={({ pressed }) => [styles.press, pressed && styles.pressed]}
    >
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.link, { color: j.accent }]}>
        {copy.ladderCanRead}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 12 },
  note: { flex: 1, fontFamily: font.ui, fontSize: 13, lineHeight: 19 },
  press: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  link: { fontFamily: font.uiSemiBold, fontSize: 15, lineHeight: 20 },
  pressed: { opacity: 0.7 },
});
