import { statTiles } from '../../features/today/statTiles';
import { router } from '../../navigation/router';
import { Button, RNHostView } from '@expo/ui/swift-ui';
import { accessibilityLabel, buttonBorderShape, buttonStyle, tint } from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../copy';
import { useActiveLearnerId, useMe, useReflection, useDailyPortions } from '../../api/queries';
import { usePlayer } from '../../audio/player';
import { streamFill } from '../../features/river/fill';
import { RiverView } from '../../features/river/RiverView';
import { haptics } from '../../haptics';
import { useLearner } from '../../state/learner';
import { useIsChildDevice } from '../../state/childDevice';
import { settingsHref } from '../../ui/settingsHref';
import { useNextUp } from '../../features/today/useNextUp';
import { useTodayCards } from '../../features/today/useTodayCards';
import { useJariya } from '../../theme/theme';
import { liquidGlassAvailable } from '../../ui/native/liquidGlass';
import { useColumns } from '../../ui/primitives/columns';
import { SwiftError, SwiftScreen, SwiftTwoStacks } from '../../ui/swift';
import { TodayBarSwift } from './TodayBarSwift';
import { AdhkarStepSwift, AdhkarSwift, ReflectionSwift, RootOfTheDaySwift } from './cards';
import { NextLessonSwift, NextUpSwift, ReviewSwift, StatTilesSwift } from './TodayCardsSwift';
import { GuestPortionHeroSwift, PortionHeroSwift } from './PortionHeroSwift';
import { GuestAccountCard, GuestNudgeCard } from '../../features/guest/GuestCards';
import { MakeItYoursCard } from '../../features/today/MakeItYoursCard';
import { showMakeItYours } from '../../features/today/makeItYours';
import { useWelcome } from '../../state/welcome';
import { useIsGuest } from '../../state/auth';
import { PrayerCardSwift } from '../../features/prayer/PrayerCardSwift';
import { fetchedThisRun, useStartupMark } from '../../ui/startupTiming';

/** Today's header button as the board draws it: a round button with the sliders symbol; opens Settings (a child's own menu on a child's phone). */
function SettingsToolbarButton() {
  const j = useJariya();
  const child = useIsChildDevice();
  return (
    <Button
      systemImage="slider.horizontal.3"
      onPress={() => router.navigate(settingsHref(child))}
      modifiers={[
        buttonStyle(liquidGlassAvailable() ? 'glass' : 'bordered'),
        buttonBorderShape('circle'),
        tint(j.ink),
        accessibilityLabel(copy.profileAndSettings),
      ]}
    />
  );
}

/** The Today tab as a SwiftUI screen (spec §4.6): the same data and rules as the React Native one. */
export function TodaySwift() {
  const { column } = useColumns();
  const now = new Date();
  const guest = useIsGuest();
  const me = useMe();
  const activeId = useActiveLearnerId();
  const setLearner = useLearner((s) => s.setLearner);
  const learners = me.data?.learners ?? [];
  const ids = learners.map((l) => l.id);
  const dailyPortions = useDailyPortions(ids);
  const reflection = useReflection();

  const activeDailyPortion = activeId ? dailyPortions[ids.indexOf(activeId)] : undefined;
  const cards = useTodayCards(activeId, activeDailyPortion?.data);
  const nextUp = useNextUp(activeDailyPortion?.data);
  useStartupMark('Today: portion on screen', !!activeDailyPortion?.data);
  useStartupMark('Today: portion from the server', fetchedThisRun(activeDailyPortion?.dataUpdatedAt));
  const meFailed = !me.data && !!me.error;
  const fresh = useWelcome((s) => s.fresh);
  const lookDismissed = useWelcome((s) => s.lookDismissed);
  const isChild = useIsChildDevice();
  const dayCompleted = !!activeDailyPortion?.data?.today.completed;

  // The Family tab's rules: playback never crosses profiles, paused or not.
  const choose = (id: string) => {
    if (id === activeId) return;
    void haptics.select();
    const player = usePlayer.getState();
    if (player.chapter !== null || player.playing) player.stop();
    setLearner(id);
  };

  // Always resolves: a failed refetch shows in its own card, and the system spinner must stop.
  const refresh = async () => {
    haptics.refresh();
    const jobs = activeId
      ? [...dailyPortions.map((w) => w.refetch()), cards.refetch(), reflection.refetch()]
      : [me.refetch(), reflection.refetch()];
    await Promise.allSettled(jobs);
  };

  return (
    <SwiftScreen title={copy.tabToday} trailing={<SettingsToolbarButton />} onRefresh={refresh} column="columns" titleSize="inline" testID="today-swift">
      <TodayBarSwift date={now} name={learners.find((l) => l.id === activeId)?.displayName ?? ''} />
      <SwiftTwoStacks
        first={<>
          <PrayerCardSwift />
          {guest ? <GuestPortionHeroSwift /> : null}
          {activeId && activeDailyPortion ? (
            <PortionHeroSwift
              learnerId={activeId}
              state={activeDailyPortion.data}
              error={activeDailyPortion.data ? null : activeDailyPortion.error}
              onRetry={() => void activeDailyPortion.refetch()}
            />
          ) : null}
          <AdhkarStepSwift state={activeDailyPortion?.data} />
          {showMakeItYours({ fresh, lookDismissed, isChild, dayCompleted, hasLearner: !guest }) ? (
            <RNHostView matchContents={{ vertical: true }}>
              <MakeItYoursCard dayCompleted={dayCompleted} hasLearner={!guest} />
            </RNHostView>
          ) : null}
          <AdhkarSwift />
          {guest ? (
            <RNHostView matchContents={{ vertical: true }}>
              <GuestNudgeCard />
            </RNHostView>
          ) : null}
        </>}
        second={<>
          {cards.stats && statTiles(cards.stats).length > 0 ? <StatTilesSwift stats={cards.stats} /> : null}
          {nextUp ? <NextUpSwift next={nextUp} /> : null}
          {cards.lesson ? <NextLessonSwift lesson={cards.lesson} /> : null}
          <ReviewSwift due={cards.reviewDue} />
          {guest ? null : meFailed && me.error ? (
            <SwiftError error={me.error} onRetry={() => void me.refetch()} />
          ) : me.data && learners.length > 1 ? (
            // The river is the family's picture and its learner switcher; one learner has no use for it.
            <>
              <RNHostView matchContents={{ vertical: true }}>
                <RiverView
                  learners={learners.map((l, i) => ({
                    id: l.id,
                    name: l.displayName,
                    fill: streamFill(dailyPortions[i]?.data),
                    unknown: !dailyPortions[i]?.data,
                  }))}
                  activeId={activeId}
                  onPick={choose}
                  width={column}
                />
              </RNHostView>
            </>
          ) : null}
          <RootOfTheDaySwift />
          {guest ? (
            <RNHostView matchContents={{ vertical: true }}>
              <GuestAccountCard />
            </RNHostView>
          ) : null}
          <ReflectionSwift />
        </>}
      />
    </SwiftScreen>
  );
}
