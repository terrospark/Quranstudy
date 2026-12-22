import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { router } from '../../navigation/router';
import { HStack, Image, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityHidden,
  accessibilityLabel,
  foregroundStyle,
  frame,
  progressViewStyle,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import type { SFSymbol } from 'sf-symbols-typescript';
import { useActiveLearnerId } from '../../api/queries';
import { useHifzDue } from '../../api/hifz';
import { useLearnerProfile } from '../../api/profile';
import { TOTAL_AYAT, type LearnerProfile, type ProfileActivityDay } from '../../api/types';
import { KhatmahRingSwift, useKhatmah } from '../../features/progress/KhatmahRing';
import { LearnerCardSwift } from '../../features/progress/LearnerCardSwift';
import { badgeLabel, dimensionLabel, progressText, scopeLabel, stageLabel, vocabularyDimensions, vocabularyStages, wholeNumber } from '../../features/progress/progressText';
import { openReader } from '../../features/reader/SurahList';
import { haptics } from '../../haptics';
import { useBookmarks } from '../../state/bookmarks';
import { usePendingSyncCount } from '../../sync/usePendingSyncCount';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import {
  ProfileToolbarButton,
  SwiftCard,
  SwiftError,
  SwiftLoading,
  SwiftScreen,
  swiftFont,
  SwiftSectionLabel,
  SwiftTwoStacks,
} from '../../ui/swift';
import { readableDate } from '../../i18n/dates';
import { formatDuration } from './JourneyNative';
import { inMvp } from '../../features/mvp';

const pct = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 100);
const unknown = (v: number | null, suffix = '%') => (v === null ? copy.journeyNotAssessed : `${pct(v)}${suffix}`);

/** Offline writes waiting to sync, shown at the top of the SwiftUI Journey screen. */
function PendingSyncNotice() {
  const j = useJariya();
  const count = usePendingSyncCount();
  if (count <= 0) return null;
  return (
    <SwiftCard compact testID="sync-pending-badge">
      <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>
        {progressText('waitingToSync', { n: count })}
      </Text>
    </SwiftCard>
  );
}

/** One habit measure as a labelled bar: the name, the percentage, and what it counts. */
function Bar({ value, color, caption, subtitle, testID }: { value: number; color: string; caption: string; subtitle: string; testID: string }) {
  const j = useJariya();
  return (
    <VStack alignment="leading" spacing={6} testID={testID} modifiers={[frame({ maxWidth: Infinity })]}>
      <HStack alignment="center">
        <Text modifiers={[swiftFont('uiMedium', 15), foregroundStyle(j.ink)]}>{caption}</Text>
        <Spacer />
        <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(j.ink)]}>{`${pct(value)}%`}</Text>
      </HStack>
      <ProgressView
        value={Math.min(1, Math.max(0, value))}
        modifiers={[progressViewStyle('linear'), tint(color), accessibilityLabel(`${caption}: ${pct(value)}%`)]}
      />
      <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>{subtitle}</Text>
    </VStack>
  );
}

function Metric({
  value,
  caption,
  sub,
  color,
  icon,
}: {
  value: string;
  caption: string;
  sub?: string;
  color: string;
  icon: SFSymbol;
}) {
  const j = useJariya();
  return (
    <SwiftCard compact>
      <VStack alignment="center" spacing={3}>
        <Image systemName={icon} size={18} color={color} />
        <Text modifiers={[swiftFont('uiSemiBold', 17), foregroundStyle(j.ink), accessibilityLabel(value)]}>{value}</Text>
        <Text modifiers={[swiftFont('uiMedium', 12), foregroundStyle(j.muted)]}>{caption}</Text>
        {sub ? <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.soft)]}>{sub}</Text> : null}
      </VStack>
    </SwiftCard>
  );
}

function ActivityDots({ days }: { days: ProfileActivityDay[] }) {
  const j = useJariya();
  const shown = days.slice(-28);
  const totalAyat28 = shown.reduce((acc, d) => acc + (d.ayahsRead ?? 0), 0);
  const totalSec28 = shown.reduce((acc, d) => acc + (d.seconds ?? 0), 0);
  const completed28 = shown.filter((d) => d.dailyPortionCompleted || d.targetMet).length;
  // Two rows of 14 keep the 28 dots inside a phone's content width (one row overflows).
  const rows = [shown.slice(0, 14), shown.slice(14, 28)];
  return (
    <VStack spacing={8} alignment="leading">
      {/* The line below says what the dots show; 28 unnamed images would only be noise to VoiceOver. */}
      <VStack spacing={6} alignment="leading" modifiers={[accessibilityHidden(true)]}>
        {rows.map((row, i) => (
          <HStack key={i} spacing={4}>
            {row.map((d) => {
              const color = d.restDay ? j.muted : d.ayahsRead >= 3 ? j.accent : d.ayahsRead >= 1 ? j.teal : j.track;
              return (
                <Image
                  key={d.date}
                  systemName={d.dailyPortionCompleted ? 'circle.fill' : 'circle'}
                  size={10}
                  color={color}
                />
              );
            })}
          </HStack>
        ))}
      </VStack>
      <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.soft)]}>
        {progressText('activitySummary', { ayat: totalAyat28, time: formatDuration(totalSec28), goals: completed28 })}
      </Text>
    </VStack>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const j = useJariya();
  return (
    <HStack alignment="center" modifiers={[frame({ maxWidth: Infinity })]}>
      <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{label}</Text>
      <Spacer />
      <Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(j.ink)]}>{value}</Text>
    </HStack>
  );
}

type OpenGroups = { open: ReadonlySet<string>; toggle: (id: string) => void };

/**
 * A titled group that opens on tap, so the first screen stays calm (Learner card, khatmah,
 * habit) and the detail is one tap away.
 */
function SwiftGroup({ title, icon, testID, groups, children }: { title: string; icon: SFSymbol; testID: string; groups: OpenGroups; children: ReactNode }) {
  const j = useJariya();
  const open = groups.open.has(testID);
  const toggle = () => {
    void haptics.select();
    groups.toggle(testID);
  };
  return (
    <VStack spacing={10} alignment="leading" testID={testID}>
      <SwiftCard compact onPress={toggle} label={open ? copy.progressHide(title) : copy.progressShow(title)} testID={`${testID}-toggle`}>
        <HStack spacing={10} alignment="center">
          <Image systemName={icon} size={16} color={j.goldText} />
          <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{title}</Text>
          <Spacer />
          <Image systemName={open ? 'chevron.up' : 'chevron.down'} size={13} color={j.muted} />
        </HStack>
      </SwiftCard>
      {open ? children : null}
    </VStack>
  );
}

function JourneyContent({ profile }: { profile: LearnerProfile }) {
  const j = useJariya();
  // Held here, not in the group: going between one and two columns builds the cards anew.
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const groups: OpenGroups = {
    open,
    toggle: (id) => setOpen((was) => new Set(was.has(id) ? [...was].filter((x) => x !== id) : [...was, id])),
  };
  const { habit, vocabulary, reading, hifz, analytics, todayPlan } = profile;
  const streak = profile.streak;
  const activity = profile.activity ?? [];
  const hifzDetail = profile.hifzDetail;
  const badges = profile.badges ?? [];
  const lessons = profile.lessons ?? [];
  const planHistory = profile.planHistory ?? [];
  const stageCounts = vocabulary.stageCounts ?? {};
  // Start revision opens the ayat due, so it counts those; vocabulary.due is words.
  const revisionDue = useHifzDue(profile.identity.id).data?.length ?? 0;
  // The API sends the percentage only; one day of 28 is over 3 points, so rounding gives the days back exactly.
  const goalDays = Math.round(((habit?.goal_completion_28d ?? 0) * 28) / 100);
  const consistency = (habit?.consistency_28d ?? 0) / 100;
  const completion = (habit?.goal_completion_28d ?? 0) / 100;

  // Live on-device Hifz & bookmark tracking from the reader
  const memosMap = useBookmarks((s) => s.memos);
  const memoDetailsMap = useBookmarks((s) => s.memoDetails);
  const savedBookmarksCount = useBookmarks((s) => s.items.length);

  const localHifzStats = useMemo(() => {
    let learning = 0;
    let memorized = 0;
    let totalReps = 0;
    let totalReviews = 0;
    for (const st of Object.values(memosMap)) {
      if (st === 'learning') learning++;
      else if (st === 'memorized') memorized++;
    }
    for (const d of Object.values(memoDetailsMap)) {
      totalReps += d.repsCompleted ?? 0;
      totalReviews += d.reviewsCount ?? 0;
    }
    return { learning, memorized, totalReps, totalReviews };
  }, [memoDetailsMap, memosMap]);

  const effectiveMemorized = Math.max(hifz.memorized, localHifzStats.memorized);
  const effectiveLearning = Math.max(hifz.learning, localHifzStats.learning);
  const khatmPercent = (Math.min(100, (reading.ayat_read / TOTAL_AYAT) * 100)).toFixed(1);
  const khatmah = useKhatmah(reading.chapters);

  const openMushaf = useCallback(() => {
    const pos = reading.last_position;
    const [chapter, verse] = pos ? pos.split(':').map(Number) : [];
    openReader(chapter ? `/reader/${chapter}${verse ? `?verse=${verse}` : ''}` : '/reader/2');
  }, [reading.last_position]);
  const startRevision = useCallback(() => {
    void haptics.select();
    router.push('/review');
  }, []);

  return (
    <SwiftTwoStacks
      first={<>
          <PendingSyncNotice />
          {__DEV__ && inMvp('algorithmLab') ? (
            <SwiftCard compact onPress={() => router.push('/algorithm-lab')} label="Algorithm Lab" testID="journey-algorithm-lab">
              <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>Algorithm Lab (dev) ›</Text>
            </SwiftCard>
          ) : null}
          <LearnerCardSwift profile={profile} />

          {/* Khatmah: one gold segment per juz, a star on each completed juz. */}
          <SwiftCard testID="journey-khatm-depth">
            <VStack spacing={12} alignment="center" modifiers={[frame({ maxWidth: Infinity })]}>
              <HStack alignment="center" modifiers={[frame({ maxWidth: Infinity })]}>
                <SwiftSectionLabel>{copy.khatmahTitle}</SwiftSectionLabel>
                <Spacer />
                <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.goldText)]}>{`${khatmPercent}%`}</Text>
              </HStack>
              <KhatmahRingSwift chapters={reading.chapters} />
              <Text modifiers={[swiftFont('display', 17), foregroundStyle(j.ink)]}>{copy.khatmahRemaining(khatmah.remaining)}</Text>
              <Row label={copy.statAyat} value={`${wholeNumber(reading.ayat_read)} / ${wholeNumber(TOTAL_AYAT)}`} />
              <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted)]}>{copy.khatmahEstimate}</Text>
            </VStack>
          </SwiftCard>

      </>}
      second={<>
          {/* Habit: consistency and goal completion kept separate (spec :141-142), then the streak. */}
          <SwiftCard testID="journey-rings">
            <VStack spacing={16} alignment="leading">
              <Bar
                testID="journey-bar-consistency"
                value={consistency}
                color={j.teal}
                caption={copy.journeyConsistency}
                subtitle={progressText('ofLast28Days', { n: habit?.qualifying_days_28 ?? 0 })}
              />
              <Bar
                testID="journey-bar-completion"
                value={completion}
                color={j.gold}
                caption={copy.journeyGoalCompletion}
                subtitle={progressText('ofLast28Days', { n: goalDays })}
              />
            </VStack>
            {/* A streak of zero is not shown: nothing to celebrate, and nothing to scold. */}
            {(streak?.current ?? 0) > 0 || (streak?.longest ?? 0) > 0 || streak?.lastCompleted ? (
              <VStack spacing={6} testID="journey-streak">
                {(streak?.current ?? 0) > 0 ? <Row label={copy.journeyStreak} value={copy.streakDays(streak?.current ?? 0)} /> : null}
                {(streak?.longest ?? 0) > 0 ? <Row label={copy.journeyLongestStreak} value={`${streak?.longest ?? 0}`} /> : null}
                {streak?.lastCompleted ? <Row label={copy.journeyLastRead} value={readableDate(streak.lastCompleted)} /> : null}
              </VStack>
            ) : null}
            <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted)]}>{copy.journeyTagline}</Text>
          </SwiftCard>

          <SwiftSectionLabel>{copy.journeyContinue}</SwiftSectionLabel>
          <HStack spacing={10}>
            <SwiftCard compact onPress={openMushaf} label={copy.journeyOpenMushaf} testID="journey-open-mushaf">
              <HStack spacing={8} alignment="center">
                <Image systemName="book.fill" size={18} color={j.accent} />
                <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(j.ink)]}>{copy.journeyOpenMushaf}</Text>
              </HStack>
            </SwiftCard>
            <SwiftCard compact onPress={startRevision} label={revisionDue ? `${copy.journeyStartRevision}: ${revisionDue}` : copy.journeyStartRevision} testID="journey-start-revision">
              <HStack spacing={8} alignment="center">
                <Image systemName="arrow.triangle.2.circlepath" size={18} color={j.teal} />
                <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(j.ink)]}>{copy.journeyStartRevision}</Text>
                {revisionDue ? <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(j.teal)]}>{`(${revisionDue})`}</Text> : null}
              </HStack>
            </SwiftCard>
          </HStack>

          {todayPlan ? (
            <SwiftCard compact testID="journey-today-plan">
              <HStack alignment="center">
                <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(j.ink)]}>{progressText('todayPlan')}</Text>
              </HStack>
              <ProgressView
                value={Math.min(1, analytics.targetCompletion)}
                modifiers={[
                  progressViewStyle('linear'),
                  tint(j.accent),
                  accessibilityLabel(progressText('todayPlanProgress', { percent: pct(analytics.targetCompletion) })),
                ]}
              />
              {todayPlan.estimatedDurationMinutes ? (
                <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted)]}>
                  {progressText('aboutMinutes', { n: todayPlan.estimatedDurationMinutes })}
                </Text>
              ) : null}
            </SwiftCard>
          ) : null}

          <SwiftGroup title={copy.journeyHifz} icon="star.fill" testID="journey-group-hifz" groups={groups}>
            {/* Hifz / memorisation */}
            <SwiftCard compact testID="journey-hifz">
              <Row label={copy.journeyMemorized} value={`${effectiveMemorized}`} />
              <Row label={copy.journeyLearning} value={`${effectiveLearning}`} />
              {localHifzStats.totalReps > 0 ? (
                <Row label={progressText('loggedReps')} value={progressText('loggedRepsValue', { reps: localHifzStats.totalReps, reviews: localHifzStats.totalReviews })} />
              ) : null}
              {hifzDetail?.target ? (
                <>
                  <Row label={copy.journeyTarget} value={scopeLabel(hifzDetail.target.scope)} />
                  <Row label={copy.journeyMemorized} value={`${hifzDetail.target.memorizedInScope}`} />
                  {hifzDetail.target.paceStatus ? (
                    <Row
                      label={copy.journeyTarget}
                      value={hifzDetail.target.paceStatus === 'on_pace' ? copy.journeyOnPace : copy.journeyBehind}
                    />
                  ) : null}
                </>
              ) : (
                <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted)]}>{copy.journeyNoTarget}</Text>
              )}
            </SwiftCard>

          </SwiftGroup>

          <SwiftGroup title={copy.journeyVocabulary} icon="character.book.closed.fill" testID="journey-group-vocabulary" groups={groups}>
            {/* Vocabulary 6 stages */}
            <SwiftSectionLabel>{copy.journeyStages}</SwiftSectionLabel>
            <SwiftCard compact testID="journey-stages">
              {vocabularyStages.map((stage) => (
                <Row key={stage} label={stageLabel(stage)} value={`${stageCounts[stage] ?? 0}`} />
              ))}
            </SwiftCard>

            {/* Vocabulary dimensions */}
            <SwiftSectionLabel>{copy.journeyVocabulary}</SwiftSectionLabel>
            <SwiftCard compact>
              {vocabularyDimensions.map((dim) => (
                <Row key={dim} label={dimensionLabel(dim)} value={unknown(vocabulary.dimensions[dim])} />
              ))}
            </SwiftCard>

          </SwiftGroup>

          <SwiftGroup title={copy.progressHistory} icon="calendar" testID="journey-group-history" groups={groups}>
            {activity.length ? (
              <SwiftCard compact testID="journey-activity">
                <SwiftSectionLabel>{copy.journeyActivity}</SwiftSectionLabel>
                <ActivityDots days={activity} />
              </SwiftCard>
            ) : null}
            <SwiftSectionLabel>{copy.journeyAnalytics}</SwiftSectionLabel>
            <HStack spacing={8}>
              <Metric
                value={String(reading.ayat_read)}
                caption={copy.journeyReading}
                sub={formatDuration(reading.seconds)}
                color={j.accent}
                icon="book.fill"
              />
              <Metric
                value={String(vocabulary.introduced)}
                caption={copy.journeyWordsLearned}
                sub={progressText('kept', { n: analytics.wordsRetained ?? 0 })}
                color={j.goldText}
                icon="sparkle"
              />
              <Metric
                value={String(vocabulary.due)}
                caption={copy.journeyDue}
                sub={progressText('daysActive', { n: analytics.reviewDays28 ?? 0 })}
                color={j.teal}
                icon="arrow.triangle.2.circlepath"
              />
              <Metric
                value={String(effectiveMemorized)}
                caption={copy.journeyMemorized}
                sub={progressText('learningCount', { n: effectiveLearning })}
                color={j.flame}
                icon="star.fill"
              />
            </HStack>

            {/* Reading & Memory Insights */}
            <SwiftCard compact testID="journey-telemetry">
              <VStack spacing={6}>
                <SwiftSectionLabel>{progressText('insights')}</SwiftSectionLabel>
                <Row label={progressText('readingFrequency')} value={`${pct(analytics.readingFrequency)}%`} />
                <Row label={progressText('targetCompletion')} value={`${pct(analytics.targetCompletion)}%`} />
                <Row label={progressText('recallAccuracy')} value={unknown(analytics.recallAccuracy)} />
                <Row label={progressText('contextual')} value={unknown(analytics.contextualUnderstanding)} />
                <Row
                  label={progressText('vocabRetention')}
                  value={
                    analytics.wordsIntroduced > 0
                      ? `${analytics.wordsRetained} / ${analytics.wordsIntroduced}`
                      : progressText('wordCount', { n: analytics.wordsRetained })
                  }
                />
                {localHifzStats.totalReps > 0 || savedBookmarksCount > 0 ? (
                  <Row
                    label={progressText('readerReps')}
                    value={progressText('repsSaved', { reps: localHifzStats.totalReps, saved: savedBookmarksCount })}
                  />
                ) : null}
              </VStack>
            </SwiftCard>

            {/* Achievements */}
            <SwiftSectionLabel>{copy.journeyAchievements}</SwiftSectionLabel>
            <SwiftCard compact testID="journey-achievements">
              {badges.length || lessons.length ? (
                <>
                  {badges.map((b) => (
                    <Row key={b.badgeKey} label={badgeLabel(b.badgeKey)} value={readableDate(b.awardedAt)} />
                  ))}
                  {lessons.length ? (
                    <Row label={copy.journeyLessons} value={`${lessons.length}`} />
                  ) : null}
                </>
              ) : (
                <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted)]}>{copy.journeyNoBadges}</Text>
              )}
            </SwiftCard>

            {/* Daily reflection */}
            {profile.reflection?.from ? (
              <SwiftCard compact testID="journey-reflection">
                <SwiftSectionLabel>{copy.journeyDailyReflection}</SwiftSectionLabel>
                <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(j.ink)]}>
                  {profile.reflection.to && profile.reflection.to !== profile.reflection.from
                    ? `${profile.reflection.from} – ${profile.reflection.to}`
                    : profile.reflection.from}
                </Text>
              </SwiftCard>
            ) : null}

            {/* Recent plan history */}
            {planHistory.length ? (
              <>
                <SwiftSectionLabel>{copy.journeyPlanHistory}</SwiftSectionLabel>
                <SwiftCard compact testID="journey-history">
                  {planHistory.slice(0, 7).map((p) => (
                    <Row
                      key={p.id}
                      label={readableDate(p.date)}
                      value={`${p.activitiesCompleted}/${p.activitiesTotal} ${copy.journeyPlanDay}`}
                    />
                  ))}
                </SwiftCard>
              </>
            ) : null}
          </SwiftGroup>
      </>}
    />
  );
}

/** The Journey tab as a SwiftUI screen (QHVLE Phase 5, spec §16-17). */
export function JourneySwift() {
  const learnerId = useActiveLearnerId();
  const profile = useLearnerProfile(learnerId);
  const onRefresh = useCallback(async () => {
    await profile.refetch();
  }, [profile]);

  return (
    <SwiftScreen
      title={copy.journey}
      column="columns"
      trailing={<ProfileToolbarButton />}
      onRefresh={onRefresh}
      testID="journey-swift"
    >
      {profile.isLoading ? <SwiftLoading label={progressText('loading')} /> : null}
      {profile.error ? <SwiftError error={profile.error} onRetry={() => void profile.refetch()} /> : null}
      {profile.data ? <JourneyContent profile={profile.data} /> : null}
    </SwiftScreen>
  );
}
