import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { useJariya } from '../../../theme/theme';
import { type as font } from '../../../theme/type';
import { haptics } from '../../../haptics';

/** A rounded card of rows with hairlines between them. */
export function Group({ children, testID }: { children: ReactNode; testID?: string }) {
  const j = useJariya();
  return (
    <View testID={testID} style={[styles.group, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
      {children}
    </View>
  );
}

/** A label (and hint) beside a value or a control. */
export function Row({ label, hint, children }: { label: string; hint?: string; children?: ReactNode }) {
  const j = useJariya();
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <Text style={[styles.label, { color: j.ink }]}>{label}</Text>
        {hint ? <Text style={[styles.hint, { color: j.muted }]}>{hint}</Text> : null}
      </View>
      {children}
    </View>
  );
}

export function SwitchRow({ testID, label, hint, value, onChange }: {
  testID: string; label: string; hint?: string; value: boolean; onChange: (next: boolean) => void;
}) {
  const j = useJariya();
  return (
    <Row label={label} hint={hint}>
      <Switch
        testID={testID}
        accessibilityLabel={label}
        accessibilityHint={hint}
        value={value}
        onValueChange={(next) => {
          void haptics.tick();
          onChange(next);
        }}
        trackColor={{ true: j.accent, false: j.ringTrack }}
      />
    </Row>
  );
}

/** One choice of several, as a full-width row with a radio mark. */
export function RadioRow({ testID, label, hint, selected, onPress }: {
  testID: string; label: string; hint?: string; selected: boolean; onPress: () => void;
}) {
  const j = useJariya();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ selected }}
      onPress={() => {
        if (!selected) void haptics.select();
        onPress();
      }}
      style={styles.row}
    >
      <View style={[styles.radio, { borderColor: selected ? j.accent : j.outline }]}>
        {selected ? <View style={[styles.radioDot, { backgroundColor: j.accent }]} /> : null}
      </View>
      <View style={styles.text}>
        <Text style={[styles.label, { color: j.ink }]}>{label}</Text>
        {hint ? <Text style={[styles.hint, { color: j.muted }]}>{hint}</Text> : null}
      </View>
    </Pressable>
  );
}

/** A small pill, for a choice among a few short labels (prayers, days). */
export function Chip({ testID, label, a11yLabel, selected, role, onPress }: {
  testID: string; label: string; a11yLabel?: string; selected: boolean; role: 'radio' | 'checkbox'; onPress: () => void;
}) {
  const j = useJariya();
  return (
    <Pressable
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={a11yLabel ?? label}
      accessibilityState={role === 'radio' ? { selected } : { checked: selected }}
      onPress={() => {
        void haptics.tick();
        onPress();
      }}
      style={[styles.chip, { borderColor: selected ? j.accent : j.cardBorder, backgroundColor: selected ? j.tintFill : 'transparent' }]}
    >
      <Text style={[styles.chipText, { color: selected ? j.tintInk : j.ink }]}>{label}</Text>
    </Pressable>
  );
}

export function Hairline() {
  const j = useJariya();
  return <View style={[styles.hairline, { backgroundColor: j.cardBorder }]} />;
}

const styles = StyleSheet.create({
  group: { marginHorizontal: 20, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  row: { minHeight: 52, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  text: { flex: 1, gap: 2 },
  label: { fontFamily: font.ui, fontSize: 16 },
  hint: { fontFamily: font.ui, fontSize: 13, lineHeight: 18 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  chip: { minHeight: 44, minWidth: 44, paddingHorizontal: 12, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontFamily: font.uiSemiBold, fontSize: 13 },
  hairline: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
});
