import { Fragment, useCallback, useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useActiveLearnerId } from '../../api/queries';
import { useLearnerProfile } from '../../api/profile';
import type { LearnerProfile, ProfileActivityDay } from '../../api/types';
import { copy } from '../../copy';
import { openReader } from '../../features/reader/SurahList';
import { haptics } from '../../haptics';
import { SyncBadge } from '../../sync/SyncBadge';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ErrorCard } from '../../ui/ErrorCard';
import { LargeTitle } from '../../ui/LargeTitle';
import { useTabContentInset } from '../../ui/NowPlaying';
import { ProfileButton } from '../../ui/ProfileButton';
import { Card } from '../../ui/primitives/Card';
import { ProgressLine } from '../../ui/ProgressLine';
import { ProgressRing } from '../../ui/primitives/ProgressRing';

const pct = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 100);
const unknown = (v: number | null, suffix = '%') => (v === null ? copy.journeyNotAssessed : `${pct(v)}${suffix}`);
const labelOf = (v: string | null) =>
  v ? v.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : '—';

function Ring({ value, caption }: { value: number; caption: string }) {
  const j = useJariya();
  return (
    <View style={styles.ring}>
      <ProgressRing value={value} size={64} label={`${caption}: ${pct(value)}%`} />
      <Text style={[styles.ringCaption, { color: j.muted }]}>{caption}</Text>
    </View>
  );
}

function Metric({ value, caption }: { value: string; caption: string }) {
  const j = useJariya();
  return (
    <Card style={styles.metric}>
      <Text accessibilityLabel={value} style={[styles.metricValue, { color: j.ink }]}>{value}</Text>
      <Text style={[styles.metricCaption, { color: j.muted }]}>{caption}</Text>
    </Card>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const j = useJariya();
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, { color: j.soft }]}>{label}</Text>
      <Text style={[styles.rowValue, { color: j.ink }]}>{value}</Text>
    </View>
  );
}

function ActivityDots({ days }: { days: ProfileActivityDay[] }) {
  const j = useJariya();
  const shown = days.slice(-28);
  return (
    <View style={styles.dots}>
      {shown.map((d) => {
        const bg = d.restDay ? j.muted : d.ayahsRead >= 3 ? j.accent : d.ayahsRead >= 1 ? j.teal : j.track;
        return (
          <View
            key={d.date}
            accessibilityLabel={`${d.date}: ${d.ayahsRead} ayat`}
            style={[styles.dot, { backgroundColor: bg, borderRadius: d.wirdCompleted ? 6 : 3 }]}
          />
        );
      })}
    </View>
  );
}

/** A collapsible section used for the longer profile lists (no RN accordion exists). */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const j = useJariya();
  return (
    <View style={styles.sectionWrap}>
      <Text
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${open ? 'collapse' : 'expand'}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((v) => !v)}
        style={[styles.section, { color: j.ink }]}
      >
        {`${open ? '▾' : '▸'}  ${title}`}
      </Text>
      {open ? <Card style={styles.card}>{children}</Card> : null}
    </View>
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
    <View style={styles.stack}>
      {__DEV__ ? (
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
      <Card style={styles.card} testID="journey-identity">
        <View style={styles.identity}>
          <Text accessibilityLabel="avatar" style={[styles.avatar, { color: j.accent, borderColor: j.outline }]}>
            {(profile.identity.displayName[0] ?? 'L').toUpperCase()}
          </Text>
          <View style={styles.identityText}>
            <Text style={[styles.name, { color: j.ink }]}>{profile.identity.displayName}</Text>
            <Text style={[styles.subtleLeft, { color: j.soft }]}>
              {labelOf(profile.identity.level)} · {labelOf(profile.identity.goal)}
            </Text>
            {since ? (
              <Text style={[styles.subtleLeft, { color: j.muted }]}>{copy.journeyMemberSince} {since}</Text>
            ) : null}
          </View>
        </View>
      </Card>

      <Text style={[styles.tagline, { color: j.soft }]}>{copy.journeyTagline}</Text>

      {/* C and G kept separate */}
      <Card style={styles.card} testID="journey-rings">
        <View style={styles.rings}>
          <Ring value={(habit?.consistency_28d ?? 0) / 100} caption={copy.journeyConsistency} />
          <Ring value={(habit?.goal_completion_28d ?? 0) / 100} caption={copy.journeyGoalCompletion} />
        </View>
        <Text style={[styles.subtle, { color: j.muted }]}>
          C {habit?.consistency_28d ?? 0}% · G {habit?.goal_completion_28d ?? 0}% · last 28 days
        </Text>
      </Card>

      <Card style={styles.card} testID="journey-streak">
        <Text style={[styles.planTitle, { color: j.ink }]}>{copy.journeyStreak}</Text>
        <Row label={copy.journeyStreak} value={`${streak?.current ?? 0}`} />
        <Row label={copy.journeyLongestStreak} value={`${streak?.longest ?? 0}`} />
        {streak?.lastCompleted ? <Row label={copy.journeyLastRead} value={streak.lastCompleted} /> : null}
      </Card>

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
          accessibilityLabel={`${copy.journeyStartRevision}: ${vocabulary.due}`}
          onPress={startRevision}
          style={[styles.action, { color: j.teal, borderColor: j.outline, backgroundColor: j.card }]}
          testID="journey-start-revision"
        >
          {`${copy.journeyStartRevision} (${vocabulary.due})`}
        </Text>
      </View>

      <Text style={[styles.section, { color: j.ink }]}>{copy.journeyAnalytics}</Text>
      <View style={styles.metrics}>
        <Metric value={String(reading.ayat_read)} caption={copy.journeyReading} />
        <Metric value={String(vocabulary.introduced)} caption={copy.journeyWordsLearned} />
        <Metric value={String(vocabulary.due)} caption={copy.journeyDue} />
        <Metric value={String(hifz.memorized)} caption={copy.journeyMemorized} />
      </View>

      {todayPlan ? (
        <Card style={styles.card} testID="journey-today-plan">
          <Text style={[styles.planTitle, { color: j.ink }]}>Today&apos;s plan</Text>
          <ProgressLine value={Math.min(1, analytics.targetCompletion)} />
          {todayPlan.estimatedDurationMinutes ? (
            <Text style={[styles.subtleLeft, { color: j.muted }]}>{`~${todayPlan.estimatedDurationMinutes} min`}</Text>
          ) : null}
        </Card>
      ) : null}

      <Section title={copy.journeyHifz}>
        <Row label={copy.journeyMemorized} value={`${hifz.memorized}`} />
        <Row label={copy.journeyLearning} value={`${hifz.learning}`} />
        {hifzDetail?.target ? (
          <>
            <Row label={copy.journeyTarget} value={labelOf(hifzDetail.target.scope)} />
            <Row label={copy.journeyMemorized} value={`${hifzDetail.target.memorizedInScope}`} />
            {hifzDetail.target.paceStatus ? (
              <Row label={copy.journeyTarget} value={hifzDetail.target.paceStatus === 'on_pace' ? copy.journeyOnPace : copy.journeyBehind} />
            ) : null}
          </>
        ) : (
          <Text style={[styles.subtleLeft, { color: j.muted }]}>{copy.journeyNoTarget}</Text>
        )}
      </Section>

      <Section title={copy.journeyStages}>
        {(['unseen', 'introduced', 'learning', 'developing', 'established', 'mastered'] as const).map((stage) => (
          <Row key={stage} label={labelOf(stage)} value={`${stageCounts[stage] ?? 0}`} />
        ))}
      </Section>

      <Text style={[styles.section, { color: j.ink }]}>{copy.journeyVocabulary}</Text>
      <Card style={styles.card}>
        {(['recognition', 'meaning', 'context', 'retention'] as const).map((dim) => (
          <Row key={dim} label={labelOf(dim)} value={unknown(vocabulary.dimensions[dim])} />
        ))}
      </Card>

      <Section title={copy.journeyAchievements}>
        {badges.length || lessons.length ? (
          <>
            {badges.map((b) => <Row key={b.badgeKey} label={labelOf(b.badgeKey)} value={b.awardedAt.slice(0, 10)} />)}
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
        <Section title={copy.journeyPlanHistory}>
          {planHistory.slice(0, 7).map((p) => (
            <Row key={p.id} label={p.date} value={`${p.activitiesCompleted}/${p.activitiesTotal} ${copy.journeyPlanDay}`} />
          ))}
        </Section>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 18, paddingTop: 8 },
  stack: { gap: 14 },
  devLink: { fontSize: 12 * MAX_FONT_SCALE, textAlign: 'right' },
  tagline: { fontSize: 15 * MAX_FONT_SCALE, lineHeight: 21 * MAX_FONT_SCALE },
  subtle: { fontSize: 12 * MAX_FONT_SCALE, textAlign: 'center', marginTop: 8 },
  subtleLeft: { fontSize: 12 * MAX_FONT_SCALE, marginTop: 4 },
  card: { padding: 16, borderRadius: 16 },
  identity: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  avatar: { fontSize: 28 * MAX_FONT_SCALE, fontWeight: '700', borderWidth: 1, borderRadius: 26, width: 52, height: 52, textAlign: 'center', textAlignVertical: 'center' },
  identityText: { flex: 1 },
  name: { fontSize: 18 * MAX_FONT_SCALE, fontWeight: '700' },
  rings: { flexDirection: 'row', justifyContent: 'space-around' },
  ring: { alignItems: 'center', gap: 6 },
  ringCaption: { fontSize: 12 * MAX_FONT_SCALE, textAlign: 'center' },
  section: { fontSize: 18 * MAX_FONT_SCALE, fontWeight: '600', marginTop: 6 },
  sectionWrap: { gap: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  rowLabel: { fontSize: 14 * MAX_FONT_SCALE, textTransform: 'capitalize' },
  rowValue: { fontSize: 14 * MAX_FONT_SCALE, fontWeight: '600' },
  dots: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 10 },
  dot: { width: 10, height: 10 },
  actions: { flexDirection: 'row', gap: 10 },
  action: {
    flex: 1, textAlign: 'center', paddingVertical: 12, borderRadius: 14,
    borderWidth: 1, fontSize: 14 * MAX_FONT_SCALE, fontWeight: '600', overflow: 'hidden',
  },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: { flexGrow: 1, flexBasis: '22%', alignItems: 'center', padding: 12, borderRadius: 14 },
  metricValue: { fontSize: 19 * MAX_FONT_SCALE, fontWeight: '700' },
  metricCaption: { fontSize: 11 * MAX_FONT_SCALE, marginTop: 2, textAlign: 'center' },
  planTitle: { fontSize: 15 * MAX_FONT_SCALE, fontWeight: '600', marginBottom: 10 },
});

/** The Journey tab on Android/web (QHVLE Phase 5, spec §16-17). */
export function JourneyNative() {
  const j = useJariya();
  const contentInset = useTabContentInset();
  const learnerId = useActiveLearnerId();
  const profile = useLearnerProfile(learnerId);
  const bottomInset = contentInset + 16;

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
    >
      <View testID="journey-native" style={styles.content}>
        {profile.isLoading ? <Text style={{ color: j.muted }}>Loading…</Text> : null}
        {profile.error ? <ErrorCard error={profile.error} onRetry={() => void profile.refetch()} /> : null}
        {profile.data ? <JourneyContent profile={profile.data} /> : null}
      </View>
    </LargeTitle>
  );
}
