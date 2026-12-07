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
import { ErrorCard } from '../../src/ui/ErrorCard';
import { Icon } from '../../src/ui/icons';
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
/** The amount sits between two fixed buttons: beyond this the row cannot hold it at 320 pt. */
const MAX_SCALE = 1.5;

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
  // Which start pill is lit. Nothing until the Learner picks: the saved start is the line above the pills.
  const [startMode, setStartMode] = useState<'here' | 'surah' | null>(null);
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
      <Text style={[styles.subtitle, { color: j.soft }]}>{copy.portionSubtitle}</Text>
      <View style={styles.group}>
        <Text style={[styles.groupLabel, { color: j.soft }]}>{copy.portionUnit}</Text>
        <SegmentedControl label={copy.portionUnit} options={units()} value={unit} onChange={pickUnit} />
      </View>
      <View style={styles.stepper}>
        <Round label={copy.decreaseAmount} sign="−" disabled={amount <= 1} onPress={() => step(-1)} />
        {/* One line, as on the Portion board: "5 ayat a day". Capped and shrinks to fit, so "300 ayat a day" never clips. */}
        <View accessible accessibilityLabel={copy.amountPerDay(`${amount} ${copy.unitLabel(amount, unit)}`)} style={styles.amountBox}>
          <Text
            testID="portion-amount"
            accessibilityLiveRegion="polite"
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={MAX_SCALE}
            style={[styles.amount, { color: j.ink }]}
          >
            {copy.amountPerDay(`${amount} ${copy.unitLabel(amount, unit)}`)}
          </Text>
        </View>
        <Round label={copy.increaseAmount} sign="+" disabled={amount >= MAX[unit]} onPress={() => step(1)} />
      </View>
      {unit !== 'minutes' && (
        <View style={styles.start}>
          <Text style={[styles.groupLabel, { color: j.soft }]}>{copy.startFrom}</Text>
          {startsAt ? <Text style={[styles.startsAt, { color: j.ink }]}>{startsAt}</Text> : null}
          <View accessibilityRole="radiogroup" accessibilityLabel={copy.startFrom} style={styles.startActions}>
            {reading ? (
              <Pill
                label={copy.startWhereReading}
                on={startMode === 'here'}
                onPress={() => {
                  setStartMode('here');
                  startAt(reading);
                }}
              />
            ) : null}
            <Pill label={copy.chooseSurah} on={startMode === 'surah'} onPress={() => setStartMode('surah')} />
          </View>
          {startMode === 'surah' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.chooseSurah}
              accessibilityState={{ expanded: choosing }}
              onPress={() => setChoosing((c) => !c)}
              style={styles.linkRow}
            >
              <Text style={[styles.linkText, { color: j.ink }]}>{copy.chooseSurah}</Text>
              <Icon name="chevron" color={j.muted} size={20} />
            </Pressable>
          ) : null}
          {choosing && startMode === 'surah'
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

/** A start choice, as on the Portion board: lit in the accent when chosen, tinted otherwise. */
function Pill({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={[styles.pill, { backgroundColor: on ? j.buttonFill : j.tintFill }]}
    >
      <Text style={[styles.pillText, { color: on ? j.buttonInk : j.tintInk }]}>{label}</Text>
    </Pressable>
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
  subtitle: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 20, marginTop: -6 },
  group: { gap: 8 },
  groupLabel: { fontFamily: 'Inter-Medium', fontSize: 13 },
  start: { gap: 8 },
  startsAt: { fontFamily: 'Inter-Regular', fontSize: 16 },
  startActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, justifyContent: 'center' },
  pillText: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  linkText: { flex: 1, fontFamily: 'Inter-Medium', fontSize: 15 },
  round: {
    minWidth: 48,
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sign: { fontFamily: 'Inter-SemiBold', fontSize: 22 },
  amountBox: { flex: 1, minWidth: 0, alignItems: 'center' },
  amount: { flexShrink: 1, minWidth: 0, textAlign: 'center', fontFamily: 'Inter-SemiBold', fontSize: 16, lineHeight: 22 },
});
