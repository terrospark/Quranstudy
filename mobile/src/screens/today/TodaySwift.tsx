import { router } from 'expo-router';
import { HStack, Image, RNHostView, Text, VStack } from '@expo/ui/swift-ui';
import { background, clipShape, cornerRadius, foregroundStyle, frame, padding } from '@expo/ui/swift-ui/modifiers';
import { useFamilyWeek, useDailyPortionHistory } from '../../api/family';
import { useHifzDue } from '../../api/hifz';
import { useActiveLearnerId, useHifzSummary, useMe, useReflection, useDailyPortions } from '../../api/queries';
import type { DailyPortionSlice } from '../../api/types';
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
import { ProfileToolbarButton, SwiftButton, SwiftError, SwiftLoading, SwiftScreen, swiftFont, tappable } from '../../ui/swift';
import { TodayBarSwift } from './TodayBarSwift';
import { MemorizeSwift, ReflectionSwift, RootOfTheDaySwift, WeekLineSwift } from './cards';
import { YourStreamSwift } from './YourStreamSwift';
import { GuestAccountCard, GuestNudgeCard } from '../../features/guest/GuestCards';
import { useIsGuest } from '../../state/auth';
import { useReaderPosition } from '../../state/readerPosition';
import { PrayerCardSwift } from '../../features/prayer/PrayerCardSwift';

const WEEK = 7;

function QuickActionsSwift() {
  const j = useJariya();
  const lastReaderPath = useReaderPosition((s) => s.lastReaderPath);
  const actions = [
    { label: 'Resume', a11y: 'Resume reading', sf: 'book.fill' as const, route: lastReaderPath ?? '/reader/1' },
    { label: 'Lessons', a11y: 'Open Quranic Arabic lesson', sf: 'sparkles' as const, route: '/practice/lesson?id=stage1-lesson-1' },
    { label: 'Hifz', a11y: 'Open Hifz memorization', sf: 'target' as const, route: '/hifz' },
    { label: 'Qibla', a11y: 'Open Qibla compass', sf: 'safari.fill' as const, route: '/prayer/qibla' },
  ];
  return (
    <HStack spacing={10}>
      {actions.map((item) => (
        <VStack
          key={item.label}
          alignment="center"
          spacing={6}
          modifiers={[
            padding({ vertical: 12, horizontal: 8 }),
            frame({ maxWidth: Infinity, minHeight: 68 }),
            background(j.card),
            clipShape('roundedRectangle'),
            cornerRadius(16),
            ...tappable(item.a11y, () => {
              void haptics.select();
              router.push(item.route as never);
            }),
          ]}
        >
          <Image systemName={item.sf} size={18} color={j.accent} />
          <Text modifiers={[swiftFont('uiSemiBold', 12), foregroundStyle(j.ink)]}>{item.label}</Text>
        </VStack>
      ))}
    </HStack>
  );
}

function SessionSwift({ learnerId, portion, dueCount }: { learnerId: string; portion: DailyPortionSlice | null; dueCount: number }) {
  const { label, press } = useSessionAction(learnerId, portion, dueCount);
  return <SwiftButton label={label} onPress={press} />;
}

/** The Today tab as a SwiftUI screen (spec §4.6): the same data and rules as the React Native one. */
export function TodaySwift() {
  const j = useJariya();
  const { width, margin } = useLayout();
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

  // Always resolves: a failed refetch shows in its own card, and the system spinner must stop.
  const refresh = async () => {
    haptics.refresh();
    const jobs = activeId
      ? [...dailyPortions.map((w) => w.refetch()), week.refetch(), due.refetch(), summary.refetch(), reflection.refetch()]
      : [me.refetch(), reflection.refetch()];
    await Promise.allSettled(jobs);
  };

  const weekAyat = week.data
    ? learners.reduce(
        (sum, l, i) => (dailyPortions[i]?.data?.settings?.unit === 'ayahs' ? sum + (week.data?.[l.id] ?? 0) : sum),
        0,
      )
    : null;
  const anyAyat = dailyPortions.some((w) => w.data?.settings?.unit === 'ayahs');

  return (
    <SwiftScreen title="Today" trailing={<ProfileToolbarButton />} onRefresh={refresh} testID="today-swift">
      <TodayBarSwift
        band={band}
        date={now}
        name={learners.find((l) => l.id === activeId)?.displayName ?? ''}
        streak={activeDailyPortion?.data ? activeDailyPortion.data.streak.current : null}
        goal={(() => {
          const fill = streamFill(activeDailyPortion?.data);
          return fill ? { done: fill.done, goal: fill.goal, unit: fill.unit } : null;
        })()}
      />
      <QuickActionsSwift />
      <PrayerCardSwift />
      {guest ? (
        <RNHostView matchContents={{ vertical: true }}>
          <GuestNudgeCard />
        </RNHostView>
      ) : null}
      {guest ? null : <Text modifiers={[swiftFont('uiSemiBold', 12), foregroundStyle(j.soft)]}>DAILY PRACTICE</Text>}
      {guest ? null : <Text modifiers={[swiftFont('display', 26), foregroundStyle(j.ink)]}>{copy.riverTitle[band]}</Text>}
      {activeId && activeDailyPortion && !activeDailyPortion.isPending && !due.isPending ? (
        <SessionSwift learnerId={activeId} portion={activeDailyPortion.data?.portion ?? null} dueCount={due.data?.length ?? 0} />
      ) : null}
      {guest ? null : meFailed && me.error ? (
        <SwiftError error={me.error} onRetry={() => void me.refetch()} />
      ) : !me.data || !settled ? (
        <SwiftLoading label="Loading" />
      ) : (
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
            width={width - 2 * margin}
          />
        </RNHostView>
      )}
      {activeId && activeDailyPortion ? (
        <YourStreamSwift
          learnerId={activeId}
          state={activeDailyPortion.data}
          error={activeDailyPortion.data ? null : activeDailyPortion.error}
          onRetry={() => void activeDailyPortion.refetch()}
          dueCount={due.data?.length ?? 0}
        />
      ) : null}
      {history.data ? <WeekLineSwift days={history.data} weekAyat={weekAyat !== null && anyAyat ? weekAyat : null} /> : null}
      <Text modifiers={[swiftFont('uiSemiBold', 12), foregroundStyle(j.soft)]}>EXPLORE & REFLECT</Text>
      <RootOfTheDaySwift />
      {guest ? (
        <RNHostView matchContents={{ vertical: true }}>
          <GuestAccountCard />
        </RNHostView>
      ) : (
        <MemorizeSwift />
      )}
      <ReflectionSwift />
    </SwiftScreen>
  );
}
