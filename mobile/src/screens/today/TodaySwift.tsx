import { RNHostView, Text } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { useFamilyWeek, useWirdHistory } from '../../api/family';
import { useHifzDue } from '../../api/hifz';
import { useActiveLearnerId, useHifzSummary, useMe, useReflection, useWirds } from '../../api/queries';
import type { WirdPortion } from '../../api/types';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { streamFill } from '../../features/river/fill';
import { RiverView } from '../../features/river/RiverView';
import { useSessionAction } from '../../features/session/useSessionAction';
import { haptics } from '../../haptics';
import { useLearner } from '../../state/learner';
import { dayBand } from '../../theme/palettes';
import { useJariya } from '../../theme/theme';
import { useLayout } from '../../ui/primitives/useLayout';
import { ProfileToolbarButton, SwiftButton, SwiftError, SwiftLoading, SwiftScreen, swiftFont } from '../../ui/swift';
import { TodayBarSwift } from './TodayBarSwift';
import { MemorizeSwift, ReflectionSwift, RootOfTheDaySwift, WeekLineSwift } from './cards';
import { YourStreamSwift } from './YourStreamSwift';

const WEEK = 7;

function SessionSwift({ learnerId, portion, dueCount }: { learnerId: string; portion: WirdPortion | null; dueCount: number }) {
  const { label, press } = useSessionAction(learnerId, portion, dueCount);
  return <SwiftButton label={label} onPress={press} />;
}

/** The Today tab as a SwiftUI screen (spec §4.6): the same data and rules as the React Native one. */
export function TodaySwift() {
  const j = useJariya();
  const { width, margin } = useLayout();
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

  // Always resolves: a failed refetch shows in its own card, and the system spinner must stop.
  const refresh = async () => {
    haptics.refresh();
    const jobs = activeId
      ? [...wirds.map((w) => w.refetch()), week.refetch(), due.refetch(), summary.refetch(), reflection.refetch()]
      : [me.refetch(), reflection.refetch()];
    await Promise.allSettled(jobs);
  };

  const weekAyat = week.data
    ? learners.reduce(
        (sum, l, i) => (wirds[i]?.data?.settings?.unit === 'ayahs' ? sum + (week.data?.[l.id] ?? 0) : sum),
        0,
      )
    : null;
  const anyAyat = wirds.some((w) => w.data?.settings?.unit === 'ayahs');

  return (
    <SwiftScreen title="Today" trailing={<ProfileToolbarButton />} onRefresh={refresh} wash={{ type: 'radialGradient', colors: [j.sky[band], j.bg], center: { x: 0.5, y: 0 }, startRadius: 0, endRadius: 420 }} testID="today-swift">
      <TodayBarSwift
        band={band}
        date={now}
        name={learners.find((l) => l.id === activeId)?.displayName ?? ''}
        streak={activeWird?.data ? activeWird.data.streak.current : null}
        goal={(() => {
          const fill = streamFill(activeWird?.data);
          return fill ? { done: fill.done, goal: fill.goal, unit: fill.unit } : null;
        })()}
      />
      <Text modifiers={[swiftFont('display', 26), foregroundStyle(j.ink)]}>{copy.riverTitle[band]}</Text>
      {meFailed && me.error ? (
        <SwiftError error={me.error} onRetry={() => void me.refetch()} />
      ) : !me.data || !settled ? (
        <SwiftLoading label="Loading" />
      ) : (
        <RNHostView matchContents={{ vertical: true }}>
          <RiverView
            learners={learners.map((l, i) => ({
              id: l.id,
              name: l.displayName,
              fill: streamFill(wirds[i]?.data),
              unknown: !wirds[i]?.data,
            }))}
            activeId={activeId}
            onPick={choose}
            width={width - 2 * margin}
          />
        </RNHostView>
      )}
      {activeId && activeWird && !activeWird.isPending && !due.isPending ? (
        <SessionSwift learnerId={activeId} portion={activeWird.data?.portion ?? null} dueCount={due.data?.length ?? 0} />
      ) : null}
      {activeId && activeWird ? (
        <YourStreamSwift
          learnerId={activeId}
          state={activeWird.data}
          error={activeWird.data ? null : activeWird.error}
          onRetry={() => void activeWird.refetch()}
          dueCount={due.data?.length ?? 0}
        />
      ) : null}
      {history.data ? <WeekLineSwift days={history.data} weekAyat={weekAyat !== null && anyAyat ? weekAyat : null} /> : null}
      <RootOfTheDaySwift />
      <MemorizeSwift />
      <ReflectionSwift />
    </SwiftScreen>
  );
}
