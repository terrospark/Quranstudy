import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { localDate } from '../../api/dates';
import { useChapters } from '../../api/queries';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useLanguageCode } from '../../i18n/store';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Card } from '../../ui/primitives/Card';
import { Segmented } from '../../ui/Segmented';
import { Stepper } from '../hifzTest/TestSetup';
import { MAX_PASSAGE_AYAT } from '../recite/recitePassage';
import { METHOD_SIZE, type MethodId } from './methods';
import { planDate } from './planDate';
import { planDates, splitIntoPortions, type Weekday, type WeekdayPlan } from './weekdayPlan';

const WEEK: readonly Weekday[] = [0, 1, 2, 3, 4, 5, 6];
const PREVIEW_ROWS = 5;
const DEFAULT_CHAPTER = 1;
const DEFAULT_PER_DAY = 3;

const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi);

const METHOD_LABEL: Record<MethodId, () => string> = {
  threeByThree: () => copy.methodThreeByThree,
  kuttab: () => copy.methodKuttab,
  counter: () => copy.methodCounter,
};

/**
 * Plan new ayat of one surah over the weekdays the Learner picks: the surah and ayat, the days,
 * how many ayat a day, and the method, with a preview of the first Daily Portions and their dates.
 */
export function WeekdayPlanSetup({
  initial,
  onSave,
  onRemove,
}: {
  initial: WeekdayPlan | null;
  onSave: (plan: WeekdayPlan) => void;
  onRemove: () => void;
}) {
  const j = useJariya();
  const chapters = useChapters();
  const locale = useLanguageCode();
  const [chapter, setChapter] = useState(initial?.chapter ?? DEFAULT_CHAPTER);
  const [rawFrom, setFrom] = useState(initial?.from ?? 1);
  const [rawTo, setTo] = useState(initial?.to ?? 7);
  const [weekdays, setWeekdays] = useState<Weekday[]>(initial?.weekdays ?? []);
  const [perDay, setPerDay] = useState(initial?.perDay ?? DEFAULT_PER_DAY);
  const [method, setMethod] = useState<MethodId>(initial?.method ?? 'threeByThree');
  const [picking, setPicking] = useState(false);

  const info = chapters.data?.find((c) => c.id === chapter);
  const surahName = info?.nameSimple ?? copy.surahNumber(chapter);
  // Until the surah list arrives, stay within what was asked for.
  const count = info?.versesCount ?? Math.max(initial?.to ?? 1, initial?.from ?? 1, rawTo, rawFrom);
  // Derived, so a late surah list or a pressed stepper can never leave a range outside the surah.
  const from = clamp(rawFrom, 1, count);
  const to = clamp(rawTo, from, count);

  // A portion is never bigger than the method's run, so the stepper stops there.
  const perDayMax = Math.min(METHOD_SIZE[method], MAX_PASSAGE_AYAT);
  const perDayShown = clamp(perDay, 1, perDayMax);

  const toggleDay = (d: Weekday) => {
    void haptics.select();
    setWeekdays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d].sort((a, b) => a - b)));
  };
  const pickSurah = (id: number, versesCount: number) => {
    void haptics.select();
    setChapter(id);
    setFrom(1);
    setTo(Math.min(7, versesCount));
    setPicking(false);
  };

  const draft = { chapter, from, to, perDay: perDayShown, weekdays, method };
  const portions = splitIntoPortions(draft);
  const today = localDate();
  const dates = planDates(weekdays, today, Math.min(PREVIEW_ROWS, portions.length));
  const canSave = weekdays.length > 0;

  const confirmRemove = () =>
    Alert.alert(copy.planRemove, copy.planRemoveBody, [
      { text: copy.cancel, style: 'cancel' },
      { text: copy.planRemove, style: 'destructive', onPress: onRemove },
    ]);

  return (
    <View style={styles.stack}>
      <Card style={styles.card}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${copy.planSurah}, ${surahName}`}
          accessibilityState={{ expanded: picking }}
          onPress={() => setPicking((p) => !p)}
          style={[styles.surahButton, { borderColor: j.outline, backgroundColor: j.surface }]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.range, { color: j.ink }]}>
            {surahName}
          </Text>
        </Pressable>
        {picking && chapters.data ? (
          <View style={styles.list}>
            {chapters.data.map((c) => (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                accessibilityLabel={c.nameSimple}
                accessibilityState={{ selected: c.id === chapter }}
                onPress={() => pickSurah(c.id, c.versesCount)}
                style={styles.surahRow}
              >
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rowText, { color: c.id === chapter ? j.ink : j.soft }]}>
                  {c.nameSimple}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.range, { color: j.ink }]}>
          {copy.planPortion(surahName, from, to)}
        </Text>
        <Stepper label={copy.hifzTestFrom} value={from} min={1} max={count} onChange={setFrom} />
        <Stepper label={copy.hifzTestTo} value={to} min={from} max={count} onChange={setTo} />
      </Card>

      <View style={styles.block}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: j.soft }]}>
          {copy.planDays}
        </Text>
        <View style={styles.days}>
          {WEEK.map((d) => {
            const on = weekdays.includes(d);
            return (
              <Pressable
                key={d}
                accessibilityRole="checkbox"
                accessibilityLabel={copy.weekdayShort(d)}
                accessibilityState={{ checked: on }}
                onPress={() => toggleDay(d)}
                style={[styles.day, { borderColor: j.outline, backgroundColor: on ? j.buttonFill : j.surface }]}
              >
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.dayText, { color: on ? j.buttonInk : j.ink }]}>
                  {copy.weekdayShort(d)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {perDayMax > 1 ? (
        <Card style={styles.card}>
          <Stepper label={copy.planPerDay} value={perDayShown} min={1} max={perDayMax} onChange={setPerDay} />
        </Card>
      ) : null}

      <Segmented
        label={copy.planMethod}
        hideLabel
        options={(Object.keys(METHOD_LABEL) as MethodId[]).map((m) => ({ value: m, label: METHOD_LABEL[m]() }))}
        value={method}
        onChange={setMethod}
      />

      {dates.length > 0 ? (
        <Card style={styles.card}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.range, { color: j.ink }]}>
            {copy.planNextOn(planDate(dates[0], locale))}
          </Text>
          {dates.map((date, i) => {
            const keys = portions[i].verseKeys;
            const first = Number(keys[0].split(':')[1]);
            const last = Number(keys[keys.length - 1].split(':')[1]);
            return (
              <View key={date} style={styles.previewRow}>
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rowText, { color: j.soft }]}>
                  {planDate(date, locale)}
                </Text>
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rowText, { color: j.ink }]}>
                  {copy.planPortion(surahName, first, last)}
                </Text>
              </View>
            );
          })}
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rowText, { color: j.muted }]}>
            {copy.planPortionsLeft(portions.length)}
          </Text>
        </Card>
      ) : null}

      <ActionButton
        label={copy.planSave}
        variant="filled"
        disabled={!canSave}
        onPress={() => onSave({ ...draft, startOn: today })}
      />
      {initial ? <ActionButton label={copy.planRemove} variant="plain" onPress={confirmRemove} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16 },
  card: { padding: 16, gap: 8 },
  block: { gap: 8 },
  label: { fontFamily: 'Inter-Medium', fontSize: 14, lineHeight: 20 },
  range: { fontFamily: 'Inter-SemiBold', fontSize: 17, lineHeight: 24 },
  surahButton: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, justifyContent: 'center' },
  list: { gap: 0 },
  surahRow: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14 },
  rowText: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 22 },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  day: { minHeight: 48, minWidth: 48, paddingHorizontal: 8, borderWidth: 1, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontFamily: 'Inter-Medium', fontSize: 14, lineHeight: 20 },
  previewRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
});
