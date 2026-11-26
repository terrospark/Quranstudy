import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { useFamilyWeek, useDailyPortionHistory } from '../../src/api/family';
import { useHifzDue } from '../../src/api/hifz';
import { useActiveLearnerId, useHifzSummary, useMe, useReflection, useDailyPortions } from '../../src/api/queries';
import { usePlayer } from '../../src/audio/player';
import { copy } from '../../src/copy';
import { streamFill } from '../../src/features/river/fill';
import { RIVER_HEIGHT } from '../../src/features/river/layout';
import { RiverView } from '../../src/features/river/RiverView';
import { WeekDrops } from '../../src/features/river/WeekDrops';
import { YourStreamCard } from '../../src/features/river/YourStreamCard';
import { SessionButton } from '../../src/features/session/SessionButton';
import { RootOfTheDayCard } from '../../src/features/roots/RootOfTheDayCard';
import { MemorizeCard } from '../../src/features/today/MemorizeCard';
import { ReflectionCard } from '../../src/features/today/ReflectionCard';
import { TodayHeader } from '../../src/features/today/TodayHeader';
import { haptics } from '../../src/haptics';
import { useLearner } from '../../src/state/learner';
import { dayBand } from '../../src/theme/palettes';
import { useJariya } from '../../src/theme/theme';
import { ErrorCard } from '../../src/ui/ErrorCard';
import { Icon, type IconName } from '../../src/ui/icons';
import { LargeTitle } from '../../src/ui/LargeTitle';
import { Card } from '../../src/ui/primitives/Card';
import { withAlpha } from '../../src/theme/contrast';
import { useTabContentInset } from '../../src/ui/NowPlaying';
import { OrnamentDivider } from '../../src/ui/OrnamentDivider';
import { ProfileButton } from '../../src/ui/ProfileButton';
import { useReaderPosition } from '../../src/state/readerPosition';
import { ShimmerList } from '../../src/ui/Shimmer';
import { rippleRefreshControl } from '../../src/ui/ripple/RippleRefresh';
import { TodaySwift } from '../../src/screens/today/TodaySwift';
import { swiftUIScreens } from '../../src/ui/swift/available';
import { GuestAccountCard, GuestNudgeCard } from '../../src/features/guest/GuestCards';
import { useIsGuest } from '../../src/state/auth';
import { PrayerCard } from '../../src/features/prayer/PrayerCard';

const WEEK = 7;

/** SwiftUI on iOS (spec §4.6); the React Native screen everywhere else. */
export default function Today() {
  return swiftUIScreens() ? <TodaySwift /> : <TodayNative />;
}

function QuickActionsStrip() {
  const j = useJariya();
  const lastReaderPath = useReaderPosition((s) => s.lastReaderPath);
  const actions: readonly { label: string; a11y: string; icon: IconName; route: string }[] = [
    { label: 'Resume', a11y: 'Resume reading', icon: 'book', route: lastReaderPath ?? '/reader/1' },
    { label: 'Lessons', a11y: 'Open Quranic Arabic lesson', icon: 'sparkle', route: '/practice/lesson?id=stage1-lesson-1' },
    { label: 'Hifz', a11y: 'Open Hifz memorization', icon: 'target', route: '/hifz' },
    { label: 'Qibla', a11y: 'Open Qibla compass', icon: 'map', route: '/prayer/qibla' },
  ];
  return (
    <View style={styles.quickRow}>
      {actions.map((item) => (
        <Pressable
          key={item.label}
          accessibilityRole="button"
          accessibilityLabel={item.a11y}
          onPress={() => {
            void haptics.select();
            router.push(item.route as never);
          }}
          style={({ pressed }) => [
            styles.quickTile,
            {
              backgroundColor: j.card,
              borderColor: j.goldBadge ? withAlpha(j.goldBadge, 0.45) : j.cardBorder,
              opacity: pressed ? 0.78 : 1,
              transform: pressed ? [{ scale: 0.97 }] : undefined,
            },
          ]}
        >
          <View style={[styles.quickIconWrap, { backgroundColor: j.goldFaint }]}>
            <Icon name={item.icon} size={18} color={j.goldText} />
          </View>
          <Text numberOfLines={1} style={[styles.quickLabel, { color: j.ink }]}>
            {item.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function SectionHeading({ title }: { title: string }) {
  const j = useJariya();
  return (
    <Text accessibilityRole="header" style={[styles.sectionHeading, { color: j.soft }]}>
      {title}
    </Text>
  );
}

export function TodayNative() {
  const j = useJariya();
  const contentInset = useTabContentInset();
  const now = new Date();
  const band = dayBand(now);
  const guest = useIsGuest();
  const me = useMe();
  const activeId = useActiveLearnerId();
  const setLearner = useLearner((s) => s.setLearner);
  const learners = me.data?.learners ?? [];
  const ids = learners.map((l) => l.id);
  const dailyPortions = useDailyPortions(ids);
  const history = useDailyPortionHistory(activeId, WEEK);
  const week = useFamilyWeek(ids);
  const due = useHifzDue(activeId);
  const summary = useHifzSummary(activeId);
  const reflection = useReflection();
  const [refreshing, setRefreshing] = useState(false);

  const activeDailyPortion = activeId ? dailyPortions[ids.indexOf(activeId)] : undefined;
  const meFailed = !me.data && !!me.error;
  const settled = dailyPortions.every((w) => w.data || w.error);

  // The Family tab's rules: playback never crosses profiles, paused or not.
  const choose = (id: string) => {
    if (id === activeId) return;
    void haptics.select();
    const player = usePlayer.getState();
    if (player.chapter !== null || player.playing) player.stop();
    setLearner(id);
  };

  const refresh = async () => {
    setRefreshing(true);
    try {
      // refetch ignores `enabled`, so never ask for a learner's data without one.
      await Promise.all(
        activeId
          ? [
              ...dailyPortions.map((w) => w.refetch()),
              // The week shares the active learner's 7-day history key, so this also refreshes the drops.
              week.refetch(),
              due.refetch(),
              summary.refetch(),
              reflection.refetch(),
            ]
          : [me.refetch(), reflection.refetch()],
      );
    } finally {
      setRefreshing(false);
    }
  };

  // Only goals counted in ayat add up to the family's ayat.
  const weekAyat = week.data
    ? learners.reduce(
        (sum, l, i) => (dailyPortions[i]?.data?.settings?.unit === 'ayahs' ? sum + (week.data?.[l.id] ?? 0) : sum),
        0,
      )
    : null;
  const anyAyat = dailyPortions.some((w) => w.data?.settings?.unit === 'ayahs');

  const activeName = learners.find((l) => l.id === activeId)?.displayName;
  const activeStreak = activeDailyPortion?.data ? activeDailyPortion.data.streak.current : null;

  return (
    <LargeTitle
      title={copy.riverTitle[band]}
      header={<TodayHeader band={band} date={now} name={activeName} streak={activeStreak} />}
      right={<ProfileButton />}
      bottomInset={contentInset}
      refreshing={refreshing}
      refreshControl={rippleRefreshControl(j, refresh, refreshing)}
    >
      <View style={styles.stack}>
        <QuickActionsStrip />
        <PrayerCard />
        {guest ? <GuestNudgeCard /> : null}
        {guest ? null : <SectionHeading title="Daily Practice" />}
        {activeId && activeDailyPortion && !activeDailyPortion.isPending && !due.isPending && (
          <SessionButton learnerId={activeId} portion={activeDailyPortion.data?.portion ?? null} dueCount={due.data?.length ?? 0} />
        )}
        {guest ? null : meFailed && me.error ? (
          <ErrorCard error={me.error} onRetry={() => void me.refetch()} />
        ) : !me.data || !settled ? (
          <View style={styles.pad}>
            <ShimmerList rows={1} rowHeight={RIVER_HEIGHT} />
          </View>
        ) : (
          <RiverView
            learners={learners.map((l, i) => ({
              id: l.id,
              name: l.displayName,
              fill: streamFill(dailyPortions[i]?.data),
              unknown: !dailyPortions[i]?.data,
            }))}
            activeId={activeId}
            onPick={choose}
          />
        )}
        {activeId && activeDailyPortion && (
          <YourStreamCard
            learnerId={activeId}
            state={activeDailyPortion.data}
            error={activeDailyPortion.data ? null : activeDailyPortion.error}
            onRetry={() => void activeDailyPortion.refetch()}
            dueCount={due.data?.length ?? 0}
          />
        )}
        {history.data && (
          <Card style={styles.weekCard}>
            <View accessibilityLabel="This week" style={styles.week}>
              {weekAyat !== null && anyAyat ? (
                <Text style={[styles.weekText, { color: j.soft }]}>{copy.familyWeek(weekAyat)}</Text>
              ) : (
                <View style={styles.weekText} />
              )}
              <WeekDrops days={history.data} />
            </View>
          </Card>
        )}
        <View style={styles.pad}>
          <OrnamentDivider />
        </View>
        <SectionHeading title="Explore & Reflect" />
        <RootOfTheDayCard />
        {guest ? <GuestAccountCard /> : <MemorizeCard />}
        <ReflectionCard />
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16, paddingTop: 4 },
  pad: { paddingHorizontal: 20 },
  quickRow: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    gap: 10,
  },
  quickTile: {
    flex: 1,
    minHeight: 72,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  quickIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 12,
  },
  sectionHeading: {
    paddingHorizontal: 22,
    paddingTop: 4,
    marginBottom: -4,
    fontFamily: 'Inter-SemiBold',
    fontSize: 12,
    letterSpacing: 0.7,
    textTransform: 'uppercase',
  },
  weekCard: { marginHorizontal: 20, paddingHorizontal: 18, paddingVertical: 14 },
  week: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  weekText: { flexShrink: 1, flexBasis: 160, flexGrow: 1, fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
});
