import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { useSetDailyPortion } from '../../src/api/family';
import { useChapters, useDailyPortion } from '../../src/api/queries';
import type { Learner, DailyPortionSettings, DailyPortionSlice, DailyPortionUnit } from '../../src/api/types';
import { copy } from '../../src/copy';
import { ProfileSheet, SheetError, SheetLoading } from '../../src/features/family/ProfileSheet';
import { useAutoSave } from '../../src/features/family/useAutoSave';
import { sheet } from '../../src/features/reader/sheetStyles';
import { startKey, whereLabel } from '../../src/features/river/portionCard';
import { useReaderPosition } from '../../src/state/readerPosition';
import { useJariya } from '../../src/theme/theme';
import { ActionButton } from '../../src/ui/primitives/ActionButton';
import { ErrorCard } from '../../src/ui/ErrorCard';
import { SegmentedControl } from '../../src/ui/native/SegmentedControl';

const units = () =>
  [
    { value: 'ayahs', label: copy.unitAyat },
    { value: 'pages', label: copy.unitPages },
    { value: 'minutes', label: copy.unitMinutes },
  ] as const;
const MAX: Record<DailyPortionUnit, number> = { ayahs: 300, pages: 40, minutes: 120 };
/** Repeated stepper taps settle into one request. */
const STEP_SAVE_MS = 600;

interface Daily {
  unit: DailyPortionUnit;
  amount: number;
  /** Set only by a "Start from" choice: the ayah the portion restarts at. */
  start?: string;
}
const DEFAULT: Daily = { unit: 'ayahs', amount: 5 };
const clamp = (unit: DailyPortionUnit, n: number) => Math.min(MAX[unit], Math.max(1, n));

function DailyForm({
  learnerId,
  current,
  portion,
}: {
  learnerId: string;
  current: DailyPortionSettings | null;
  portion: DailyPortionSlice | null;
}) {
  const j = useJariya();
  const chapters = useChapters().data ?? [];
  const reading = startKey(useReaderPosition((s) => s.lastReaderPath));
  const [choosing, setChoosing] = useState(false);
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
        ...(d.start ? { startPosition: d.start } : {}),
      });
    },
    copy.saveGoalFailed,
  );
  const shown = goal.value ?? DEFAULT;
  const { unit, amount } = shown;

  const step = (d: number) => goal.commit({ unit, amount: clamp(unit, amount + d) }, STEP_SAVE_MS);
  const pickUnit = (u: DailyPortionUnit) => goal.commit({ unit: u, amount: clamp(u, amount) });
  const startAt = (key: string) => {
    setChoosing(false);
    goal.commit({ unit, amount, start: key });
  };
  const startsAt = portion ? whereLabel(`/reader/${portion.from.replace(':', '?verse=')}`, chapters) : null;

  return (
    <>
      <SegmentedControl label={copy.dailyGoal} options={units()} value={unit} onChange={pickUnit} />
      <View style={styles.stepper}>
        <Round label={copy.decreaseAmount} sign="−" disabled={amount <= 1} onPress={() => step(-1)} />
        <Text style={[styles.amount, { color: j.ink }]}>{copy.amountPerDay(`${amount} ${copy.unitLabel(amount, unit)}`)}</Text>
        <Round label={copy.increaseAmount} sign="+" disabled={amount >= MAX[unit]} onPress={() => step(1)} />
      </View>
      {unit !== 'minutes' && (
        <View style={styles.start}>
          <Text style={[styles.startLabel, { color: j.soft }]}>{copy.startFrom}</Text>
          {startsAt ? <Text style={[styles.startsAt, { color: j.ink }]}>{startsAt}</Text> : null}
          <View style={styles.startActions}>
            {reading ? (
              <ActionButton variant="tinted" label={copy.startWhereReading} onPress={() => startAt(reading)} />
            ) : null}
            <ActionButton variant="plain" label={copy.chooseSurah} onPress={() => setChoosing((c) => !c)} />
          </View>
          {choosing
            ? chapters.map((c) => (
                <Pressable
                  key={c.id}
                  accessibilityRole="radio"
                  accessibilityLabel={`${c.id} · ${c.nameSimple}`}
                  accessibilityState={{ checked: false }}
                  onPress={() => startAt(`${c.id}:1`)}
                  style={sheet.row}
                >
                  <Text style={[sheet.rowText, { color: j.ink }]}>{`${c.id} · ${c.nameSimple}`}</Text>
                </Pressable>
              ))
            : null}
        </View>
      )}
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
  return (
    <DailyForm
      learnerId={learner.id}
      current={dailyPortion.data.settings}
      portion={dailyPortion.data.portion ?? null}
    />
  );
}

/** The daily goal: unit and amount, each change saved (stepper taps settle for 600 ms first). */
export default function DailyGoalSheet() {
  return <ProfileSheet title={copy.dailyGoal}>{(l) => <DailyGoal learner={l} />}</ProfileSheet>;
}

const styles = StyleSheet.create({
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  start: { gap: 8 },
  startLabel: { fontFamily: 'Inter-Medium', fontSize: 13 },
  startsAt: { fontFamily: 'Inter-Regular', fontSize: 16 },
  startActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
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
