import { router } from 'expo-router';
import { HStack, Image, RNHostView, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import { background, clipShape, cornerRadius, foregroundStyle, frame, lineLimit, padding, strokeBorder } from '@expo/ui/swift-ui/modifiers';
import { useFamilyWeek, useDailyPortionHistory } from '../../api/family';
import { useHifzDue } from '../../api/hifz';
import { useActiveLearnerId, useHifzSummary, useMe, useReflection, useDailyPortions } from '../../api/queries';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { streamFill } from '../../features/river/fill';
import { RiverView } from '../../features/river/RiverView';
import { haptics } from '../../haptics';
import { useLearner } from '../../state/learner';
import { dayBand } from '../../theme/palettes';
import { shape } from '../../theme/shape';
import { useThemeSettings } from '../../theme/settings';
import { useJariya } from '../../theme/theme';
import { useLayout } from '../../ui/primitives/useLayout';
import { ProfileToolbarButton, SwiftEditorialHeading, SwiftError, SwiftLoading, SwiftScreen, SwiftSectionLabel, swiftFont, tappable } from '../../ui/swift';
import { TodayBarSwift } from './TodayBarSwift';
import { MemorizeSwift, ReflectionSwift, RootOfTheDaySwift, WeekLineSwift } from './cards';
import { YourStreamSwift } from './YourStreamSwift';
import { GuestAccountCard, GuestNudgeCard } from '../../features/guest/GuestCards';
import { useIsGuest } from '../../state/auth';
import { PrayerCardSwift } from '../../features/prayer/PrayerCardSwift';

const WEEK = 7;

function QuickActionsSwift() {
  const j = useJariya();
  const actions = [
    { label: 'Lessons', a11y: 'Open Quranic Arabic lesson', sf: 'sparkles' as const, route: '/practice/lesson?id=stage1-lesson-1' },
    { label: 'Hifz', a11y: 'Open Hifz memorization', sf: 'target' as const, route: '/hifz' },
    { label: 'Qibla', a11y: 'Open Qibla compass', sf: 'safari.fill' as const, route: '/prayer/qibla' },
  ];
  return (
    <HStack testID="quick-actions" spacing={10}>
      {actions.map((item) => (
        <VStack
          key={item.label}
          alignment="center"
          spacing={8}
          modifiers={[
            padding({ vertical: 14, horizontal: 8 }),
            frame({ maxWidth: Infinity }),
            background(j.card),
            cornerRadius(shape.cardRadius),
            strokeBorder({ content: j.cardBorder, style: { lineWidth: 1 }, shape: 'roundedRectangle', cornerRadius: shape.cardRadius }),
            ...tappable(item.a11y, () => {
              void haptics.select();
              router.push(item.route as never);
            }),
          ]}
        >
          <ZStack alignment="center" modifiers={[frame({ width: 40, height: 40 }), background(j.tintFill), clipShape('circle')]}>
            <Image systemName={item.sf} size={18} color={j.tintInk} />
          </ZStack>
          <Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(j.ink), lineLimit(1)]}>{item.label}</Text>
        </VStack>
      ))}
    </HStack>
  );
}

/** The Today tab as a SwiftUI screen (spec §4.6): the same data and rules as the React Native one. */
export function TodaySwift() {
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

  const showStats = useThemeSettings((t) => t.showStats);
  return (
    <SwiftScreen title="Today" trailing={<ProfileToolbarButton />} onRefresh={refresh} testID="today-swift">
      <TodayBarSwift
        band={band}
        date={now}
        name={learners.find((l) => l.id === activeId)?.displayName ?? ''}
        streak={showStats && activeDailyPortion?.data ? activeDailyPortion.data.streak.current : null}
      />
      <QuickActionsSwift />
      <PrayerCardSwift />
      {activeId && activeDailyPortion ? (
        <YourStreamSwift
          learnerId={activeId}
          state={activeDailyPortion.data}
          error={activeDailyPortion.data ? null : activeDailyPortion.error}
          onRetry={() => void activeDailyPortion.refetch()}
          dueCount={due.data?.length ?? 0}
          sessionReady={!activeDailyPortion.isPending && !due.isPending}
        />
      ) : null}
      {guest ? (
        <RNHostView matchContents={{ vertical: true }}>
          <GuestNudgeCard />
        </RNHostView>
      ) : null}
      {guest ? null : meFailed && me.error ? (
        <SwiftError error={me.error} onRetry={() => void me.refetch()} />
      ) : !me.data || !settled ? (
        <SwiftLoading label="Loading" />
      ) : learners.length > 1 ? (
        // The river is the family's picture and its learner switcher; one learner has no use for it.
        <>
          <SwiftEditorialHeading>{copy.riverTitle[band]}</SwiftEditorialHeading>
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
        </>
      ) : null}
      {history.data ? <WeekLineSwift days={history.data} weekAyat={weekAyat !== null && anyAyat ? weekAyat : null} /> : null}
      <SwiftSectionLabel>{copy.exploreReflect}</SwiftSectionLabel>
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
