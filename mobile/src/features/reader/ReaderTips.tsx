import { useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { haptics } from '../../haptics';
import { useTips } from '../../state/tips';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { shellText } from './text/shell';

interface Props {
  /** Held back while a sheet, the meaning ribbon or the first-run chooser is open. */
  hidden?: boolean;
  /** Leaves out the last tip (the microphone) when voice commands are not in this build. */
  voice?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * The reader's first-use tips, one card at a time: "Tip N of 6", Skip tips, Next, and Got it on
 * the last. Seen once, under the `reader` tip id, so they never come back.
 */
export function ReaderTips({ hidden = false, voice = true, style }: Props) {
  const j = useJariya();
  const seen = useTips((s) => s.seen.includes('reader'));
  const [index, setIndex] = useState(0);
  const tips = voice ? shellText.tips : shellText.tips.slice(0, -1);
  if (seen || hidden) return null;
  const tip = tips[Math.min(index, tips.length - 1)];
  const last = index >= tips.length - 1;
  const done = () => {
    void haptics.select();
    useTips.getState().markSeen('reader');
  };
  return (
    <View testID="reader-tips" pointerEvents="box-none" style={[styles.wrap, style]}>
      <View accessibilityRole="summary" style={[styles.card, { backgroundColor: j.card, borderColor: j.cardBorder, shadowColor: j.ink }]}>
        <Text style={[styles.step, { color: j.muted }]}>{shellText.tipStep(index + 1, tips.length)}</Text>
        <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{tip.title}</Text>
        <Text style={[styles.body, { color: j.soft }]}>{tip.body}</Text>
        <View style={styles.row}>
          {!last && (
            <Pressable testID="reader-tips-skip" accessibilityRole="button" onPress={done} style={styles.button}>
              <Text style={[styles.skip, { color: j.muted }]}>{shellText.skipTips}</Text>
            </Pressable>
          )}
          <Pressable
            testID="reader-tips-next"
            accessibilityRole="button"
            onPress={() => {
              if (last) return done();
              void haptics.select();
              setIndex(index + 1);
            }}
            style={[styles.button, styles.primary, { backgroundColor: j.buttonFill }]}
          >
            <Text style={[styles.primaryText, { color: j.buttonInk }]}>{last ? shellText.gotIt : shellText.next}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: 16, zIndex: 6 },
  card: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 6,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 6,
  },
  step: { fontFamily: 'Inter-SemiBold', fontSize: 12 },
  title: { fontFamily: 'Inter-SemiBold', fontSize: 17 },
  body: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 8, marginTop: 6 },
  button: { minHeight: 44, minWidth: 44, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  primary: { paddingHorizontal: 20 },
  skip: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  primaryText: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
});
