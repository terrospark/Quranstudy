import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useChapters } from '../../api/queries';
import type { Chapter, DailyPortionSlice, DailyPortionState } from '../../api/types';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useReaderPosition } from '../../state/readerPosition';
import { useJariya } from '../../theme/theme';
import { withAlpha } from '../../theme/contrast';
import { ErrorCard } from '../../ui/ErrorCard';
import { Card } from '../../ui/primitives/Card';
import { ShimmerList } from '../../ui/Shimmer';
import { chapterOf } from '../reader/useVerse';
import { streamFill } from './fill';
import { MAX_FONT_SCALE } from '../../theme/type';

const PASSAGE_ERROR = "Couldn't load today's passage.";

/** The first unread ayah of today's portion, or its surah once all are read. */
export function continuePath(portion: DailyPortionSlice): string {
  const next = portion.keys.find((k) => !portion.done.includes(k));
  if (next) return `/reader/${chapterOf(next)}?verse=${Number(next.split(':')[1])}`;
  return `/reader/${chapterOf(portion.keys[0] ?? portion.from)}`;
}

/** "Al-Mulk, from ayah 5" for a reader path, or null when it is not one. */
export function whereLabel(path: string, chapters: Chapter[]): string | null {
  const m = /^\/reader\/(\d+)(?:\?verse=(\d+))?/.exec(path);
  if (!m) return null;
  const chapter = Number(m[1]);
  const name = chapters.find((c) => c.id === chapter)?.nameSimple ?? `Surah ${chapter}`;
  return copy.continueFrom(name, m[2] ? Number(m[2]) : null);
}

interface Props {
  learnerId: string;
  state: DailyPortionState | undefined;
  error: Error | null;
  onRetry: () => void;
  dueCount: number;
}

/** The active learner's day: how far to go, where to continue, and a way in. */
export function YourStreamCard({ learnerId, state, error, onRetry, dueCount }: Props) {
  const j = useJariya();
  const chapters = useChapters().data ?? [];
  const lastReaderPath = useReaderPosition((s) => s.lastReaderPath);

  if (error) return <ErrorCard error={error} message={copy.errorToday} onRetry={onRetry} />;
  if (state?.portionError) return <ErrorCard error={new Error(PASSAGE_ERROR)} message={copy.errorToday} onRetry={onRetry} />;
  if (!state) {
    return (
      <View style={styles.pad}>
        <ShimmerList rows={1} rowHeight={150} />
      </View>
    );
  }

  const fill = streamFill(state);
  const target = lastReaderPath ?? (state.portion ? continuePath(state.portion) : null);
  const where = target ? whereLabel(target, chapters) : null;
  const go = (path: string) => {
    void haptics.select();
    router.push(path as never);
  };

  const review =
    dueCount > 0 ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.review(dueCount)}
        onPress={() => go('/review')}
        style={[styles.secondary, { borderColor: j.accent }]}
      >
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.secondaryText, { color: j.ink }]}>
          {copy.review(dueCount)}
        </Text>
      </Pressable>
    ) : null;

  if (!fill) {
    return (
      <Card testID="your-stream" style={styles.card}>
        <Text style={[styles.title, { color: j.ink }]}>{copy.noGoal}</Text>
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.setGoal}
            onPress={() => go(`/family/${learnerId}`)}
            style={[styles.primary, { backgroundColor: j.buttonFill }]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.primaryText, { color: j.buttonInk }]}>
              {copy.setGoal}
            </Text>
          </Pressable>
          {review}
        </View>
      </Card>
    );
  }

  const { done, goal, fraction, unit } = fill;
  const joined = state.today.completed || fraction >= 1;
  const title = joined ? copy.streamJoined : copy.streamToGo(Math.max(0, goal - done), unit);
  const pct = Math.min(100, Math.round(fraction * 100));
  return (
    <Card testID="your-stream" style={styles.card}>
      <View style={styles.eyebrowRow}>
        <Text style={[styles.eyebrow, { color: j.accent }]}>DAILY READING</Text>
        <View style={[styles.pctPill, { backgroundColor: withAlpha(j.accent, 0.12) }]}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.pctText, { color: j.accent }]}>
            {joined ? 'Completed ✓' : `${Math.min(done, goal)}/${goal} · ${pct}%`}
          </Text>
        </View>
      </View>
      <View style={styles.row}>
        <View style={styles.texts}>
          <Text style={[styles.title, { color: j.ink }]}>{title}</Text>
          {where && <Text style={[styles.detail, { color: j.soft }]}>{where}</Text>}
        </View>
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={`${done} of ${goal} ${copy.unitLabel(goal, unit)} read`}
        accessibilityValue={{ min: 0, max: goal, now: Math.min(done, goal) }}
        style={[styles.progressTrack, { backgroundColor: withAlpha(j.accent, 0.14) }]}
      >
        <View style={[styles.progressFill, { width: `${Math.min(1, fraction) * 100}%`, backgroundColor: j.accent }]} />
      </View>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.continueReading}
          onPress={() => go(target ?? '/read')}
          style={({ pressed }) => [styles.primary, { backgroundColor: j.buttonFill, opacity: pressed ? 0.88 : 1 }]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.primaryText, { color: j.buttonInk }]}>
            {copy.continueReading}
          </Text>
        </Pressable>
        {review}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  card: { marginHorizontal: 20, padding: 18, gap: 14 },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  eyebrow: { fontFamily: 'Inter-SemiBold', fontSize: 11, letterSpacing: 0.9 },
  pctPill: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  pctText: { fontFamily: 'Inter-SemiBold', fontSize: 11.5, fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  texts: { flex: 1, gap: 3 },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 20, lineHeight: 26 },
  detail: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  progressTrack: { height: 6, width: '100%', overflow: 'hidden', borderRadius: 3 },
  progressFill: { height: '100%', borderRadius: 3 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  primary: {
    flexGrow: 1,
    minHeight: 48,
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { fontFamily: 'Inter-SemiBold', fontSize: 16, textAlign: 'center' },
  secondary: {
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { fontFamily: 'Inter-Medium', fontSize: 15 },
});
