import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import Svg, { Circle } from 'react-native-svg';
import { targetLabel, useTarget, type Target, type TargetProgress } from '../../api/hifz';
import { useChapters } from '../../api/queries';
import type { Chapter } from '../../api/types';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Glass } from '../../ui/Glass';
import { Shimmer } from '../../ui/Shimmer';

const RING = 56;
const STROKE = 5;

/** "Juz 30 · 3 / 564 ayat", plus "· On pace" or "· N behind this week" when a weekly pace is set. */
export function targetLine(t: Target, p: TargetProgress, chapters: Chapter[]): string {
  const base = `${targetLabel(t, chapters)} · ${p.memorized} / ${p.total} ayat`;
  if (t.weeklyPace === null) return base;
  const behind = t.weeklyPace - p.thisWeek;
  return behind > 0 ? `${base} · ${behind} behind this week` : `${base} · On pace`;
}

function ProgressRing({ share }: { share: number }) {
  const j = useJariya();
  const r = (RING - STROKE) / 2;
  const length = 2 * Math.PI * r;
  return (
    <Svg width={RING} height={RING} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Circle cx={RING / 2} cy={RING / 2} r={r} stroke={j.ringTrack} strokeWidth={STROKE} fill="none" />
      <Circle
        cx={RING / 2}
        cy={RING / 2}
        r={r}
        stroke={j.accent}
        strokeWidth={STROKE}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={`${length} ${length}`}
        strokeDashoffset={length * (1 - share)}
        transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
      />
    </Svg>
  );
}

/** The learner's memorization target and pace, or a link to set one. */
export function TargetCard({ learnerId }: { learnerId: string | null }) {
  const j = useJariya();
  const target = useTarget(learnerId);
  const chapters = useChapters();

  if (target.error) return <ErrorCard error={target.error} message={copy.errorMemorize} onRetry={() => void target.refetch()} />;
  if (!target.data) {
    return (
      <View accessible accessibilityLabel="Loading" accessibilityRole="progressbar" style={styles.pad}>
        <Shimmer width="100%" height={96} radius={20} />
      </View>
    );
  }

  const { target: t, progress: p } = target.data;
  if (!t || !p) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Set a memorization target"
        onPress={() => learnerId && router.push(`/family/${learnerId}`)}
        style={styles.pad}
      >
        <Glass style={styles.card}>
          <View style={styles.text}>
            <Text style={[styles.title, { color: j.ink }]}>Set a memorization target</Text>
            <Text style={[styles.detail, { color: j.soft }]}>
              Choose a juz or a range of surahs, and a weekly pace.
            </Text>
          </View>
          <Text style={[styles.chevron, { color: j.accent }]}>›</Text>
        </Glass>
      </Pressable>
    );
  }

  const share = p.total > 0 ? Math.min(1, p.memorized / p.total) : 0;
  return (
    <View style={styles.pad}>
      <Glass testID="target-card" style={styles.card}>
        <ProgressRing share={share} />
        <View style={styles.text}>
          <Text style={[styles.eyebrow, { color: j.accent }]}>Target</Text>
          <Text style={[styles.detail, { color: j.ink }]}>{targetLine(t, p, chapters.data ?? [])}</Text>
        </View>
      </Glass>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  card: { padding: 16, gap: 14, flexDirection: 'row', alignItems: 'center' },
  text: { flex: 1, gap: 4 },
  eyebrow: { fontFamily: 'Inter-SemiBold', fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase' },
  title: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  detail: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 21 },
  chevron: { fontFamily: 'Inter-SemiBold', fontSize: 24 },
});
