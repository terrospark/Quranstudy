import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { useSetDailyPortion } from '../../src/api/family';
import { useDailyPortion } from '../../src/api/queries';
import type { Learner, DailyPortionSettings, DailyPortionUnit } from '../../src/api/types';
import { copy } from '../../src/copy';
import { ProfileSheet, SheetError, SheetLoading } from '../../src/features/family/ProfileSheet';
import { useAutoSave } from '../../src/features/family/useAutoSave';
import { sheet } from '../../src/features/reader/sheetStyles';
import { useJariya } from '../../src/theme/theme';
import { ErrorCard } from '../../src/ui/ErrorCard';
import { SegmentedControl } from '../../src/ui/native/SegmentedControl';

const UNITS = [
  { value: 'ayahs', label: 'Ayat' },
  { value: 'pages', label: 'Pages' },
  { value: 'minutes', label: 'Minutes' },
] as const;
const MAX: Record<DailyPortionUnit, number> = { ayahs: 300, pages: 40, minutes: 120 };
/** Repeated stepper taps settle into one request. */
const STEP_SAVE_MS = 600;

interface Daily {
  unit: DailyPortionUnit;
  amount: number;
}
const DEFAULT: Daily = { unit: 'ayahs', amount: 5 };
const clamp = (unit: DailyPortionUnit, n: number) => Math.min(MAX[unit], Math.max(1, n));

function DailyForm({ learnerId, current }: { learnerId: string; current: DailyPortionSettings | null }) {
  const j = useJariya();
  const setDailyPortion = useSetDailyPortion(learnerId);
  // null until a goal exists: then any choice (or the default) is a change worth saving.
  const goal = useAutoSave<Daily | null>(
    current ? { unit: current.unit, amount: current.amount } : null,
    async (d) => {
      if (!d) return;
      await setDailyPortion.mutateAsync({
        unit: d.unit,
        amount: clamp(d.unit, d.amount),
        // Same body as before: keep the reminder and the saved timezone, else the device's.
        reminderTime: current?.reminderTime ?? null,
        timezone: current?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'Africa/Lagos',
      });
    },
    copy.saveGoalFailed,
  );
  const shown = goal.value ?? DEFAULT;
  const { unit, amount } = shown;

  const step = (d: number) => goal.commit({ unit, amount: clamp(unit, amount + d) }, STEP_SAVE_MS);
  const pickUnit = (u: DailyPortionUnit) => goal.commit({ unit: u, amount: clamp(u, amount) });

  return (
    <>
      <SegmentedControl label={copy.dailyGoal} options={UNITS} value={unit} onChange={pickUnit} />
      <View style={styles.stepper}>
        <Round label="Decrease amount" sign="−" disabled={amount <= 1} onPress={() => step(-1)} />
        <Text style={[styles.amount, { color: j.ink }]}>{`${amount} ${copy.unitLabel(amount, unit)} a day`}</Text>
        <Round label="Increase amount" sign="+" disabled={amount >= MAX[unit]} onPress={() => step(1)} />
      </View>
      <SheetError message={goal.error} />
      {goal.value === null && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.setGoal}
          onPress={() => goal.commit(DEFAULT)}
          style={[sheet.button, { backgroundColor: j.buttonFill }]}
        >
          <Text style={[sheet.buttonText, { color: j.buttonInk }]}>{copy.setGoal}</Text>
        </Pressable>
      )}
    </>
  );
}

function Round({ label, sign, disabled, onPress }: { label: string; sign: string; disabled: boolean; onPress: () => void }) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.round, { borderColor: disabled ? j.outline : j.ink }]}
    >
      <Text style={[styles.sign, { color: disabled ? j.muted : j.ink }]}>{sign}</Text>
    </Pressable>
  );
}

function DailyGoal({ learner }: { learner: Learner }) {
  const dailyPortion = useDailyPortion(learner.id);
  if (!dailyPortion.data && dailyPortion.error) return <ErrorCard error={dailyPortion.error} onRetry={() => void dailyPortion.refetch()} />;
  if (!dailyPortion.data) return <SheetLoading height={140} />;
  return <DailyForm learnerId={learner.id} current={dailyPortion.data.settings} />;
}

/** The daily goal: unit and amount, each change saved (stepper taps settle for 600 ms first). */
export default function DailyGoalSheet() {
  return <ProfileSheet title={copy.dailyGoal}>{(l) => <DailyGoal learner={l} />}</ProfileSheet>;
}

const styles = StyleSheet.create({
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  round: {
    minWidth: 48,
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sign: { fontFamily: 'Inter-SemiBold', fontSize: 22 },
  amount: { flex: 1, textAlign: 'center', fontFamily: 'Inter-SemiBold', fontSize: 17 },
});
