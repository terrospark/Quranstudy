import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ThemedSwitch } from '../../ui/ThemedSwitch';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';

/** A rounded card that groups the controls of one step. */
export function StepCard({ children, testID }: { children: ReactNode; testID?: string }) {
  const j = useJariya();
  return (
    <View testID={testID} style={[styles.card, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
      {children}
    </View>
  );
}

export function CardLabel({ children }: { children: string }) {
  const j = useJariya();
  return <Text accessibilityRole="header" style={[styles.label, { color: j.ink }]}>{children}</Text>;
}

interface StepperProps {
  /** What is being changed, e.g. "Arabic size". */
  label: string;
  /** The value as shown and read out, e.g. "110%". */
  value: string;
  lessLabel: string;
  moreLabel: string;
  canLess: boolean;
  canMore: boolean;
  onLess: () => void;
  onMore: () => void;
  testID: string;
}

/** A labelled value with a round minus and plus either side. */
export function Stepper({ label, value, lessLabel, moreLabel, canLess, canMore, onLess, onMore, testID }: StepperProps) {
  const j = useJariya();
  const round = (sign: '−' | '+', a11y: string, enabled: boolean, go: () => void, id: string) => (
    <Pressable
      testID={id}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      onPress={() => {
        void haptics.select();
        go();
      }}
      style={[styles.round, { backgroundColor: j.surface, borderColor: j.outline, opacity: enabled ? 1 : 0.4 }]}
    >
      <Text allowFontScaling={false} style={[styles.sign, { color: j.ink }]}>{sign}</Text>
    </Pressable>
  );
  return (
    <View style={styles.stepRow}>
      <Text style={[styles.rowLabel, { color: j.ink }]}>{label}</Text>
      <View style={styles.stepper}>
        {round('−', lessLabel, canLess, onLess, `${testID}-less`)}
        <Text
          testID={`${testID}-value`}
          accessibilityLabel={`${label}, ${value}`}
          accessibilityLiveRegion="polite"
          style={[styles.value, { color: j.ink }]}
        >
          {value}
        </Text>
        {round('+', moreLabel, canMore, onMore, `${testID}-more`)}
      </View>
    </View>
  );
}

/** A full-width row with a switch; the whole row is the switch for a screen reader. */
export function SwitchRow({ label, value, onChange, testID }: { label: string; value: boolean; onChange: (on: boolean) => void; testID: string }) {
  const j = useJariya();
  return (
    <View style={styles.switchRow}>
      <Text style={[styles.rowLabel, { color: j.ink }]}>{label}</Text>
      <ThemedSwitch testID={testID} accessibilityLabel={label} value={value} onValueChange={onChange} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, borderWidth: 1, padding: 16, gap: 14 },
  label: { fontFamily: 'Inter-SemiBold', fontSize: 15, lineHeight: 20 },
  stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 48, flexWrap: 'wrap' },
  rowLabel: { fontFamily: 'Inter-SemiBold', fontSize: 15, lineHeight: 20, flexShrink: 1 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  sign: { fontFamily: 'Inter-SemiBold', fontSize: 22, lineHeight: 26 },
  value: { fontFamily: 'Inter-SemiBold', fontSize: 16, minWidth: 84, textAlign: 'center', fontVariant: ['tabular-nums'] },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 48 },
});
