import { useCallback } from 'react';
import { router } from 'expo-router';
import { Gauge, HStack, Image, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  foregroundStyle,
  frame,
  progressViewStyle,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import type { SFSymbol } from 'sf-symbols-typescript';
import { useActiveLearnerId } from '../../api/queries';
import { useLearnerProfile } from '../../api/profile';
import type { LearnerProfile, ProfileActivityDay } from '../../api/types';
import { openReader } from '../../features/reader/SurahList';
import { haptics } from '../../haptics';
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
  ringModifiers,
} from '../../ui/swift';

const pct = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 100);
const unknown = (v: number | null, suffix = '%') => (v === null ? copy.journeyNotAssessed : `${pct(v)}${suffix}`);
const labelOf = (v: string | null) =>
  v ? v.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : '—';

/** Offline writes waiting to sync, shown at the top of the SwiftUI Journey screen. */
function PendingSyncNotice() {
  const j = useJariya();
  const count = usePendingSyncCount();
  if (count <= 0) return null;
  return (
    <SwiftCard compact testID="sync-pending-badge">
      <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>
        {count} {count === 1 ? 'change' : 'changes'} waiting to sync
      </Text>
    </SwiftCard>
  );
}

function Ring({ value, color, caption }: { value: number; color: string; caption: string }) {
  const j = useJariya();
  return (
    <VStack alignment="center" spacing={6}>
      <Gauge value={value} min={0} max={1} modifiers={ringModifiers(58, color, `${caption}: ${pct(value)}%`)} />
      <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted)]}>{caption}</Text>
    </VStack>
  );
}

function Metric({ value, caption, color, icon }: { value: string; caption: string; color: string; icon: SFSymbol }) {
  const j = useJariya();
  return (
    <SwiftCard compact>
      <VStack alignment="center" spacing={4}>
        <Image systemName={icon} size={18} color={color} />
        <Text modifiers={[swiftFont('uiSemiBold', 17), foregroundStyle(j.ink), accessibilityLabel(value)]}>{value}</Text>
        <Text modifiers={[swiftFont('ui', 11), foregroundStyle(j.muted)]}>{caption}</Text>
      </VStack>
    </SwiftCard>
  );
}

function ActivityDots({ days }: { days: ProfileActivityDay[] }) {
  const j = useJariya();
  const shown = days.slice(-28);
  // Two rows of 14 keep the 28 dots inside a phone's content width (one row overflows).
  const rows = [shown.slice(0, 14), shown.slice(14, 28)];
  return (
    <VStack spacing={6} alignment="leading">
      {rows.map((row, i) => (
        <HStack key={i} spacing={4}>
          {row.map((d) => {
            const color = d.restDay ? j.muted : d.ayahsRead >= 3 ? j.accent : d.ayahsRead >= 1 ? j.teal : j.track;
            return (
              <Image
                key={d.date}
                systemName={d.wirdCompleted ? 'circle.fill' : 'circle'}
                size={10}
                color={color}
              />
            );
          })}
        </HStack>
      ))}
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

function JourneyContent({ profile }: { profile: LearnerProfile }) {
  const j = useJariya();
  const { habit, vocabulary, reading, hifz, analytics, todayPlan } = profile;
  const streak = profile.streak;
  const activity = profile.activity ?? [];
  const hifzDetail = profile.hifzDetail;
  const badges = profile.badges ?? [];
  const lessons = profile.lessons ?? [];
  const planHistory = profile.planHistory ?? [];
  const stageCounts = vocabulary.stageCounts ?? {};
  const consistency = (habit?.consistency_28d ?? 0) / 100;
  const completion = (habit?.goal_completion_28d ?? 0) / 100;
  const openMushaf = useCallback(() => {
    const pos = reading.last_position;
    const [chapter, verse] = pos ? pos.split(':').map(Number) : [];
    openReader(chapter ? `/reader/${chapter}${verse ? `?verse=${verse}` : ''}` : '/reader/2');
  }, [reading.last_position]);
  const startRevision = useCallback(() => {
    void haptics.select();
    router.push('/review');
  }, []);
  const since = profile.identity.createdAt ? profile.identity.createdAt.slice(0, 10) : null;

  return (
    <>
      <PendingSyncNotice />
      {__DEV__ ? (
        <SwiftCard compact onPress={() => router.push('/algorithm-lab')} label="Algorithm Lab" testID="journey-algorithm-lab">
          <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>Algorithm Lab (dev) ›</Text>
        </SwiftCard>
      ) : null}
      {/* Identity / Hafiz header */}
      <SwiftCard testID="journey-identity">
        <HStack spacing={12} alignment="center">
          <Image systemName="person.crop.circle.fill" size={52} color={j.accent} />
          <VStack alignment="leading" spacing={2}>
            <Text modifiers={[swiftFont('uiSemiBold', 20), foregroundStyle(j.ink)]}>
              {profile.identity.displayName}
            </Text>
            <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.soft)]}>
              {labelOf(profile.identity.level)} · {labelOf(profile.identity.goal)}
            </Text>
            {since ? (
              <Text modifiers={[swiftFont('ui', 11), foregroundStyle(j.muted)]}>
                {copy.journeyMemberSince} {since}
              </Text>
            ) : null}
          </VStack>
        </HStack>
      </SwiftCard>

      <Text modifiers={[swiftFont('display', 22), foregroundStyle(j.ink)]}>{copy.journeyTagline}</Text>

      {/* Streak + consistency / goal completion (kept separate, spec :141-142) */}
      <SwiftCard label={copy.journeyHafizProfile} testID="journey-rings">
        <HStack spacing={16} alignment="center">
          <Ring value={consistency} color={j.teal} caption={copy.journeyConsistency} />
          <Ring value={completion} color={j.accent} caption={copy.journeyGoalCompletion} />
        </HStack>
        <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted)]}>
          C {habit?.consistency_28d ?? 0}% · G {habit?.goal_completion_28d ?? 0}% · last 28 days
        </Text>
      </SwiftCard>

      <SwiftCard compact testID="journey-streak">
        <VStack spacing={6}>
          <SwiftSectionLabel>{copy.journeyStreak}</SwiftSectionLabel>
          <Row label={copy.journeyStreak} value={`${streak?.current ?? 0}`} />
          <Row label={copy.journeyLongestStreak} value={`${streak?.longest ?? 0}`} />
          {streak?.lastCompleted ? (
            <Row label={copy.journeyLastRead} value={streak.lastCompleted} />
          ) : null}
        </VStack>
      </SwiftCard>

      {activity.length ? (
        <SwiftCard compact testID="journey-activity">
          <SwiftSectionLabel>{copy.journeyActivity}</SwiftSectionLabel>
          <ActivityDots days={activity} />
        </SwiftCard>
      ) : null}

      <SwiftSectionLabel>{copy.journeyContinue}</SwiftSectionLabel>
      <HStack spacing={10}>
        <SwiftCard compact onPress={openMushaf} label={copy.journeyOpenMushaf} testID="journey-open-mushaf">
          <HStack spacing={8} alignment="center">
            <Image systemName="book.fill" size={18} color={j.accent} />
            <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(j.ink)]}>{copy.journeyOpenMushaf}</Text>
          </HStack>
        </SwiftCard>
        <SwiftCard compact onPress={startRevision} label={`${copy.journeyStartRevision}: ${vocabulary.due}`} testID="journey-start-revision">
          <HStack spacing={8} alignment="center">
            <Image systemName="arrow.triangle.2.circlepath" size={18} color={j.teal} />
            <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(j.ink)]}>{copy.journeyStartRevision}</Text>
            <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(j.teal)]}>{`(${vocabulary.due})`}</Text>
          </HStack>
        </SwiftCard>
      </HStack>

      <SwiftSectionLabel>{copy.journeyAnalytics}</SwiftSectionLabel>
      <HStack spacing={8}>
        <Metric value={String(reading.ayat_read)} caption={copy.journeyReading} color={j.accent} icon="book.fill" />
        <Metric value={String(vocabulary.introduced)} caption={copy.journeyWordsLearned} color={j.goldText} icon="sparkle" />
        <Metric value={String(vocabulary.due)} caption={copy.journeyDue} color={j.teal} icon="arrow.triangle.2.circlepath" />
        <Metric value={String(hifz.memorized)} caption={copy.journeyMemorized} color={j.flame} icon="star.fill" />
      </HStack>

      {todayPlan ? (
        <SwiftCard compact testID="journey-today-plan">
          <HStack alignment="center">
            <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(j.ink)]}>Today&apos;s plan</Text>
          </HStack>
          <ProgressView
            value={Math.min(1, analytics.targetCompletion)}
            modifiers={[
              progressViewStyle('linear'),
              tint(j.accent),
              accessibilityLabel(`Today's plan: ${pct(analytics.targetCompletion)}% goal completion`),
            ]}
          />
          {todayPlan.estimatedDurationMinutes ? (
            <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted)]}>
              {`~${todayPlan.estimatedDurationMinutes} min`}
            </Text>
          ) : null}
        </SwiftCard>
      ) : null}

      {/* Hifz / memorisation */}
      <SwiftSectionLabel>{copy.journeyHifz}</SwiftSectionLabel>
      <SwiftCard compact testID="journey-hifz">
        <Row label={copy.journeyMemorized} value={`${hifz.memorized}`} />
        <Row label={copy.journeyLearning} value={`${hifz.learning}`} />
        {hifzDetail?.target ? (
          <>
            <Row label={copy.journeyTarget} value={labelOf(hifzDetail.target.scope)} />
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

      {/* Vocabulary 6 stages */}
      <SwiftSectionLabel>{copy.journeyStages}</SwiftSectionLabel>
      <SwiftCard compact testID="journey-stages">
        {(['unseen', 'introduced', 'learning', 'developing', 'established', 'mastered'] as const).map((stage) => (
          <Row key={stage} label={labelOf(stage)} value={`${stageCounts[stage] ?? 0}`} />
        ))}
      </SwiftCard>

      {/* Vocabulary dimensions */}
      <SwiftSectionLabel>{copy.journeyVocabulary}</SwiftSectionLabel>
      <SwiftCard compact>
        {(['recognition', 'meaning', 'context', 'retention'] as const).map((dim) => (
          <Row key={dim} label={labelOf(dim)} value={unknown(vocabulary.dimensions[dim])} />
        ))}
      </SwiftCard>

      {/* Achievements */}
      <SwiftSectionLabel>{copy.journeyAchievements}</SwiftSectionLabel>
      <SwiftCard compact testID="journey-achievements">
        {badges.length || lessons.length ? (
          <>
            {badges.map((b) => (
              <Row key={b.badgeKey} label={labelOf(b.badgeKey)} value={b.awardedAt.slice(0, 10)} />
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
                label={p.date}
                value={`${p.activitiesCompleted}/${p.activitiesTotal} ${copy.journeyPlanDay}`}
              />
            ))}
          </SwiftCard>
        </>
      ) : null}
    </>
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
      column="narrow"
      trailing={<ProfileToolbarButton />}
      onRefresh={onRefresh}
      testID="journey-swift"
    >
      {profile.isLoading ? <SwiftLoading label="Loading your journey…" /> : null}
      {profile.error ? <SwiftError error={profile.error} onRetry={() => void profile.refetch()} /> : null}
      {profile.data ? <JourneyContent profile={profile.data} /> : null}
    </SwiftScreen>
  );
}
