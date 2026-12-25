import { router } from '../src/navigation/router';
import { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../src/ui/AccessibleText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { localDate } from '../src/api/dates';
import { useDailyPortionHistory } from '../src/api/family';
import { useActiveLearnerId, useChapters, useMe, useDailyPortions } from '../src/api/queries';
import { useRoot, useRootOfTheDay } from '../src/api/roots';
import { copy } from '../src/copy';
import { chapterOfPath } from '../src/features/roots/useRootOfTheDayCard';
import { AyahMarks } from '../src/features/session/AyahMarks';
import { waysDone } from '../src/features/portion/doneModel';
import { openMemorizePortion } from '../src/features/portion/openMemorizePortion';
import { continuePath } from '../src/features/river/portionCard';
import { openReadPortion } from '../src/features/portion/openReadPortion';
import { doneText } from '../src/features/session/doneText';
import { DoneWeek } from '../src/features/session/DoneWeek';
import { GoFurtherList } from '../src/features/session/GoFurtherList';
import { lessonRoute } from '../src/features/today/NextLessonCard';
import { useTodayCards } from '../src/features/today/useTodayCards';
import { haptics } from '../src/haptics';
import { ErrorCard } from '../src/ui/ErrorCard';
import { Shimmer } from '../src/ui/Shimmer';
import { useReaderPosition } from '../src/state/readerPosition';
import { useJariya } from '../src/theme/theme';

const WEEK = 7;

/** Today's portion is read: what was read, the streak, and what else is on offer today. */
export default function Done() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const me = useMe();
  const activeId = useActiveLearnerId();
  const learners = me.data?.learners ?? [];
  const dailyPortions = useDailyPortions(learners.map((l) => l.id));
  const history = useDailyPortionHistory(activeId, WEEK);
  const chapters = useChapters();
  const lastReaderPath = useReaderPosition((s) => s.lastReaderPath);
  // The same root Today offers, and how often it appears (known once the root itself has loaded).
  const rootOfDay = useRootOfTheDay(chapterOfPath(lastReaderPath), localDate());
  const rootLetters = rootOfDay.data?.letters ?? '';
  const rootDetail = useRoot(rootLetters);
  const root = rootLetters ? { letters: rootLetters, count: rootDetail.data?.occurrences ?? null } : null;
  useEffect(() => {
    void haptics.success();
  }, []);

  const activeDailyPortion = activeId ? dailyPortions[learners.findIndex((l) => l.id === activeId)] : undefined;
  const state = activeDailyPortion?.data;
  const { lesson } = useTodayCards(activeId, state);
  const failure = me.data ? (activeDailyPortion?.error ?? null) : me.error;
  const retry = () => {
    if (!me.data) void me.refetch();
    dailyPortions.forEach((w) => void w.refetch());
  };
  const unit = state?.settings?.unit ?? 'ayahs';
  const portion = state?.portion ?? null;
  const readToday = unit === 'ayahs' && portion ? portion.done.length : (state?.today.amountDone ?? 0);

  // The Learner reading this screen is never one of those waited for, even while their day still syncs.
  const isPending = (i: number) => dailyPortions[i]?.data?.today.completed !== true;
  const pending = learners.filter((l, i) => l.id !== activeId && isPending(i));
  const activePending = learners.some((l, i) => l.id === activeId && isPending(i));
  const family =
    learners.length < 2 || !dailyPortions.every((w) => w.data)
      ? null
      : pending.length === 0
        ? activePending
          ? null
          : copy.allStreamsFlowed(learners.length)
        : copy.waitingFor(pending.map((l) => l.displayName));

  // "Al-Mulk, ayat 1 to 10" when the portion sits inside one surah; one numbered mark per ayah read.
  let read: string | null = null;
  let marks: number[] = [];
  if (unit === 'ayahs' && portion) {
    const [fromC, fromV] = portion.from.split(':').map(Number);
    const [toC, toV] = portion.to.split(':').map(Number);
    const name = chapters.data?.find((c) => c.id === fromC)?.nameSimple;
    if (name && fromC === toC && fromV && toV) read = doneText.range(name, fromV, toV);
    marks = portion.done.map((key) => Number(key.split(':')[1])).filter((n) => n > 0);
  }

  // A Daily Portion that is not read-only says which way finished the day, and offers the other as an extra.
  const ways = state?.settings && state.settings.ways !== 'read' ? waysDone(state, chapters.data ?? []) : null;
  if (ways) {
    read = ways.range;
    marks = ways.marks;
  }
  const openExtra = () => {
    if (!ways?.extra || !state) return;
    void haptics.select();
    if (ways.extra.way === 'memorize') {
      router.dismiss();
      openMemorizePortion(state);
    } else {
      router.dismiss();
      openReadPortion(state.portion ? continuePath(state.portion) : '/reader/1');
    }
  };

  return (
    <ScrollView
      style={{ backgroundColor: j.bg }}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 36, paddingBottom: insets.bottom + 32 },
      ]}
    >
      <View style={styles.column}>
        {!state ? (
          failure ? (
            <ErrorCard error={failure} onRetry={retry} />
          ) : (
            <View accessible accessibilityLabel={copy.readLoading} style={styles.loading}>
              <Shimmer width="100%" height={250} radius={20} />
            </View>
          )
        ) : (
          <>
            <View style={styles.head}>
              {read && <Text style={[styles.sub, { color: j.soft }]}>{read}</Text>}
              <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
                {ways ? ways.headline : copy.portionReadToday(readToday, unit)}
              </Text>
              {ways?.by ? (
                <Text testID="done-by" style={[styles.sub, { color: j.soft }]}>
                  {ways.by}
                </Text>
              ) : null}
            </View>
            <AyahMarks numbers={marks} />
            <DoneWeek
              days={history.data}
              today={state.today.date}
              todayDone={state.today.completed}
              note={state.streak.current === 1 ? copy.firstDay : copy.streakDays(state.streak.current)}
            />
            {ways?.extra ? (
              <Pressable
                testID="done-extra"
                accessibilityRole="button"
                accessibilityLabel={ways.extra.label}
                onPress={openExtra}
                style={({ pressed }) => [styles.extra, { borderColor: j.outline }, pressed && styles.pressed]}
              >
                <Text style={[styles.extraText, { color: j.ink }]}>{ways.extra.label}</Text>
              </Pressable>
            ) : null}
            <GoFurtherList
              lesson={lesson}
              root={root}
              onLesson={() => {
                if (!lesson) return;
                router.dismiss();
                router.push(lessonRoute(lesson) as never);
              }}
              onRecite={() => {
                router.dismiss();
                router.navigate('/(tabs)/memorize');
              }}
              onRoot={() => {
                router.dismiss();
                router.push(`/root/${encodeURIComponent(rootLetters)}`);
              }}
            />
            {family && (
              <View style={[styles.family, { borderColor: j.outline }]}>
                <Text style={[styles.familyText, { color: j.ink }]}>{family}</Text>
              </View>
            )}
          </>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={doneText.doneToday}
          onPress={() => router.back()}
          style={({ pressed }) => [styles.primary, { backgroundColor: j.buttonFill }, pressed && styles.pressed]}
        >
          <Text style={[styles.primaryText, { color: j.buttonInk }]}>{doneText.doneToday}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 20 },
  // One column, capped so the marks and rows do not stretch across an iPad.
  column: { flexGrow: 1, width: '100%', maxWidth: 560, gap: 22 },
  loading: { alignSelf: 'stretch' },
  head: { alignItems: 'center', gap: 6 },
  title: {
    fontFamily: 'Fraunces-SemiBold',
    fontSize: 32,
    lineHeight: 37,
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  sub: {
    fontFamily: 'Inter-Regular',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  family: {
    alignSelf: 'stretch',
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
  },
  familyText: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 21 },
  primary: {
    alignSelf: 'stretch',
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 'auto',
  },
  extra: { alignSelf: 'stretch', minHeight: 52, borderRadius: 26, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  extraText: { fontFamily: 'Inter-SemiBold', fontSize: 16, textAlign: 'center' },
  pressed: { opacity: 0.85 },
  primaryText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
});
