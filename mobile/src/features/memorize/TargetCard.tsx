import { router } from '../../navigation/router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { targetLabel, useTarget, type Target, type TargetProgress } from '../../api/hifz';
import { useChapters } from '../../api/queries';
import type { Chapter } from '../../api/types';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Icon } from '../../ui/icons';
import { Card } from '../../ui/primitives/Card';
import { Shimmer } from '../../ui/Shimmer';

/** The target and how far along it is, plus the pace the server reported, when it reported one. */
export function targetLine(t: Target, p: TargetProgress, chapters: Chapter[]): string {
  const base = `${targetLabel(t, chapters)} · ${copy.ofAyat(p.memorized, p.total)}`;
  if (p.paceStatus === 'on_pace') return `${base} · ${copy.journeyOnPace}`;
  if (p.paceStatus !== 'behind') return base;
  const behind = (t.weeklyPace ?? 0) - p.thisWeek;
  return `${base} · ${behind > 0 ? copy.targetBehind(behind) : copy.journeyBehind}`;
}

/** Opens the target sheet for a learner: its own route, so it works with family hidden and on a child's phone. */
export const openTarget = (learnerId: string | null) => {
  if (learnerId) router.push({ pathname: '/memorize/target', params: { id: learnerId } });
};

/** The learner's memorization target and pace, or a link to set one. */
export function TargetCard({ learnerId }: { learnerId: string | null }) {
  const j = useJariya();
  const target = useTarget(learnerId);
  const chapters = useChapters();

  if (target.error) return <ErrorCard error={target.error} message={copy.errorMemorize} onRetry={() => void target.refetch()} />;
  if (!target.data) {
    return (
      <View accessible accessibilityLabel={copy.grammarLoading} accessibilityRole="progressbar" style={styles.pad}>
        <Shimmer width="100%" height={96} radius={20} />
      </View>
    );
  }

  const { target: t, progress: p } = target.data;
  if (!t || !p) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.setTarget}
        onPress={() => openTarget(learnerId)}
        style={styles.pad}
      >
        <Card style={styles.card}>
          <View style={styles.text}>
            <Text style={[styles.title, { color: j.ink }]}>{copy.setTarget}</Text>
            <Text style={[styles.detail, { color: j.soft }]}>{copy.setTargetBody}</Text>
          </View>
          <Icon name="chevron" color={j.soft} size={20} />
        </Card>
      </Pressable>
    );
  }

  const share = p.total > 0 ? Math.min(1, p.memorized / p.total) : 0;
  const goal = targetLabel(t, chapters.data ?? []);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${copy.profileTargetChange}, ${goal}`}
      onPress={() => openTarget(learnerId)}
      style={styles.pad}
    >
      <Card testID="target-card" style={[styles.card, styles.targetCard]}>
        <View style={styles.text}>
          <Text style={[styles.eyebrow, { color: j.accent }]}>{copy.targetLabelTitle}</Text>
          <Text accessibilityLiveRegion="polite" style={[styles.detail, { color: j.ink }]}>
            {targetLine(t, p, chapters.data ?? [])}
          </Text>
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={copy.targetProgress(goal)}
            accessibilityValue={{ min: 0, max: p.total, now: Math.min(p.memorized, p.total) }}
            style={[styles.progressTrack, { backgroundColor: j.outline }]}
          >
            <View style={[styles.progressFill, { width: `${share * 100}%`, backgroundColor: j.accent }]} />
          </View>
        </View>
        <Icon name="chevron" color={j.soft} size={20} />
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  card: { padding: 16, gap: 12 },
  targetCard: { flexDirection: 'row', alignItems: 'center' },
  text: { flex: 1, gap: 4 },
  eyebrow: { fontFamily: 'Inter-SemiBold', fontSize: 12 },
  title: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  detail: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 21 },
  progressTrack: { height: 6, width: '100%', overflow: 'hidden', borderRadius: 3, marginTop: 4 },
  progressFill: { height: '100%', borderRadius: 3 },
});
