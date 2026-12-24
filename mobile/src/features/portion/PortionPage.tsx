import { useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ThemedSwitch } from '../../ui/ThemedSwitch';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useSetDailyPortion } from '../../api/family';
import { useActiveLearnerId, useDailyPortion, useMe } from '../../api/queries';
import type { DailyPortionSettings, DailyPortionSlice, DailyPortionUnit, MemorizeUnit } from '../../api/types';
import { copy } from '../../copy';
import { router } from '../../navigation/router';
import { useReaderPosition } from '../../state/readerPosition';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { SegmentedControl } from '../../ui/native/SegmentedControl';
import { SheetError, SheetLoading } from '../family/ProfileSheet';
import { sheet } from '../reader/sheetStyles';
import { AmountStepper, StartPicker, WayCard } from './PortionControls';
import { draftSummary, memorizesIn, paceLine, readsIn } from './portionDraft';
import { usePortionDraft } from './usePortionDraft';
import { MEMORIZE_MAX, READ_MAX } from './ways';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

const readUnits = (withMinutes: boolean) =>
  [
    { value: 'ayahs', label: copy.unitAyat },
    { value: 'pages', label: copy.unitPages },
    { value: 'juz', label: copy.unitJuz },
    ...(withMinutes ? [{ value: 'minutes', label: copy.unitMinutes }] : []),
  ] as { value: DailyPortionUnit; label: string }[];
const memorizeUnits = () =>
  [
    { value: 'ayahs', label: copy.unitAyat },
    { value: 'pages', label: copy.unitPages },
  ] as { value: MemorizeUnit; label: string }[];

function Section({ title, children, testID }: { title: string; children: React.ReactNode; testID?: string }) {
  const j = useJariya();
  return (
    <View testID={testID} style={[styles.section, { backgroundColor: j.bg, borderColor: j.cardBorder }]}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: j.ink }]}>
        {title}
      </Text>
      {children}
    </View>
  );
}

function PortionForm({
  learnerId,
  current,
  read,
  memorize,
}: {
  learnerId: string;
  current: DailyPortionSettings | null;
  read: DailyPortionSlice | null;
  memorize: DailyPortionSlice | null;
}) {
  const j = useJariya();
  const readerPath = useReaderPosition((s) => s.lastReaderPath);
  const setDailyPortion = useSetDailyPortion(learnerId);
  const m = usePortionDraft(current, setDailyPortion.mutateAsync, leave);
  const d = m.draft;
  const reads = readsIn(d.ways);
  const memorizes = memorizesIn(d.ways);
  const readPace = paceLine('read', d);
  const memorizePace = paceLine('memorize', d);

  return (
    <>
      <Text style={[styles.subtitle, { color: j.soft }]}>{copy.portionSubtitle}</Text>

      <View accessibilityRole="radiogroup" accessibilityLabel={copy.portionWayHeading} style={styles.ways}>
        <Text accessibilityRole="header" style={[styles.question, { color: j.ink }]}>
          {copy.portionWayHeading}
        </Text>
        <WayCard testID="way-read" title={copy.portionWayRead} hint={copy.portionWayReadHint} on={d.ways === 'read'} onPress={() => m.setWays('read')} />
        <WayCard testID="way-memorize" title={copy.portionWayMemorize} hint={copy.portionWayMemorizeHint} on={d.ways === 'memorize'} onPress={() => m.setWays('memorize')} />
        <WayCard testID="way-either" title={copy.portionWayEither} hint={copy.portionWayEitherHint} on={d.ways === 'either'} onPress={() => m.setWays('either')} />
      </View>

      {reads ? (
        <Section title={copy.portionReadingHeading} testID="section-read">
          <SegmentedControl
            label={copy.portionReadUnit}
            // Minutes cannot be told apart from memorizing, so they are offered for plain reading only.
            options={readUnits(d.ways === 'read')}
            value={d.unit}
            onChange={m.setReadUnit}
          />
          <AmountStepper
            testID="portion-amount"
            amount={d.amount}
            unitLabel={copy.unitLabel(d.amount, d.unit)}
            max={READ_MAX[d.unit]}
            decreaseLabel={copy.decreaseAmount}
            increaseLabel={copy.increaseAmount}
            onStep={m.stepRead}
          />
          {readPace ? <Text style={[styles.pace, { color: j.soft }]}>{readPace}</Text> : null}
          {d.unit !== 'minutes' ? (
            <StartPicker startsAt={read?.from ?? null} readerPath={readerPath} onPick={m.startReadAt} />
          ) : null}
        </Section>
      ) : null}

      {memorizes ? (
        <Section title={copy.portionMemorizingHeading} testID="section-memorize">
          <SegmentedControl label={copy.portionMemorizeUnit} options={memorizeUnits()} value={d.memorizeUnit} onChange={m.setMemorizeUnit} />
          <AmountStepper
            testID="memorize-amount"
            amount={d.memorizeAmount}
            unitLabel={copy.unitLabel(d.memorizeAmount, d.memorizeUnit)}
            max={MEMORIZE_MAX[d.memorizeUnit]}
            decreaseLabel={copy.memorizeDecreaseAmount}
            increaseLabel={copy.memorizeIncreaseAmount}
            onStep={m.stepMemorize}
          />
          {memorizePace ? <Text style={[styles.pace, { color: j.soft }]}>{memorizePace}</Text> : null}
          <Text style={[styles.note, { color: j.soft }]}>{copy.portionMemorizeNote}</Text>
          <StartPicker startsAt={memorize?.from ?? null} onPick={m.startMemorizeAt} />
        </Section>
      ) : null}

      <View testID="section-adhkar" style={[styles.switchRow, { backgroundColor: j.bg, borderColor: j.cardBorder }]}>
        <View style={styles.switchText}>
          <Text style={[styles.switchLabel, { color: j.ink }]}>{copy.portionAdhkarSwitch}</Text>
          <Text style={[styles.note, { color: j.soft }]}>{copy.portionAdhkarHint}</Text>
        </View>
        <ThemedSwitch
          testID="portion-adhkar-switch"
          accessibilityLabel={copy.portionAdhkarSwitch}
          value={d.includeAdhkar}
          onValueChange={m.setAdhkar}
        />
      </View>

      <Text testID="portion-summary" accessibilityLiveRegion="polite" style={[styles.summary, { color: j.ink }]}>
        {draftSummary(d)}
      </Text>
      <SheetError message={m.error} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={current ? copy.saveGoal : copy.setGoal}
        accessibilityState={{ disabled: m.saving || !m.dirty, busy: m.saving }}
        disabled={m.saving || !m.dirty}
        onPress={() => void m.submit()}
        style={[sheet.button, styles.save, { backgroundColor: j.buttonFill, opacity: m.saving || !m.dirty ? 0.6 : 1 }]}
      >
        <Text style={[sheet.buttonText, { color: j.buttonInk }]}>{current ? copy.saveGoal : copy.setGoal}</Text>
      </Pressable>
    </>
  );
}

function PortionLoaded({ learnerId }: { learnerId: string }) {
  const portion = useDailyPortion(learnerId);
  if (!portion.data && portion.error) return <ErrorCard error={portion.error} onRetry={() => void portion.refetch()} />;
  if (!portion.data) return <SheetLoading height={240} />;
  const { settings, portion: read, memorize } = portion.data;
  // Keyed by the saved values, so a refetch after Save (or a first load) starts the draft from what is stored.
  return <PortionForm key={learnerId} learnerId={learnerId} current={settings} read={read ?? null} memorize={memorize ?? null} />;
}

/**
 * "Your Daily Portion": the one page where a Learner chooses how the day is completed (read, memorize or either),
 * how much, and from where. `/portion` and `/family/daily-goal` both render it; `?id=` picks the Learner, else the active one.
 */
export function PortionPage() {
  const j = useJariya();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const active = useActiveLearnerId();
  const me = useMe();
  const learnerId = id ?? active;
  const learner = me.data?.learners.find((l) => l.id === learnerId);
  let body: React.ReactNode;
  if (!me.data && me.error) body = <ErrorCard error={me.error} onRetry={() => void me.refetch()} />;
  else if (!me.data) body = <SheetLoading />;
  else if (!learner) body = <Text style={[sheet.rowText, { color: j.soft }]}>{copy.profileGone}</Text>;
  else body = <PortionLoaded learnerId={learner.id} />;
  return (
    <ScrollView contentContainerStyle={sheet.body} keyboardShouldPersistTaps="handled">
      <Text accessibilityRole="header" style={[sheet.heading, { color: j.ink }]}>
        {copy.portionPageTitle}
      </Text>
      {body}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  subtitle: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 20, marginTop: -6 },
  ways: { gap: 10 },
  question: { fontFamily: 'Inter-SemiBold', fontSize: 17, lineHeight: 22 },
  section: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 14 },
  sectionTitle: { fontFamily: 'Fraunces-SemiBold', fontSize: 20, lineHeight: 26 },
  pace: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 21 },
  note: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  switchRow: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  switchText: { flex: 1, gap: 2 },
  switchLabel: { fontFamily: 'Inter-Medium', fontSize: 16, lineHeight: 22 },
  summary: { fontFamily: 'Inter-Medium', fontSize: 17, lineHeight: 24 },
  save: { minHeight: 56, borderRadius: 28 },
});
