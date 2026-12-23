import { statTiles } from '../../src/features/today/statTiles';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useActiveLearnerId, useMe, useReflection, useDailyPortions } from '../../src/api/queries';
import { usePlayer } from '../../src/audio/player';
import { copy } from '../../src/copy';
import { streamFill } from '../../src/features/river/fill';
import { RiverView } from '../../src/features/river/RiverView';
import { GuestPortionHero, PortionHero } from '../../src/features/today/PortionHero';
import { RootOfTheDayCard } from '../../src/features/roots/RootOfTheDayCard';
import { NextLessonCard } from '../../src/features/today/NextLessonCard';
import { NextUpCard } from '../../src/features/today/NextUpCard';
import { useNextUp } from '../../src/features/today/useNextUp';
import { ReflectionCard } from '../../src/features/today/ReflectionCard';
import { ReviewCard } from '../../src/features/today/ReviewCard';
import { StatTiles } from '../../src/features/today/StatTiles';
import { TodayHeader } from '../../src/features/today/TodayHeader';
import { useTodayCards } from '../../src/features/today/useTodayCards';
import { haptics } from '../../src/haptics';
import { useLearner } from '../../src/state/learner';
import { useJariya } from '../../src/theme/theme';
import { ErrorCard } from '../../src/ui/ErrorCard';
import { LargeTitle } from '../../src/ui/LargeTitle';
import { useTabContentInset } from '../../src/ui/NowPlaying';
import { GlossyCards } from '../../src/ui/primitives/finish';
import { TwoStacks } from '../../src/ui/primitives/TwoStacks';
import { useColumns } from '../../src/ui/primitives/columns';
import { useContentDimensions } from '../../src/ui/primitives/contentWidth';
import { ProfileButton } from '../../src/ui/ProfileButton';
import { rippleRefreshControl } from '../../src/ui/ripple/RippleRefresh';
import { TodaySwift } from '../../src/screens/today/TodaySwift';
import { swiftUIScreens } from '../../src/ui/swift/available';
import { GuestAccountCard, GuestNudgeCard } from '../../src/features/guest/GuestCards';
import { useIsGuest } from '../../src/state/auth';
import { PrayerCard } from '../../src/features/prayer/PrayerCard';
import { AdhkarCard } from '../../src/features/adhkar/AdhkarCard';
import { AdhkarStep } from '../../src/features/today/AdhkarStep';
import { MakeItYoursCard } from '../../src/features/today/MakeItYoursCard';
import { fetchedThisRun, useStartupMark } from '../../src/ui/startupTiming';
import { FirstRunReminders } from '../../src/features/reminders/FirstRunReminders';
import { AdhkarOfDayAsk } from '../../src/features/adhkar/AdhkarOfDayAsk';

/** SwiftUI on iOS (spec §4.6); the React Native screen everywhere else. */
export default function Today() {
  return (
    <>
      <GlossyCards>{swiftUIScreens() ? <TodaySwift /> : <TodayNative />}</GlossyCards>
      <FirstRunReminders />
      <AdhkarOfDayAsk />
    </>
  );
}

/** The side margin every card on Today carries itself. */
const CARD_MARGIN = 20;

export function TodayNative() {
  const j = useJariya();
  const contentInset = useTabContentInset();
  const { column, total } = useColumns();
  const { width } = useContentDimensions();
  const now = new Date();
  const guest = useIsGuest();
  const me = useMe();
  const activeId = useActiveLearnerId();
  const setLearner = useLearner((s) => s.setLearner);
  const learners = me.data?.learners ?? [];
  const ids = learners.map((l) => l.id);
  const dailyPortions = useDailyPortions(ids);
  const reflection = useReflection();
  const [refreshing, setRefreshing] = useState(false);

  const activeDailyPortion = activeId ? dailyPortions[ids.indexOf(activeId)] : undefined;
  const cards = useTodayCards(activeId, activeDailyPortion?.data);
  const nextUp = useNextUp(activeDailyPortion?.data);
  useStartupMark('Today: portion on screen', !!activeDailyPortion?.data);
  useStartupMark('Today: portion from the server', fetchedThisRun(activeDailyPortion?.dataUpdatedAt));
  const meFailed = !me.data && !!me.error;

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
              // Reading totals, the week (which shares the hero's 7-day history key) and reviews due.
              cards.refetch(),
              reflection.refetch(),
            ]
          : [me.refetch(), reflection.refetch()],
      );
    } finally {
      setRefreshing(false);
    }
  };

  const activeName = learners.find((l) => l.id === activeId)?.displayName;

  return (
    <LargeTitle
      title={copy.tabToday}
      header={<TodayHeader date={now} name={activeName} />}
      right={<ProfileButton look="settings" />}
      bottomInset={contentInset}
      foldsTabBar
      maxWidth={total + 2 * CARD_MARGIN}
      refreshing={refreshing}
      refreshControl={rippleRefreshControl(j, refresh, refreshing)}
    >
      <View style={styles.stack}>
        <TwoStacks
          testID="today-stacks"
          cardMargin={CARD_MARGIN}
          first={<>
            {/* Prayer first, then the portion: both sit above the fold so Start reading needs no scroll. */}
            <PrayerCard />
            {guest ? <GuestPortionHero /> : null}
            {activeId && activeDailyPortion && (
              <PortionHero
                learnerId={activeId}
                state={activeDailyPortion.data}
                error={activeDailyPortion.data ? null : activeDailyPortion.error}
                onRetry={() => void activeDailyPortion.refetch()}
              />
            )}
            <AdhkarStep state={activeDailyPortion?.data} />
            <MakeItYoursCard dayCompleted={!!activeDailyPortion?.data?.today.completed} hasLearner={!guest} />
            <AdhkarCard />
            {guest ? <GuestNudgeCard /> : null}
          </>}
          second={<>
            {cards.stats && statTiles(cards.stats).length > 0 ? <StatTiles stats={cards.stats} /> : null}
            {nextUp ? <NextUpCard next={nextUp} /> : null}
            {cards.lesson ? <NextLessonCard lesson={cards.lesson} /> : null}
            <ReviewCard due={cards.reviewDue} />
            {guest ? null : meFailed && me.error ? (
              <ErrorCard error={me.error} onRetry={() => void me.refetch()} />
            ) : me.data && learners.length > 1 ? (
              // The river is the family's picture and its learner switcher; one learner has no use for it.
              <RiverView
                learners={learners.map((l, i) => ({
                  id: l.id,
                  name: l.displayName,
                  fill: streamFill(dailyPortions[i]?.data),
                  unknown: !dailyPortions[i]?.data,
                }))}
                activeId={activeId}
                onPick={choose}
                width={Math.min(width, column + 2 * CARD_MARGIN)}
              />
            ) : null}
            <RootOfTheDayCard />
            {guest ? <GuestAccountCard /> : null}
            <ReflectionCard />
          </>}
        />
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  stack: { paddingTop: 4 },
});
