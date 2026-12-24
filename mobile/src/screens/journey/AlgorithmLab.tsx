import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router } from '../../navigation/router';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Card } from '../../ui/primitives/Card';
import { LargeTitle } from '../../ui/LargeTitle';
import { useJariya } from '../../theme/theme';
import { useActiveLearnerId } from '../../api/queries';
import { useAlgorithmVersion } from '../../api/reviewQueue';
import {
  useHabitDashboard,
  useHabitGoal,
  useLogReadingSession,
  useRecalculateHabitGoal,
  useSetHabitGoal,
} from '../../api/habits';
import { useGeneratePlan, useTodayPlan } from '../../api/dailyPlan';
import { useVocabExposure } from '../../api/vocabRecords';
import { useLearnerProfile } from '../../api/profile';
import { createReviewRequestId } from '../../api/vocab';
import { ApiError } from '../../api/errors';

/**
 * Dev-only QHVLE test harness. Not reachable in release builds (__DEV__ gate at the
 * route + entry button). Lets you drive each engine action with your real learner and
 * watch the stored result, so the algorithm can be verified on a physical device.
 */

const errText = (e: unknown) => (e instanceof ApiError ? `${e.status} ${e.code}: ${e.message}` : String(e));

function Row({ label, value }: { label: string; value: string | number | null | undefined }) {
  const j = useJariya();
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, { color: j.muted }]}>{label}</Text>
      <Text style={[styles.rowValue, { color: j.ink }]}>{value === null || value === undefined ? '—' : String(value)}</Text>
    </View>
  );
}

function Action({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const j = useJariya();
  return (
    <Text
      accessibilityRole="button"
      onPress={disabled ? undefined : onPress}
      style={[styles.action, { backgroundColor: j.buttonFill, opacity: disabled ? 0.4 : 1 }]}
    >
      <Text style={[styles.actionText, { color: j.buttonInk }]}>{label}</Text>
    </Text>
  );
}

export function AlgorithmLab() {
  const j = useJariya();
  const learnerId = useActiveLearnerId();
  const [status, setStatus] = useState('Ready.');
  // Fixed test goal of 20 ayahs — large enough that reduce_10/restart produce clear,
  // distinct proposals (round(20*0.9)=18, round(20*0.5)=10).
  const goalAmount = '20';

  const version = useAlgorithmVersion();
  const dashboard = useHabitDashboard(learnerId);
  const goal = useHabitGoal(learnerId);
  const plan = useTodayPlan(learnerId);
  const profile = useLearnerProfile(learnerId);

  const logSession = useLogReadingSession(learnerId);
  const setGoal = useSetHabitGoal(learnerId);
  const recalc = useRecalculateHabitGoal(learnerId);
  const generate = useGeneratePlan(learnerId);
  const exposure = useVocabExposure(learnerId);

  const refreshAll = useCallback(() => {
    void Promise.allSettled([
      dashboard.refetch(),
      goal.refetch(),
      plan.refetch(),
      profile.refetch(),
    ]);
  }, [dashboard, goal, plan, profile]);

  const run = useCallback(async (label: string, fn: () => Promise<unknown>) => {
    setStatus(`${label}…`);
    try {
      await fn();
      setStatus(`${label}: OK`);
      refreshAll();
    } catch (e) {
      setStatus(`${label} FAILED — ${errText(e)}`);
    }
  }, [refreshAll]);

  const onLogSession = () =>
    run('Log 5-ayah session', () =>
      logSession.mutateAsync({
        requestId: createReviewRequestId(),
        startedAt: new Date(Date.now() - 20 * 60_000).toISOString(),
        endedAt: new Date().toISOString(),
        startSurah: 2,
        startAyah: 1,
        endSurah: 2,
        endAyah: 5,
        ayahsCompleted: 5,
        activeDurationSeconds: 1200,
        readingMode: 'mushaf',
      }),
    );

  const onSetGoal = () =>
    run('Set goal', () => setGoal.mutateAsync({ amount: Math.max(1, Number(goalAmount) || 1) }));

  const onRecalc = () => run('Recalculate goal', () => recalc.mutateAsync());
  const onAccept = () => run('Accept proposal', () => setGoal.mutateAsync({ acceptAdjustment: true }));
  const onGenerate = () => run('Generate plan', () => generate.mutateAsync({ force: true }));
  const onExposure = () =>
    run('Record exposure', () =>
      exposure.mutateAsync({ lemma: 'ٱللَّه', location: '2:6:3', revealed: false }),
    );

  const d = dashboard.data;
  const g = goal.data;
  const p = plan.data;
  const v = version.data;

  return (
    <LargeTitle
      title="Algorithm Lab"
      right={
        <Text accessibilityRole="button" onPress={() => router.back()} style={[styles.done, { color: j.accent }]}>
          Done
        </Text>
      }
    >
      <ScrollView contentContainerStyle={styles.content} testID="algorithm-lab">
        <Card style={styles.card}>
          <Text style={[styles.h, { color: j.ink }]}>Environment</Text>
          <Row label="Learner" value={learnerId ?? 'none'} />
          <Row label="Algorithm version" value={v?.version ?? '—'} />
          <Row label="Habit window" value={v ? `${v.habit.evaluationWindowDays}d / adjust ${v.habit.goalAdjustmentDays}d` : '—'} />
          <Row label="New words / max reviews" value={v ? `${v.vocabulary.defaultNewWords} / ${v.vocabulary.maximumReviews}` : '—'} />
          <Row label="Scheduler" value={v ? `${v.retention.scheduler} ${v.retention.schedulerVersion}` : '—'} />
        </Card>

        <Card style={styles.card}>
          <Text style={[styles.h, { color: j.ink }]}>Habit engine (live)</Text>
          <Row label="Goal" value={d ? `${d.goal.amount} ${d.goal.unit}/day` : '—'} />
          <Row label="Today ayahs read" value={d?.today.ayahs_read ?? '—'} />
          <Row label="Qualifying today" value={d ? (d.today.qualifying ? 'yes' : 'no') : '—'} />
          <Row label="Today active seconds" value={d?.today.seconds ?? '—'} />
          <Row label="Consistency C" value={d ? `${d.metrics.consistency_pct}%` : '—'} />
          <Row label="Goal completion G" value={d ? `${d.metrics.goal_completion_pct}%` : '—'} />
          <Row label="Qualifying days 7/28" value={d ? `${d.metrics.qualifying_days_7} / ${d.metrics.qualifying_days_28}` : '—'} />
          <Row label="Inactivity days" value={d?.metrics.inactivity_days ?? '—'} />
          <Row label="Recovery" value={d?.recovery.mode ?? '—'} />
          <Row label="Pending adjustment" value={g?.pending ? `${g.pending.adjustment} → ${g.pending.recommendedAmount} (${g.pending.reason})` : 'none'} />
        </Card>

        <Card style={styles.card}>
          <Text style={[styles.h, { color: j.ink }]}>Daily plan (live)</Text>
          <Row label="Date" value={p?.date ?? '—'} />
          <Row label="Reading target" value={p ? `${p.reading.target} ${p.reading.unit}` : '—'} />
          <Row label="Due reviews" value={p?.vocabulary.dueReviews ?? '—'} />
          <Row label="New words" value={p?.vocabulary.newWords ?? '—'} />
          <Row label="Context exercises" value={p?.vocabulary.contextExercises ?? '—'} />
          <Row label="Est. minutes" value={p?.estimatedDurationMinutes ?? '—'} />
          <Row label="Plan version" value={p?.algorithmVersion ?? '—'} />
        </Card>

        <Card style={styles.card}>
          <Text style={[styles.h, { color: j.ink }]}>Actions</Text>
          <Text style={[styles.hint, { color: j.muted }]}>Tap an action, then watch the live cards update above.</Text>
          <Action label="Log 5-ayah reading session" onPress={onLogSession} disabled={!learnerId} />
          <Action label="Recalculate goal" onPress={onRecalc} disabled={!learnerId} />
          <Action label="Accept pending adjustment" onPress={onAccept} disabled={!learnerId} />
          <Action label="Generate / refresh today's plan" onPress={onGenerate} disabled={!learnerId} />
          <Action label="Record contextual exposure" onPress={onExposure} disabled={!learnerId} />
          <View style={styles.goalRow}>
            <Text style={[styles.goalLabel, { color: j.muted }]}>Set goal to</Text>
            <Text style={styles.goalInput}>{goalAmount}</Text>
            <Action label="Set" onPress={onSetGoal} disabled={!learnerId} />
          </View>
          <Action label="Refresh all" onPress={refreshAll} disabled={!learnerId} />
        </Card>

        <Card style={styles.card}>
          <Text style={[styles.h, { color: j.ink }]}>Last action</Text>
          <Text style={[styles.status, { color: j.soft }]} testID="algorithm-lab-status">{status}</Text>
        </Card>
      </ScrollView>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 60, gap: 14 },
  card: { padding: 16 },
  h: { fontSize: 17, fontWeight: '700', marginBottom: 10 },
  hint: { fontSize: 12, marginBottom: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 4 },
  rowLabel: { flexShrink: 1, fontSize: 13 },
  rowValue: { fontSize: 13, fontWeight: '600', textAlign: 'right', maxWidth: '60%' },
  action: { minHeight: 46, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginVertical: 5, paddingHorizontal: 12 },
  actionText: { fontSize: 14, fontWeight: '700' },
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 6 },
  goalLabel: { fontSize: 13 },
  goalInput: { fontSize: 14, fontWeight: '700', borderWidth: 1, borderColor: '#888', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  status: { fontSize: 13, lineHeight: 18 },
  done: { fontSize: 16, fontWeight: '600', minWidth: 44, minHeight: 44, textAlign: 'right', textAlignVertical: 'center' },
});
