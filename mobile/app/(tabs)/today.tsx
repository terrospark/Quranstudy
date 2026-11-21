import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { useFamilyWeek, useWirdHistory } from '../../src/api/family';
import { useHifzDue } from '../../src/api/hifz';
import { useActiveLearnerId, useHifzSummary, useMe, useReflection, useWirds } from '../../src/api/queries';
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
import { LargeTitle } from '../../src/ui/LargeTitle';
import { Card } from '../../src/ui/primitives/Card';
import { useTabContentInset } from '../../src/ui/NowPlaying';
import { ProfileButton } from '../../src/ui/ProfileButton';
import { ShimmerList } from '../../src/ui/Shimmer';
import { rippleRefreshControl } from '../../src/ui/ripple/RippleRefresh';
import { TodaySwift } from '../../src/screens/today/TodaySwift';
import { swiftUIScreens } from '../../src/ui/swift/available';
import { PrayerCard } from '../../src/features/prayer/PrayerCard';

const WEEK = 7;

/** SwiftUI on iOS (spec §4.6); the React Native screen everywhere else. */
export default function Today() {
  return swiftUIScreens() ? <TodaySwift /> : <TodayNative />;
}

export function TodayNative() {
  const j = useJariya();
  const contentInset = useTabContentInset();
  const now = new Date();
  const band = dayBand(now);
  const me = useMe();
  const activeId = useActiveLearnerId();
  const setLearner = useLearner((s) => s.setLearner);
  const learners = me.data?.learners ?? [];
  const ids = learners.map((l) => l.id);
  const wirds = useWirds(ids);
  const history = useWirdHistory(activeId, WEEK);
  const week = useFamilyWeek(ids);
  const due = useHifzDue(activeId);
  const summary = useHifzSummary(activeId);
  const reflection = useReflection();
  const [refreshing, setRefreshing] = useState(false);

  const activeWird = activeId ? wirds[ids.indexOf(activeId)] : undefined;
  const meFailed = !me.data && !!me.error;
  const settled = wirds.every((w) => w.data || w.error);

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
              ...wirds.map((w) => w.refetch()),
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
        (sum, l, i) => (wirds[i]?.data?.settings?.unit === 'ayahs' ? sum + (week.data?.[l.id] ?? 0) : sum),
        0,
      )
    : null;
  const anyAyat = wirds.some((w) => w.data?.settings?.unit === 'ayahs');

  const activeName = learners.find((l) => l.id === activeId)?.displayName;
  const activeStreak = activeWird?.data ? activeWird.data.streak.current : null;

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
        <PrayerCard />
        {meFailed && me.error ? (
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
              fill: streamFill(wirds[i]?.data),
              unknown: !wirds[i]?.data,
            }))}
            activeId={activeId}
            onPick={choose}
          />
        )}
        {activeId && activeWird && !activeWird.isPending && !due.isPending && (
          <SessionButton learnerId={activeId} portion={activeWird.data?.portion ?? null} dueCount={due.data?.length ?? 0} />
        )}
        {activeId && activeWird && (
          <YourStreamCard
            learnerId={activeId}
            state={activeWird.data}
            error={activeWird.data ? null : activeWird.error}
            onRetry={() => void activeWird.refetch()}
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
        <RootOfTheDayCard />
        <MemorizeCard />
        <ReflectionCard />
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16, paddingTop: 4 },
  pad: { paddingHorizontal: 20 },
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
