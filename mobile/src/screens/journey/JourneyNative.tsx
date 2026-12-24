import { Fragment, useCallback, useMemo, useState } from 'react';
import { router } from '../../navigation/router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useActiveLearnerId } from '../../api/queries';
import { useHifzDue } from '../../api/hifz';
import { useLearnerProfile } from '../../api/profile';
import { TOTAL_AYAT, type DailyPortionUnit, type LearnerProfile, type ProfileActivityDay } from '../../api/types';
import { copy } from '../../copy';
import { KhatmahRing, useKhatmah } from '../../features/progress/KhatmahRing';
import { badgeLabel, dimensionLabel, levelAndGoal, progressText, scopeLabel, stageLabel, vocabularyDimensions, vocabularyStages, wholeNumber } from '../../features/progress/progressText';
import { formatGregorian, formatHijri, hijriMonthLabel } from '../../features/progress/hijri';
import { openReader } from '../../features/reader/SurahList';
import { haptics } from '../../haptics';
import { useBookmarks } from '../../state/bookmarks';
import { SyncBadge } from '../../sync/SyncBadge';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ErrorCard } from '../../ui/ErrorCard';
import { Icon } from '../../ui/icons';
import { LargeTitle } from '../../ui/LargeTitle';
import { useTabContentInset } from '../../ui/NowPlaying';
import { OrnamentDivider } from '../../ui/OrnamentDivider';
import { ProfileButton } from '../../ui/ProfileButton';
import { Card } from '../../ui/primitives/Card';
import { useColumns } from '../../ui/primitives/columns';
import { TwoStacks } from '../../ui/primitives/TwoStacks';
import { ProgressLine } from '../../ui/ProgressLine';
import { hoursAndMinutes } from '../../i18n/calendar';
import { readableDate } from '../../i18n/dates';
import { inMvp } from '../../features/mvp';

const pct = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 100);
const unknown = (v: number | null, suffix = '%') => (v === null ? copy.journeyNotAssessed : `${pct(v)}${suffix}`);

export function formatDuration(seconds: number | null | undefined): string {
  const s = Math.max(0, Math.round(seconds ?? 0));
  if (s === 0) return hoursAndMinutes(0, 0);
  const hrs = Math.floor(s / 3600);
  const mins = Math.max(1, Math.round((s % 3600) / 60));
  return hoursAndMinutes(hrs, mins);
}

/** One habit measure as a labelled bar: the name, the percentage, and what it counts. */
function HabitBar({ value, caption, subtitle, color, testID }: { value: number; caption: string; subtitle: string; color: string; testID: string }) {
  const j = useJariya();
  const percentage = pct(value);
  return (
    <View testID={testID} style={styles.dimBlock}>
      <View style={styles.dimHeader}>
        <Text style={[styles.habitCaption, { color: j.ink }]}>{caption}</Text>
        <Text style={[styles.habitCaption, { color: j.ink }]}>{`${percentage}%`}</Text>
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={`${caption}: ${percentage}%`}
        style={[styles.dimTrack, { backgroundColor: j.track }]}
      >
        <View style={[styles.dimFill, { backgroundColor: color, width: `${percentage}%` }]} />
      </View>
      <Text style={[styles.habitSub, { color: j.muted }]}>{subtitle}</Text>
    </View>
  );
}

function Metric({
  value,
  caption,
  sub,
  accentColor,
}: {
  value: string;
  caption: string;
  sub?: string;
  accentColor?: string;
}) {
  const j = useJariya();
  return (
    <Card style={styles.metric}>
      <View style={[styles.metricAccentDot, { backgroundColor: accentColor ?? j.accent }]} />
      <Text accessibilityLabel={value} style={[styles.metricValue, { color: j.ink }]}>{value}</Text>
      <Text style={[styles.metricCaption, { color: j.muted }]}>{caption}</Text>
      {sub ? <Text style={[styles.metricSub, { color: j.soft }]}>{sub}</Text> : null}
    </Card>
  );
}

function Row({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  const j = useJariya();
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, { color: j.soft }]}>{label}</Text>
      <Text style={[styles.rowValue, { color: highlight ? j.accent : j.ink }]}>{value}</Text>
    </View>
  );
}

function DimensionBar({ label, value }: { label: string; value: number | null }) {
  const j = useJariya();
  const ratio = value === null ? 0 : Math.min(1, Math.max(0, value));
  return (
    <View style={styles.dimBlock}>
      <View style={styles.dimHeader}>
        <Text style={[styles.rowLabel, { color: j.soft }]}>{label}</Text>
        <Text style={[styles.rowValue, { color: value === null ? j.muted : j.ink }]}>
          {unknown(value)}
        </Text>
      </View>
      <View style={[styles.dimTrack, { backgroundColor: j.track }]}>
        {value !== null && (
          <View
            style={[
              styles.dimFill,
              {
                backgroundColor: j.accent,
                width: `${Math.round(ratio * 100)}%`,
              },
            ]}
          />
        )}
      </View>
    </View>
  );
}

function ActivityDots({ days }: { days: ProfileActivityDay[] }) {
  const j = useJariya();
  const shown = days.slice(-28);
  const totalAyat28 = shown.reduce((acc, d) => acc + (d.ayahsRead ?? 0), 0);
  const totalSec28 = shown.reduce((acc, d) => acc + (d.seconds ?? 0), 0);
  const completed28 = shown.filter((d) => d.dailyPortionCompleted || d.targetMet).length;

  return (
    <View style={styles.activityWrap}>
      <View style={styles.dots}>
        {shown.map((d) => {
          const bg = d.restDay ? j.muted : d.ayahsRead >= 3 ? j.accent : d.ayahsRead >= 1 ? withAlpha(j.accent, 0.45) : j.track;
          return (
            <View
              key={d.date}
              accessibilityLabel={progressText('daySummary', { date: readableDate(d.date), ayat: d.ayahsRead })}
              style={[styles.dot, { backgroundColor: bg, borderRadius: d.dailyPortionCompleted ? 6 : 3 }]}
            />
          );
        })}
      </View>
      <View style={styles.activityLegendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.legendSwatch, { backgroundColor: j.accent, borderRadius: 5 }]} />
          <Text style={[styles.legendText, { color: j.muted }]}>{progressText('goalMet')}</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendSwatch, { backgroundColor: withAlpha(j.accent, 0.45), borderRadius: 2 }]} />
          <Text style={[styles.legendText, { color: j.muted }]}>{progressText('active')}</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendSwatch, { backgroundColor: j.muted, borderRadius: 2 }]} />
          <Text style={[styles.legendText, { color: j.muted }]}>{progressText('restDay')}</Text>
        </View>
      </View>
      <Text style={[styles.activitySummaryText, { color: j.soft }]}>
        {progressText('activitySummary', { ayat: totalAyat28, time: formatDuration(totalSec28), goals: completed28 })}
      </Text>
    </View>
  );
}

/** A collapsible section used for the longer profile lists (defaulting open when desired). */
function Section({
  title,
  badge,
  defaultOpen = false,
  children,
}: {
  title: string;
  badge?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const j = useJariya();
  return (
    <View style={styles.sectionWrap}>
      <View style={styles.sectionHeaderRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={progressText('sectionToggle', { title, open: String(open) })}
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen((v) => !v)}
          style={styles.sectionToggle}
        >
          <View style={open ? styles.chevronOpen : null}>
            <Icon name="chevron" color={j.soft} size={14} mirror={!open} />
          </View>
          <Text style={[styles.section, { color: j.ink }]}>{title}</Text>
        </Pressable>
        {badge ? (
          <View style={[styles.sectionBadge, { backgroundColor: j.goldFaint, borderColor: j.outline }]}>
            <Text style={[styles.sectionBadgeText, { color: j.soft }]}>{badge}</Text>
          </View>
        ) : null}
      </View>
      {open ? <Card style={styles.card}>{children}</Card> : null}
    </View>
  );
}

/** Between the cards, and the page's side margin. */
const STACK_GAP = 14;
const SIDE = 18;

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
  // Start revision opens the ayat due, so it counts those; vocabulary.due is words.
  const revisionDue = useHifzDue(profile.identity.id).data?.length ?? 0;
  // The API sends the percentage only; one day of 28 is over 3 points, so rounding gives the days back exactly.
  const goalDays = Math.round(((habit?.goal_completion_28d ?? 0) * 28) / 100);

  // Live on-device Hifz & bookmark tracking from the reader
  const memosMap = useBookmarks((s) => s.memos);
  const memoDetailsMap = useBookmarks((s) => s.memoDetails);
  const savedBookmarksCount = useBookmarks((s) => s.items.length);
  const [today] = useState(() => new Date());

  const localHifzStats = useMemo(() => {
    let learning = 0;
    let memorized = 0;
    let totalReps = 0;
    let totalReviews = 0;
    let dueNow = 0;
    const now = today.getTime();
    for (const st of Object.values(memosMap)) {
      if (st === 'learning') learning++;
      else if (st === 'memorized') memorized++;
    }
    for (const d of Object.values(memoDetailsMap)) {
      totalReps += d.repsCompleted ?? 0;
      totalReviews += d.reviewsCount ?? 0;
      if (d.nextReviewAt && d.nextReviewAt <= now) dueNow++;
    }
    return { learning, memorized, totalReps, totalReviews, dueNow };
  }, [memoDetailsMap, memosMap, today]);

  const effectiveMemorized = Math.max(hifz.memorized, localHifzStats.memorized);
  const effectiveLearning = Math.max(hifz.learning, localHifzStats.learning);
  const khatmFraction = Math.min(1, Math.max(0, reading.ayat_read / TOTAL_AYAT));
  const khatmPercent = (Math.min(100, (reading.ayat_read / TOTAL_AYAT) * 100)).toFixed(1);
  const estimatedPagesRead = Math.min(604, Math.round((reading.ayat_read / TOTAL_AYAT) * 604));
  const estimatedJuzRead = Math.min(30, Math.round((reading.ayat_read / TOTAL_AYAT) * 30 * 10) / 10);
  const surahsTouched = reading.chapters?.length ?? 0;

  const openMushaf = useCallback(() => {
    const pos = reading.last_position;
    const [chapter, verse] = pos ? pos.split(':').map(Number) : [];
    openReader(chapter ? `/reader/${chapter}${verse ? `?verse=${verse}` : ''}` : '/reader/2');
  }, [reading.last_position]);
  const startRevision = useCallback(() => {
    void haptics.select();
    router.push('/review');
  }, []);
  const khatmah = useKhatmah(reading.chapters);
  const created = profile.identity.createdAt ? new Date(profile.identity.createdAt) : null;
  const since =
    created && !Number.isNaN(created.getTime()) ? copy.learnerSince(formatGregorian(created), formatHijri(created)) : null;

  return (
    <TwoStacks
      testID="journey-stacks"
      gap={STACK_GAP}
      first={<>
          {__DEV__ && inMvp('algorithmLab') ? (
            <Text
              accessibilityRole="button"
              testID="journey-algorithm-lab"
              onPress={() => router.push('/algorithm-lab')}
              style={[styles.devLink, { color: j.muted }]}
            >
              Algorithm Lab (dev) ›
            </Text>
          ) : null}

          {/* Hafiz identity header */}
          <Card style={[styles.card, styles.identityCard, { borderColor: j.goldBadge }]} testID="journey-identity">
            <View style={styles.identity}>
              <View style={[styles.avatarRing, { borderColor: j.accent, backgroundColor: j.goldFaint }]}>
                <Text accessibilityLabel={progressText('avatar')} style={[styles.avatar, { color: j.accent }]}>
                  {(profile.identity.displayName[0] ?? 'L').toUpperCase()}
                </Text>
              </View>
              <View style={styles.identityText}>
                <View style={styles.nameHeaderRow}>
                  <Text style={[styles.name, { color: j.ink }]}>{profile.identity.displayName}</Text>
                  {habit?.weekly_consistent ? (
                    <View style={[styles.consistentBadge, { backgroundColor: withAlpha(j.teal, 0.14) }]}>
                      <Text style={[styles.consistentBadgeText, { color: j.teal }]}>{progressText('consistent')}</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={[styles.subtleLeft, { color: j.soft }]}>
                  {levelAndGoal(profile.identity.level, profile.identity.goal)}
                </Text>
                {since ? <Text style={[styles.subtleLeft, { color: j.muted }]}>{since}</Text> : null}
                <Text style={[styles.subtleLeft, { color: j.goldText }]}>{hijriMonthLabel(today)}</Text>
              </View>
            </View>

            <View style={[styles.identityFooterStrip, { borderTopColor: j.outline }]}>
              <View style={styles.identityMiniStat}>
                <Text style={[styles.identityMiniValue, { color: j.ink }]}>{formatDuration(reading.seconds)}</Text>
                <Text style={[styles.identityMiniLabel, { color: j.muted }]}>{progressText('totalTime')}</Text>
              </View>
              <View style={[styles.identityDivider, { backgroundColor: j.outline }]} />
              <View style={styles.identityMiniStat}>
                <Text style={[styles.identityMiniValue, { color: j.ink }]}>
                  {reading.last_position ?? '1:1'}
                </Text>
                <Text style={[styles.identityMiniLabel, { color: j.muted }]}>{progressText('lastAyah')}</Text>
              </View>
              <View style={[styles.identityDivider, { backgroundColor: j.outline }]} />
              <View style={styles.identityMiniStat}>
                <Text style={[styles.identityMiniValue, { color: j.ink }]}>
                  {habit?.goal ? `${habit.goal.amount} ${copy.unitLabel(habit.goal.amount, habit.goal.unit as DailyPortionUnit)}` : progressText('flex')}
                </Text>
                <Text style={[styles.identityMiniLabel, { color: j.muted }]}>{copy.dailyGoal}</Text>
              </View>
            </View>
          </Card>

          <OrnamentDivider />
          <Text style={[styles.tagline, { color: j.soft }]}>{copy.journeyTagline}</Text>

          {/* Consistency & Goal Completion kept distinct */}
          <Card style={styles.card} testID="journey-rings">
            <HabitBar
              testID="journey-bar-consistency"
              value={(habit?.consistency_28d ?? 0) / 100}
              color={j.teal}
              caption={copy.journeyConsistency}
              subtitle={progressText('ofLast28Days', { n: habit?.qualifying_days_28 ?? 0 })}
            />
            <HabitBar
              testID="journey-bar-completion"
              value={(habit?.goal_completion_28d ?? 0) / 100}
              color={j.gold}
              caption={copy.journeyGoalCompletion}
              subtitle={progressText('ofLast28Days', { n: goalDays })}
            />
            <Text style={[styles.subtle, { color: j.muted }]}>
              {progressText('habitNote')}
            </Text>
          </Card>

          {/* Qur'an Khatm & Reading Depth Tracker */}
          <Card style={styles.card} testID="journey-khatm-depth">
            <View style={styles.cardHeaderRow}>
              <Text style={[styles.planTitle, { color: j.ink, marginBottom: 0 }]}>{progressText('depthTitle')}</Text>
              <Text style={[styles.khatmBadge, { color: j.accent }]}>{progressText('percentOfQuran', { percent: khatmPercent })}</Text>
            </View>
            <View style={styles.khatmRing}>
              <KhatmahRing chapters={reading.chapters} />
              <Text style={[styles.khatmRemaining, { color: j.ink }]}>{copy.khatmahRemaining(khatmah.remaining)}</Text>
            </View>
            <ProgressLine value={khatmFraction} />
            <View style={styles.khatmStatsGrid}>
              <View style={styles.khatmStatCell}>
                <Text style={[styles.khatmStatVal, { color: j.ink }]}>{`${wholeNumber(reading.ayat_read)} / ${wholeNumber(TOTAL_AYAT)}`}</Text>
                <Text style={[styles.khatmStatCap, { color: j.muted }]}>{copy.statAyat}</Text>
              </View>
              <View style={styles.khatmStatCell}>
                <Text style={[styles.khatmStatVal, { color: j.ink }]}>{`~${estimatedPagesRead} / 604`}</Text>
                <Text style={[styles.khatmStatCap, { color: j.muted }]}>{progressText('mushafPages')}</Text>
              </View>
              <View style={styles.khatmStatCell}>
                <Text style={[styles.khatmStatVal, { color: j.ink }]}>{`~${estimatedJuzRead} / 30`}</Text>
                <Text style={[styles.khatmStatCap, { color: j.muted }]}>{progressText('juzCovered')}</Text>
              </View>
              <View style={styles.khatmStatCell}>
                <Text style={[styles.khatmStatVal, { color: j.ink }]}>
                  {analytics.avgReadingSeconds ? progressText('perDay', { time: formatDuration(analytics.avgReadingSeconds) }) : copy.profileSurahCount(surahsTouched)}
                </Text>
                <Text style={[styles.khatmStatCap, { color: j.muted }]}>
                  {analytics.avgReadingSeconds ? progressText('avgSession') : progressText('surahsExplored')}
                </Text>
              </View>
            </View>
          </Card>

          {/* A streak of zero is not shown: nothing to celebrate, and nothing to scold. */}
          {(streak?.current ?? 0) > 0 || (streak?.longest ?? 0) > 0 || streak?.lastCompleted || habit?.last_qualifying_date ? (
          <Card style={styles.card} testID="journey-streak">
            <View style={styles.cardHeaderRow}>
              <Text style={[styles.planTitle, { color: j.ink, marginBottom: 0 }]}>{copy.journeyReading}</Text>
              {streak?.graceAvailable ? (
                <View style={[styles.graceBadge, { backgroundColor: j.goldFaint }]}>
                  <Text style={[styles.graceBadgeText, { color: j.goldText }]}>{progressText('graceReady')}</Text>
                </View>
              ) : null}
            </View>
            {(streak?.current ?? 0) > 0 ? <Row label={copy.journeyStreak} value={copy.streakDays(streak?.current ?? 0)} highlight /> : null}
            {(streak?.longest ?? 0) > 0 ? <Row label={copy.journeyLongestStreak} value={`${streak?.longest ?? 0}`} /> : null}
            {streak?.lastCompleted ? <Row label={copy.journeyLastRead} value={readableDate(streak.lastCompleted)} /> : null}
            {habit?.last_qualifying_date ? <Row label={progressText('lastQualifying')} value={readableDate(habit.last_qualifying_date)} /> : null}
          </Card>
          ) : null}

          {activity.length ? (
            <Card style={styles.card} testID="journey-activity">
              <Text style={[styles.planTitle, { color: j.ink }]}>{copy.journeyActivity}</Text>
              <ActivityDots days={activity} />
            </Card>
          ) : null}

          <Text style={[styles.section, { color: j.ink }]}>{copy.journeyContinue}</Text>
          <View style={styles.actions}>
            <Text
              accessibilityRole="button"
              accessibilityLabel={copy.journeyOpenMushaf}
              onPress={openMushaf}
              style={[styles.action, { color: j.accent, borderColor: j.outline, backgroundColor: j.card }]}
              testID="journey-open-mushaf"
            >
              {copy.journeyOpenMushaf}
            </Text>
            <Text
              accessibilityRole="button"
              accessibilityLabel={revisionDue ? `${copy.journeyStartRevision}: ${revisionDue}` : copy.journeyStartRevision}
              onPress={startRevision}
              style={[styles.action, { color: j.teal, borderColor: j.outline, backgroundColor: j.card }]}
              testID="journey-start-revision"
            >
              {revisionDue ? `${copy.journeyStartRevision} (${revisionDue})` : copy.journeyStartRevision}
            </Text>
          </View>

      </>}
      second={<>
          <Text style={[styles.section, { color: j.ink }]}>{copy.journeyAnalytics}</Text>
          <View style={styles.metrics}>
            <Metric
              value={String(reading.ayat_read)}
              caption={copy.journeyReading}
              sub={formatDuration(reading.seconds)}
              accentColor={j.accent}
            />
            <Metric
              value={String(vocabulary.introduced)}
              caption={copy.journeyWordsLearned}
              sub={progressText('retained', { n: analytics.wordsRetained ?? 0 })}
              accentColor={j.goldText}
            />
            <Metric
              value={String(vocabulary.due)}
              caption={copy.journeyDue}
              sub={progressText('daysReviewed', { n: analytics.reviewDays28 ?? 0 })}
              accentColor={j.teal}
            />
            <Metric
              value={String(effectiveMemorized)}
              caption={copy.journeyMemorized}
              sub={progressText('learningCount', { n: effectiveLearning })}
              accentColor={j.flame}
            />
          </View>

          {/* Reading & Memory Insights Card */}
          <Card style={styles.card} testID="journey-telemetry">
            <Text style={[styles.planTitle, { color: j.ink }]}>{progressText('insights')}</Text>
            <Row label={progressText('readingFrequency')} value={`${pct(analytics.readingFrequency)}%`} />
            <Row label={progressText('targetCompletion')} value={`${pct(analytics.targetCompletion)}%`} />
            <Row label={progressText('recallAccuracy')} value={unknown(analytics.recallAccuracy)} />
            <Row label={progressText('contextual')} value={unknown(analytics.contextualUnderstanding)} />
            <Row
              label={progressText('vocabRetention')}
              value={
                analytics.wordsIntroduced > 0
                  ? `${analytics.wordsRetained} / ${analytics.wordsIntroduced} (${Math.round((analytics.wordsRetained / analytics.wordsIntroduced) * 100)}%)`
                  : progressText('wordCount', { n: analytics.wordsRetained })
              }
            />
            {localHifzStats.totalReps > 0 || savedBookmarksCount > 0 ? (
              <Row
                label={progressText('readerReps')}
                value={progressText('repsSaved', { reps: localHifzStats.totalReps, saved: savedBookmarksCount })}
              />
            ) : null}
          </Card>

          {todayPlan ? (
            <Card style={styles.card} testID="journey-today-plan">
              <View style={styles.cardHeaderRow}>
                <Text style={[styles.planTitle, { color: j.ink, marginBottom: 0 }]}>{progressText('todayPlan')}</Text>
                {todayPlan.estimatedDurationMinutes ? (
                  <Text style={[styles.subtleLeft, { color: j.muted, marginTop: 0 }]}>{progressText('aboutMinutes', { n: todayPlan.estimatedDurationMinutes })}</Text>
                ) : null}
              </View>
              <ProgressLine value={Math.min(1, analytics.targetCompletion)} />
              <View style={styles.todayPlanPills}>
                <View style={[styles.planChip, { backgroundColor: j.goldFaint }]}>
                  <Text style={[styles.planChipText, { color: j.ink }]}>{progressText('dueReviews', { n: todayPlan.vocabulary.dueReviews })}</Text>
                </View>
                <View style={[styles.planChip, { backgroundColor: j.goldFaint }]}>
                  <Text style={[styles.planChipText, { color: j.ink }]}>{progressText('newWords', { n: todayPlan.vocabulary.newWords })}</Text>
                </View>
                <View style={[styles.planChip, { backgroundColor: j.goldFaint }]}>
                  <Text style={[styles.planChipText, { color: j.ink }]}>{progressText('contextCount', { n: todayPlan.vocabulary.contextExercises })}</Text>
                </View>
              </View>
            </Card>
          ) : null}

          <Section
            title={copy.journeyHifz}
            badge={progressText('byHeart', { n: effectiveMemorized })}
            defaultOpen
          >
            <Row label={copy.journeyMemorized} value={`${effectiveMemorized}`} highlight />
            <Row label={copy.journeyLearning} value={`${effectiveLearning}`} />
            {localHifzStats.totalReps > 0 ? (
              <Row label={progressText('loggedReps')} value={progressText('loggedRepsValue', { reps: localHifzStats.totalReps, reviews: localHifzStats.totalReviews })} />
            ) : null}
            {hifzDetail?.target ? (
              <>
                <Row label={copy.journeyTarget} value={scopeLabel(hifzDetail.target.scope)} />
                <Row label={copy.journeyMemorized} value={`${hifzDetail.target.memorizedInScope}`} />
                {hifzDetail.target.paceStatus ? (
                  <Row label={copy.journeyTarget} value={hifzDetail.target.paceStatus === 'on_pace' ? copy.journeyOnPace : copy.journeyBehind} />
                ) : null}
              </>
            ) : (
              <Text style={[styles.subtleLeft, { color: j.muted }]}>{copy.journeyNoTarget}</Text>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={progressText('openHifzLabel')}
              onPress={() => router.push('/hifz' as never)}
              style={[styles.inlineCta, { borderColor: j.outline }]}
            >
              <Icon name="target" color={j.accent} size={15} />
              <Text style={[styles.inlineCtaText, { color: j.accent }]}>{`${progressText('openHifz')} ›`}</Text>
            </Pressable>
          </Section>

          <Section
            title={copy.journeyStages}
            badge={progressText('masteredCount', { n: vocabulary.establishedMastered ?? 0 })}
          >
            {vocabularyStages.map((stage) => (
              <Row key={stage} label={stageLabel(stage)} value={`${stageCounts[stage] ?? 0}`} />
            ))}
          </Section>

          <Section title={copy.journeyVocabulary} defaultOpen>
            {vocabularyDimensions.map((dim) => (
              <DimensionBar key={dim} label={dimensionLabel(dim)} value={vocabulary.dimensions[dim]} />
            ))}
          </Section>

          <Section
            title={copy.journeyAchievements}
            badge={badges.length ? progressText('earnedCount', { n: badges.length }) : undefined}
          >
            {badges.length || lessons.length ? (
              <>
                {badges.map((b) => <Row key={b.badgeKey} label={badgeLabel(b.badgeKey)} value={readableDate(b.awardedAt)} />)}
                {lessons.length ? <Row label={copy.journeyLessons} value={`${lessons.length}`} /> : null}
              </>
            ) : (
              <Text style={[styles.subtleLeft, { color: j.muted }]}>{copy.journeyNoBadges}</Text>
            )}
          </Section>

          {profile.reflection?.from ? (
            <Card style={styles.card} testID="journey-reflection">
              <Text style={[styles.planTitle, { color: j.ink }]}>{copy.journeyDailyReflection}</Text>
              <Text style={[styles.name, { color: j.ink }]}>
                {profile.reflection.to && profile.reflection.to !== profile.reflection.from
                  ? `${profile.reflection.from} – ${profile.reflection.to}`
                  : profile.reflection.from}
              </Text>
            </Card>
          ) : null}

          {planHistory.length ? (
            <Section title={copy.journeyPlanHistory} badge={progressText('historyDays', { n: planHistory.length })}>
              {planHistory.slice(0, 7).map((p) => (
                <Row key={p.id} label={readableDate(p.date)} value={`${p.activitiesCompleted}/${p.activitiesTotal} ${copy.journeyPlanDay}`} />
              ))}
            </Section>
          ) : null}
      </>}
    />
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: SIDE, paddingTop: 8 },
  devLink: { fontSize: 12, textAlign: 'right' },
  tagline: { fontFamily: font.reading, fontSize: 16, lineHeight: 22 },
  subtle: { fontSize: 12, textAlign: 'center', marginTop: 10 },
  subtleLeft: { fontSize: 12, marginTop: 4 },
  card: { padding: 16, borderRadius: 18, gap: 8 },
  identityCard: { borderWidth: 1, gap: 12 },
  identity: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  avatarRing: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: { fontSize: 26, fontWeight: '700', textAlign: 'center' },
  identityText: { flex: 1 },
  nameHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { fontSize: 18, fontWeight: '700' },
  consistentBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  consistentBadgeText: { fontFamily: font.uiSemiBold, fontSize: 12 },
  identityFooterStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
  },
  identityMiniStat: { alignItems: 'center', flex: 1 },
  identityMiniValue: { fontFamily: font.uiSemiBold, fontSize: 13.5 },
  identityMiniLabel: { fontFamily: font.ui, fontSize: 12, marginTop: 1 },
  identityDivider: { width: StyleSheet.hairlineWidth, height: 24 },
  rings: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 4 },
  ring: { alignItems: 'center', gap: 6, flex: 1 },
  ringGraphic: { position: 'relative', alignItems: 'center', justifyContent: 'center' },
  ringCenterOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringPercentText: { fontFamily: font.uiSemiBold, fontSize: 14 },
  ringCaption: { fontFamily: font.uiSemiBold, fontSize: 13, textAlign: 'center' },
  ringSub: { fontFamily: font.ui, fontSize: 12, textAlign: 'center' },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  khatmBadge: { fontFamily: font.uiSemiBold, fontSize: 12.5 },
  khatmRing: { alignItems: 'center', gap: 10, marginVertical: 8 },
  khatmRemaining: { fontFamily: font.display, fontSize: 17, textAlign: 'center' },
  khatmStatsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  khatmStatCell: {
    flexGrow: 1,
    flexBasis: '45%',
    paddingVertical: 4,
  },
  khatmStatVal: { fontFamily: font.uiSemiBold, fontSize: 13.5 },
  khatmStatCap: { fontFamily: font.ui, fontSize: 12, marginTop: 1 },
  graceBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  graceBadgeText: { fontFamily: font.uiSemiBold, fontSize: 12 },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  sectionToggle: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, flexShrink: 1 },
  chevronOpen: { transform: [{ rotate: '90deg' }] },
  section: { fontSize: 18, fontWeight: '600', flexShrink: 1 },
  sectionBadge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  sectionBadgeText: { fontFamily: font.uiSemiBold, fontSize: 12 },
  sectionWrap: { gap: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 5 },
  rowLabel: { fontSize: 14, textTransform: 'capitalize' },
  rowValue: { fontSize: 14, fontWeight: '600' },
  habitCaption: { fontFamily: 'Inter-Medium', fontSize: 15 },
  habitSub: { fontFamily: 'Inter-Regular', fontSize: 13 },
  dimBlock: { gap: 5, paddingVertical: 4 },
  dimHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dimTrack: { height: 6, borderRadius: 3, overflow: 'hidden' },
  dimFill: { height: '100%', borderRadius: 3 },
  activityWrap: { gap: 10 },
  dots: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 4 },
  dot: { width: 11, height: 11 },
  activityLegendRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendSwatch: { width: 9, height: 9 },
  legendText: { fontFamily: font.ui, fontSize: 12 },
  activitySummaryText: { fontFamily: font.uiMedium, fontSize: 12 },
  actions: { flexDirection: 'row', gap: 10 },
  action: {
    flex: 1,
    textAlign: 'center',
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1,
    fontSize: 14,
    fontWeight: '600',
    overflow: 'hidden',
  },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: { flexGrow: 1, flexBasis: '46%', alignItems: 'center', padding: 13, borderRadius: 16, gap: 2 },
  metricAccentDot: { width: 6, height: 6, borderRadius: 3, marginBottom: 2 },
  metricValue: { fontSize: 20, fontWeight: '700' },
  metricCaption: { fontSize: 12, textAlign: 'center', fontWeight: '600' },
  metricSub: { fontSize: 12, textAlign: 'center' },
  planTitle: { fontSize: 15, fontWeight: '600', marginBottom: 6 },
  todayPlanPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  planChip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  planChipText: { fontFamily: font.uiMedium, fontSize: 12 },
  inlineCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 6,
    paddingVertical: 9,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  inlineCtaText: { fontFamily: font.uiSemiBold, fontSize: 13 },
});

/** The Journey tab on Android/web (QHVLE Phase 5, spec §16-17). */
export function JourneyNative() {
  const j = useJariya();
  const contentInset = useTabContentInset();
  const learnerId = useActiveLearnerId();
  const profile = useLearnerProfile(learnerId);
  const bottomInset = contentInset + 16;
  const { total } = useColumns();

  // LargeTitle already provides the scroll view; nesting another one double-pads and
  // creates competing scroll responders on Android. Content is its direct child.
  return (
    <LargeTitle
      title={copy.journey}
      right={
        <Fragment>
          <SyncBadge />
          <ProfileButton />
        </Fragment>
      }
      bottomInset={bottomInset}
      maxWidth={total + 2 * SIDE}
    >
      <View testID="journey-native" style={styles.content}>
        {profile.isLoading ? <Text style={{ color: j.muted }}>{progressText('loading')}</Text> : null}
        {profile.error ? <ErrorCard error={profile.error} onRetry={() => void profile.refetch()} /> : null}
        {profile.data ? <JourneyContent profile={profile.data} /> : null}
      </View>
    </LargeTitle>
  );
}
