import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { localDate } from '../../api/dates';
import { useActiveLearnerId, useChapters, useHifzSummary } from '../../api/queries';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useLanguageCode } from '../../i18n/store';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { hijriDate } from '../prayer/hijri';
import { usePrayerSettings } from '../prayer/settings';
import {
  SKY_GUTTER,
  SkyButton,
  SkyPage,
  SkyPanel,
  SkyRangeStepper,
  SkySection,
  SkyStepButton,
  useSky,
} from '../orbits/SkyPage';
import type { SkyPalette } from '../orbits/skyPalette';
import { MAX_PASSAGE_AYAT } from '../recite/recitePassage';
import { METHOD_SIZE, type MethodId } from './methods';
import { planDate } from './planDate';
import { FinishStar, MethodDemo, Moon, PaceBeads, useDemoTick, WeekDial } from './PlanVisuals';
import { addDays, planDates, splitIntoPortions, type Weekday, type WeekdayPlan } from './weekdayPlan';

const DEFAULT_CHAPTER = 1;
const DEFAULT_PER_DAY = 3;
/** The journey strip shows this many days at most, then jumps to the finish. */
const JOURNEY_DAYS = 21;
const METHODS: MethodId[] = ['threeByThree', 'kuttab', 'counter'];

const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi);

const METHOD_LABEL: Record<MethodId, () => string> = {
  threeByThree: () => copy.methodThreeByThree,
  kuttab: () => copy.methodKuttab,
  counter: () => copy.methodCounter,
};
const METHOD_ABOUT: Record<MethodId, () => string> = {
  threeByThree: () => copy.methodThreeByThreeAbout,
  kuttab: () => copy.methodKuttabAbout,
  counter: () => copy.methodCounterAbout,
};

const ayahOf = (key: string) => Number(key.split(':')[1]);
const SHORT_DAY: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric' };
const DONE_BY: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' };

interface Night {
  date: string;
  /** The ayat learnt that day, or null on a rest day. */
  ayat: { from: number; to: number } | null;
  hijriDay: number;
}

/** Every day from today to the plan's last learning day, with its ayat (or rest) and Hijri day. */
function journeyOf(
  draft: Omit<WeekdayPlan, 'startOn'>,
  today: string,
  hijriAdjustment: number,
): { nights: Night[]; portionCount: number } {
  const portions = splitIntoPortions(draft);
  if (!draft.weekdays.length || !portions.length) return { nights: [], portionCount: portions.length };
  const dates = planDates(draft.weekdays, today, portions.length);
  const byDate = new Map(dates.map((d, i) => [d, portions[i]]));
  const last = dates[dates.length - 1];
  const nights: Night[] = [];
  for (let d = today; d <= last && nights.length < 400; d = addDays(d, 1)) {
    const p = byDate.get(d);
    const [y, m, day] = d.split('-').map(Number);
    nights.push({
      date: d,
      ayat: p ? { from: ayahOf(p.verseKeys[0]), to: ayahOf(p.verseKeys[p.verseKeys.length - 1]) } : null,
      hijriDay: hijriDate(new Date(y, m - 1, day, 12), hijriAdjustment, 'en').day,
    });
  }
  return { nights, portionCount: portions.length };
}

/**
 * Plan new ayat of one surah on the sky page: a week dial around the surah, how many ayat a day,
 * the method, and the journey of days to the finish.
 */
export function WeekdayPlanSetup({
  initial,
  onSave,
  onRemove,
  onClose,
}: {
  initial: WeekdayPlan | null;
  onSave: (plan: WeekdayPlan) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const sky = useSky();
  const { width } = useWindowDimensions();
  const chapters = useChapters();
  const learnerId = useActiveLearnerId();
  const summary = useHifzSummary(learnerId);
  const locale = useLanguageCode();
  const hijriAdjustment = usePrayerSettings((s) => s.hijriAdjustment);
  const [chapter, setChapter] = useState(initial?.chapter ?? DEFAULT_CHAPTER);
  const [rawFrom, setFrom] = useState(initial?.from ?? 1);
  const [rawTo, setTo] = useState(initial?.to ?? 7);
  const [weekdays, setWeekdays] = useState<Weekday[]>(initial?.weekdays ?? []);
  const [perDay, setPerDay] = useState(initial?.perDay ?? DEFAULT_PER_DAY);
  const [method, setMethod] = useState<MethodId>(initial?.method ?? 'threeByThree');
  const [picking, setPicking] = useState(false);
  const tick = useDemoTick(true);

  const info = chapters.data?.find((c) => c.id === chapter);
  const surahName = info?.nameSimple ?? copy.surahNumber(chapter);
  // Until the surah list arrives, stay within what was asked for.
  const count = info?.versesCount ?? Math.max(initial?.to ?? 1, initial?.from ?? 1, rawTo, rawFrom);
  // Derived, so a late surah list or a pressed stepper can never leave a range outside the surah.
  const from = clamp(rawFrom, 1, count);
  const to = clamp(rawTo, from, count);
  const held = info ? Math.min(1, (summary.data?.chapters[chapter]?.memorized ?? 0) / info.versesCount) : 0;

  // A portion is never bigger than the method's run, so the stepper stops there.
  const perDayMax = Math.min(METHOD_SIZE[method], MAX_PASSAGE_AYAT);
  const perDayShown = clamp(perDay, 1, perDayMax);

  const toggleDay = (d: Weekday) =>
    setWeekdays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d].sort((a, b) => a - b)));
  const pickSurah = (id: number, versesCount: number) => {
    void haptics.select();
    setChapter(id);
    setFrom(1);
    setTo(Math.min(7, versesCount));
    setPicking(false);
  };

  const draft = { chapter, from, to, perDay: perDayShown, weekdays, method };
  const today = localDate();
  const canSave = weekdays.length > 0;

  const { nights, portionCount } = journeyOf(draft, today, hijriAdjustment);
  const finish = nights[nights.length - 1];
  const shown = nights.length > JOURNEY_DAYS ? [...nights.slice(0, JOURNEY_DAYS - 1), finish] : nights;

  const confirmRemove = () =>
    Alert.alert(copy.planRemove, copy.planRemoveBody, [
      { text: copy.cancel, style: 'cancel' },
      { text: copy.planRemove, style: 'destructive', onPress: onRemove },
    ]);

  const dial = Math.min(width - SKY_GUTTER * 2, 320);
  const styles = makeStyles(sky);
  const portionText = (a: { from: number; to: number }) => (a.from === a.to ? `${a.from}` : `${a.from}–${a.to}`);

  return (
    <SkyPage
      eyebrow={copy.skyEyebrowPlan}
      title={copy.planTitle}
      onClose={onClose}
      testID="weekday-plan"
      dock={
        <SkyButton
          label={initial ? copy.planSave : copy.planStart}
          onPress={() => onSave({ ...draft, startOn: today })}
          disabled={!canSave}
          sky={sky}
          testID="plan-save"
        />
      }
    >
      <View style={styles.dialWrap}>
        <WeekDial
          size={dial}
          weekdays={weekdays}
          dayLabel={(d) => copy.weekdayShort(d)}
          onToggle={toggleDay}
          range={{ start: (from - 1) / count, end: to / count }}
          held={held}
          sky={sky}
        >
          {info?.nameArabic ? (
            <Text
              style={styles.arabic}
              maxFontSizeMultiplier={1.2}
              accessible={false}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {info.nameArabic}
            </Text>
          ) : null}
          <Text style={styles.centreSub} maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={2}>
            {copy.planPortion(surahName, from, to)}
          </Text>
          <Text style={styles.centreWhen} maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={2}>
            {finish ? copy.planDoneBy(planDate(finish.date, locale, DONE_BY)) : copy.planPickDays}
          </Text>
        </WeekDial>
      </View>

      <SkyPanel sky={sky} style={styles.rangePanel}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${copy.planSurah}, ${surahName}`}
          accessibilityState={{ expanded: picking }}
          onPress={() => setPicking((p) => !p)}
          style={({ pressed }) => [styles.surahRowTop, pressed && styles.pressed]}
        >
          <Text style={styles.surahName} maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1}>
            {surahName}
          </Text>
          <Text style={styles.link} maxFontSizeMultiplier={MAX_FONT_SCALE}>
            {copy.planChangeSurah}
          </Text>
        </Pressable>
        {picking && chapters.data ? (
          <ScrollView style={styles.list} nestedScrollEnabled>
            {chapters.data.map((c) => (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                accessibilityLabel={c.nameSimple}
                accessibilityState={{ selected: c.id === chapter }}
                onPress={() => pickSurah(c.id, c.versesCount)}
                style={({ pressed }) => [styles.listRow, pressed && styles.pressed]}
              >
                <Text style={[styles.listNum, { color: sky.soft }]} maxFontSizeMultiplier={MAX_FONT_SCALE}>
                  {c.id}
                </Text>
                <Text
                  style={[styles.listName, { color: c.id === chapter ? sky.ink : sky.soft }]}
                  maxFontSizeMultiplier={MAX_FONT_SCALE}
                  numberOfLines={1}
                >
                  {c.nameSimple}
                </Text>
                <Text style={styles.listArabic} maxFontSizeMultiplier={1.2} accessible={false}>
                  {c.nameArabic}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
        <View style={[styles.hairline, { backgroundColor: sky.line }]} />
        <SkyRangeStepper label={copy.hifzTestFrom} value={from} min={1} max={to} onChange={setFrom} sky={sky} />
        <SkyRangeStepper label={copy.hifzTestTo} value={to} min={from} max={count} onChange={setTo} sky={sky} />
      </SkyPanel>

      {perDayMax > 1 ? (
        <>
          <SkySection
            label={copy.planEachDay}
            note={`${copy.planNewAyat(perDayShown)} · ${copy.planAboutMinutes(perDayShown * 3 + 1)}`}
            sky={sky}
          />
          <SkyPanel sky={sky} style={styles.pace}>
            <SkyStepButton
              sign={-1}
              label={copy.planPerDay}
              disabled={perDayShown <= 1}
              onPress={() => setPerDay(perDayShown - 1)}
              sky={sky}
            />
            <PaceBeads count={perDayShown} sky={sky} />
            <SkyStepButton
              sign={1}
              label={copy.planPerDay}
              disabled={perDayShown >= perDayMax}
              onPress={() => setPerDay(perDayShown + 1)}
              sky={sky}
            />
          </SkyPanel>
        </>
      ) : null}

      <SkySection label={copy.planHowYouLearn} sky={sky} />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.bleed}
        contentContainerStyle={styles.carousel}
        accessibilityRole="radiogroup"
        accessibilityLabel={copy.planMethod}
      >
        {METHODS.map((m) => {
          const on = m === method;
          return (
            <Pressable
              key={m}
              accessibilityRole="radio"
              accessibilityLabel={METHOD_LABEL[m]()}
              accessibilityHint={METHOD_ABOUT[m]()}
              accessibilityState={{ checked: on }}
              onPress={() => {
                void haptics.select();
                setMethod(m);
              }}
              style={({ pressed }) => [
                styles.method,
                { backgroundColor: sky.panel, borderColor: on ? sky.button : sky.panelEdge },
                on && styles.methodOn,
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.stage, { backgroundColor: sky.chip }]}>
                <MethodDemo method={m} tick={on ? tick : null} sky={sky} />
              </View>
              <Text style={styles.methodTitle} maxFontSizeMultiplier={MAX_FONT_SCALE}>
                {METHOD_LABEL[m]()}
              </Text>
              <Text style={styles.methodAbout} maxFontSizeMultiplier={MAX_FONT_SCALE}>
                {METHOD_ABOUT[m]()}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <SkySection
        label={copy.planJourney}
        note={nights.length ? copy.planLearningDays(portionCount) : undefined}
        sky={sky}
      />
      {shown.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.bleed}
          contentContainerStyle={styles.journey}
        >
          {shown.map((n, i) => {
            const last = i === shown.length - 1;
            const label = n.ayat ? copy.planPortion(surahName, n.ayat.from, n.ayat.to) : copy.planRest;
            return (
              <View
                key={n.date}
                accessible
                accessibilityLabel={`${planDate(n.date, locale)}, ${last ? `${copy.planFinish}, ` : ''}${label}`}
                style={styles.night}
              >
                <View
                  style={[
                    styles.thread,
                    { backgroundColor: sky.line },
                    i === 0 && styles.threadFirst,
                    last && styles.threadLast,
                  ]}
                />
                <Text style={[styles.nightDate, { color: sky.soft }]} maxFontSizeMultiplier={1.3} numberOfLines={1}>
                  {planDate(n.date, locale, SHORT_DAY)}
                </Text>
                <View style={styles.moon}>
                  {last ? <FinishStar sky={sky} /> : <Moon hijriDay={n.hijriDay} sky={sky} />}
                </View>
                <Text
                  style={[
                    styles.nightAyat,
                    { color: last ? sky.gold : n.ayat ? sky.ink : sky.soft },
                    !n.ayat && styles.nightRest,
                  ]}
                  maxFontSizeMultiplier={1.3}
                  numberOfLines={1}
                >
                  {n.ayat ? portionText(n.ayat) : copy.planRest}
                </Text>
              </View>
            );
          })}
        </ScrollView>
      ) : (
        <SkyPanel sky={sky}>
          <Text style={styles.note} maxFontSizeMultiplier={MAX_FONT_SCALE}>
            {copy.planPickDays}
          </Text>
        </SkyPanel>
      )}
      <Text style={[styles.note, styles.journeyNote]} maxFontSizeMultiplier={MAX_FONT_SCALE}>
        {copy.planJourneyNote}
      </Text>

      {initial ? (
        <Pressable
          accessibilityRole="button"
          onPress={confirmRemove}
          hitSlop={8}
          style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
        >
          <Text style={[styles.removeText, { color: sky.soft }]} maxFontSizeMultiplier={MAX_FONT_SCALE}>
            {copy.planRemove}
          </Text>
        </Pressable>
      ) : null}
    </SkyPage>
  );
}

const makeStyles = (sky: SkyPalette) =>
  StyleSheet.create({
    pressed: { opacity: 0.7 },
    dialWrap: { alignItems: 'center', marginTop: 18 },
    arabic: {
      fontFamily: 'AmiriQuran',
      fontSize: 40,
      lineHeight: 64,
      color: sky.gold,
      textAlign: 'center',
      writingDirection: 'rtl',
    },
    centreSub: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18, color: sky.soft, textAlign: 'center' },
    centreWhen: {
      fontFamily: 'Inter-SemiBold',
      fontSize: 15,
      lineHeight: 20,
      color: sky.ink,
      textAlign: 'center',
      marginTop: 6,
    },
    rangePanel: { marginTop: 18, paddingVertical: 6 },
    surahRowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 52 },
    surahName: { flex: 1, fontFamily: 'Inter-SemiBold', fontSize: 16, lineHeight: 22, color: sky.ink },
    link: { fontFamily: 'Inter-SemiBold', fontSize: 14, lineHeight: 20, color: sky.ink, textDecorationLine: 'underline' },
    list: { maxHeight: 300 },
    listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
    listNum: { width: 28, fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
    listName: { flex: 1, fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 20 },
    listArabic: { fontFamily: 'AmiriQuran', fontSize: 18, lineHeight: 30, color: sky.gold },
    hairline: { height: StyleSheet.hairlineWidth, marginVertical: 4 },
    pace: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
    bleed: { marginHorizontal: -SKY_GUTTER },
    carousel: { paddingHorizontal: SKY_GUTTER, gap: 12, paddingVertical: 4 },
    method: { width: 228, borderRadius: 24, borderWidth: 2, padding: 14, gap: 6 },
    methodOn: {},
    stage: { height: 64, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
    methodTitle: { fontFamily: 'Inter-SemiBold', fontSize: 15.5, lineHeight: 21, color: sky.ink },
    methodAbout: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18, color: sky.soft },
    journey: { paddingHorizontal: SKY_GUTTER, paddingVertical: 4 },
    night: { width: 64, alignItems: 'center' },
    // Centred on the moon: date line (20) + moon margin (6) + half the moon (12).
    thread: { position: 'absolute', top: 20 + 6 + 12 - 1, left: 0, right: 0, height: 2 },
    threadFirst: { left: 32 },
    threadLast: { right: 32 },
    nightDate: { fontFamily: 'Inter-SemiBold', fontSize: 11.5, lineHeight: 20 },
    moon: { marginTop: 6, width: 24, height: 24 },
    nightAyat: {
      fontFamily: 'Inter-SemiBold',
      fontSize: 13,
      lineHeight: 18,
      marginTop: 8,
      fontVariant: ['tabular-nums'],
    },
    nightRest: { fontFamily: 'Inter-Regular' },
    note: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 19, color: sky.soft, textAlign: 'center' },
    journeyNote: { marginTop: 12, paddingHorizontal: 8 },
    remove: { alignSelf: 'center', marginTop: 24, minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
    removeText: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20, textDecorationLine: 'underline' },
  });
