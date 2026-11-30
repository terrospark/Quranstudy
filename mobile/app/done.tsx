import { router, useNavigation } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../src/ui/AccessibleText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDailyPortionHistory } from '../src/api/family';
import { useActiveLearnerId, useChapters, useMe, useDailyPortions } from '../src/api/queries';
import { copy } from '../src/copy';
import { MAX_RINGS, Ripples } from '../src/features/river/Ripples';
import { ReadingTotals } from '../src/features/read/ReadingTotals';
import { WeekDrops } from '../src/features/river/WeekDrops';
import { GoFurtherList } from '../src/features/session/GoFurtherList';
import { useGoFurther } from '../src/features/session/useGoFurther';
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
  const navigation = useNavigation();
  const further = useGoFurther(activeId);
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
  const keepReading = () => {
    const routes = navigation.getState()?.routes ?? [];
    const under = routes[routes.length - 2];
    const chapter = lastReaderPath?.match(/^\/reader\/(\d+)/)?.[1];
    if (
      chapter &&
      under?.name === 'reader/[chapter]' &&
      String((under.params as { chapter?: string } | undefined)?.chapter) === chapter
    ) {
      // The reader is already underneath: close this screen instead of stacking a second one.
      router.back();
      return;
    }
    router.dismiss();
    if (lastReaderPath) router.push(lastReaderPath as never);
    else router.navigate('/read');
  };
  const unit = state?.settings?.unit ?? 'ayahs';
  const portion = state?.portion ?? null;
  const readToday = unit === 'ayahs' && portion ? portion.done.length : (state?.today.amountDone ?? 0);

  const pending = learners.filter((_, i) => dailyPortions[i]?.data?.today.completed !== true);
  const family =
    learners.length < 2 || !dailyPortions.every((w) => w.data)
      ? null
      : pending.length === 0
        ? copy.allStreamsFlowed(learners.length)
        : copy.waitingFor(pending.map((l) => l.displayName));

  // "Al-Mulk 1 to 10" when the portion sits inside one surah.
  let read: string | null = null;
  if (unit === 'ayahs' && portion) {
    const [fromC, fromV] = portion.from.split(':').map(Number);
    const [toC, toV] = portion.to.split(':').map(Number);
    const name = chapters.data?.find((c) => c.id === fromC)?.nameSimple;
    if (name && fromC === toC && fromV && toV) read = copy.readRange(name, fromV, toV);
  }

  return (
    <ScrollView
      style={{ backgroundColor: j.bg }}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 36, paddingBottom: insets.bottom + 24 },
      ]}
    >
      {!state ? (
        failure ? (
          <ErrorCard error={failure} onRetry={retry} />
        ) : (
          <View accessible accessibilityLabel="Loading" style={styles.loading}>
            <Shimmer width="100%" height={250} radius={20} />
          </View>
        )
      ) : (
        <>
          <Ripples count={Math.min(readToday, MAX_RINGS)} />
          <View style={styles.head}>
            <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
              {copy.portionReadToday(readToday, unit)}
            </Text>
            {read && <Text style={[styles.sub, { color: j.soft }]}>{read}</Text>}
          </View>
          <View style={[styles.card, { backgroundColor: j.surface, borderColor: j.outline }]}>
            <Text style={[styles.longest, { color: j.soft }]}>{copy.statThisWeek}</Text>
            <View style={styles.cardRow}>
              <Text style={[styles.streak, { color: j.ink }]}>
                {state.streak.current === 1 ? copy.firstDay : copy.streakDays(state.streak.current)}
              </Text>
              <Text style={[styles.longest, { color: j.soft }]}>{copy.longest(state.streak.longest)}</Text>
            </View>
            {history.data && <WeekDrops days={history.data} />}
          </View>
          <ReadingTotals learnerId={activeId} />
          <GoFurtherList
            steps={further?.steps ?? []}
            lesson={lesson}
            onStep={(kind) => further?.open(kind)}
            onLesson={() => {
              if (!lesson) return;
              router.dismiss();
              router.push(`/practice/lesson?id=${lesson.id}`);
            }}
          />
          {family && (
            <View style={[styles.family, { borderColor: j.outline }]}>
              <Text style={[styles.familyText, { color: j.ink }]}>{family}</Text>
            </View>
          )}
        </>
      )}
      <View style={styles.buttons}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.done}
          onPress={() => router.back()}
          style={[styles.primary, { backgroundColor: j.buttonFill }]}
        >
          <Text style={[styles.primaryText, { color: j.buttonInk }]}>{copy.done}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.keepReading}
          onPress={keepReading}
          style={[styles.secondary, { borderColor: j.outline }]}
        >
          <Text style={[styles.secondaryText, { color: j.ink }]}>{copy.keepReading}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: 24,
    gap: 22,
  },
  loading: { alignSelf: 'stretch' },
  head: { alignItems: 'center', gap: 8 },
  title: {
    fontFamily: 'Fraunces-SemiBold',
    fontSize: 28,
    lineHeight: 34,
    textAlign: 'center',
  },
  sub: {
    fontFamily: 'Inter-Regular',
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
  },
  card: {
    alignSelf: 'stretch',
    padding: 16,
    borderRadius: 22,
    borderWidth: 1,
    gap: 12,
  },
  cardRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 8,
  },
  streak: { fontFamily: 'Inter-SemiBold', fontSize: 15, lineHeight: 22 },
  longest: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  family: {
    alignSelf: 'stretch',
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
  },
  familyText: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 21 },
  buttons: { alignSelf: 'stretch', gap: 10, marginTop: 'auto' },
  primary: {
    minHeight: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  secondary: {
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { fontFamily: 'Inter-Medium', fontSize: 15 },
});
