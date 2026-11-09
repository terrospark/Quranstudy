import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { WirdInput } from '../../api/family';
import type { WirdSettings, WirdUnit } from '../../api/types';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { Segmented } from '../../ui/Segmented';
import { copy } from '../../copy';

const UNITS = [
  { value: 'ayahs', label: 'Ayat' },
  { value: 'pages', label: 'Pages' },
  { value: 'minutes', label: 'Minutes' },
] as const;
const MAX: Record<WirdUnit, number> = { ayahs: 300, pages: 40, minutes: 120 };
const WORD: Record<WirdUnit, string> = { ayahs: 'ayat', pages: 'pages', minutes: 'minutes' };

interface Props {
  current: WirdSettings | null;
  busy?: boolean;
  error?: string | null;
  onSave: (w: WirdInput) => void;
}

/** The daily wird: a unit and an amount, saved with the same values as Flutter's setup sheet. */
export function WirdControl({ current, busy, error, onSave }: Props) {
  const j = useJariya();
  const [unit, setUnit] = useState<WirdUnit>(current?.unit ?? 'ayahs');
  const [amount, setAmount] = useState(current?.amount ?? 5);

  const step = (d: number) => {
    void haptics.tick();
    setAmount((a) => Math.min(MAX[unit], Math.max(1, a + d)));
  };
  const pickUnit = (u: WirdUnit) => {
    setUnit(u);
    setAmount((a) => Math.min(MAX[u], Math.max(1, a)));
  };
  const save = () =>
    onSave({
      unit,
      amount: Math.min(MAX[unit], Math.max(1, amount)),
      reminderTime: current?.reminderTime ?? null,
      timezone: current?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'Africa/Lagos',
    });

  return (
    <View style={{ gap: 12 }}>
      <Segmented label={copy.dailyGoal} options={UNITS} value={unit} onChange={pickUnit} />
      <View style={styles.stepper}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Decrease amount"
          accessibilityState={{ disabled: amount <= 1 }}
          disabled={amount <= 1}
          onPress={() => step(-1)}
          style={[styles.round, { borderColor: j.outline, opacity: amount <= 1 ? 0.4 : 1 }]}
        >
          <Text style={[styles.sign, { color: j.ink }]}>−</Text>
        </Pressable>
        <Text style={[styles.amount, { color: j.ink }]}>{`${amount} ${WORD[unit]} a day`}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Increase amount"
          accessibilityState={{ disabled: amount >= MAX[unit] }}
          disabled={amount >= MAX[unit]}
          onPress={() => step(1)}
          style={[styles.round, { borderColor: j.outline, opacity: amount >= MAX[unit] ? 0.4 : 1 }]}
        >
          <Text style={[styles.sign, { color: j.ink }]}>+</Text>
        </Pressable>
      </View>
      {error && (
        <Text accessibilityRole="alert" style={[styles.error, { color: j.error }]}>
          {error}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.saveGoal}
        accessibilityState={{ disabled: !!busy }}
        disabled={busy}
        onPress={save}
        style={[styles.save, { backgroundColor: j.buttonFill, opacity: busy ? 0.6 : 1 }]}
      >
        <Text style={[styles.saveText, { color: j.buttonInk }]}>{busy ? 'Saving…' : copy.saveGoal}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  round: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sign: { fontFamily: 'Inter-SemiBold', fontSize: 22 },
  amount: { flex: 1, textAlign: 'center', fontFamily: 'Inter-SemiBold', fontSize: 17 },
  error: { fontFamily: 'Inter-Regular', fontSize: 14 },
  save: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  saveText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
});
