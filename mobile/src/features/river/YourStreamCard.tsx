import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import Svg, { Circle } from 'react-native-svg';
import { useChapters } from '../../api/queries';
import type { Chapter, WirdPortion, WirdState } from '../../api/types';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useReaderPosition } from '../../state/readerPosition';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Glass } from '../../ui/Glass';
import { ShimmerList } from '../../ui/Shimmer';
import { chapterOf } from '../reader/useVerse';
import { streamFill } from './fill';
import { MAX_FONT_SCALE } from '../../theme/type';

const PASSAGE_ERROR = "Couldn't load today's passage.";
const RING = 56;
const RING_STROKE = 6;

/** The first unread ayah of today's portion, or its surah once all are read. */
export function continuePath(portion: WirdPortion): string {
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

function Ring({ done, goal, fraction, label }: { done: number; goal: number; fraction: number; label: string }) {
  const j = useJariya();
  const c = RING / 2;
  const r = c - RING_STROKE / 2;
  const circumference = 2 * Math.PI * r;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: goal, now: Math.min(done, goal) }}
      style={styles.ring}
    >
      <Svg width={RING} height={RING}>
        <Circle cx={c} cy={c} r={r} fill="none" stroke={j.ringTrack} strokeWidth={RING_STROKE} />
        {fraction > 0 && (
          <Circle
            cx={c}
            cy={c}
            r={r}
            fill="none"
            stroke={j.accent}
            strokeWidth={RING_STROKE}
            strokeLinecap="round"
            strokeDasharray={`${circumference * fraction} ${circumference}`}
            transform={`rotate(-90 ${c} ${c})`}
          />
        )}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.ringLabelBox]}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.ringLabel, { color: j.ink }]}>
          {done}
        </Text>
      </View>
    </View>
  );
}

interface Props {
  learnerId: string;
  state: WirdState | undefined;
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
      <Glass kind="card" testID="your-stream" radius={24} style={styles.card}>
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
      </Glass>
    );
  }

  const { done, goal, fraction, unit } = fill;
  const joined = state.today.completed || fraction >= 1;
  const title = joined ? copy.streamJoined : copy.streamToGo(Math.max(0, goal - done), unit);
  return (
    <Glass kind="card" testID="your-stream" radius={24} style={styles.card}>
      <View style={styles.row}>
        <Ring
          done={done}
          goal={goal}
          fraction={fraction}
          label={`${done} of ${goal} ${copy.unitLabel(goal, unit)} read`}
        />
        <View style={styles.texts}>
          <Text style={[styles.title, { color: j.ink }]}>{title}</Text>
          {where && <Text style={[styles.detail, { color: j.soft }]}>{where}</Text>}
        </View>
      </View>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.continueReading}
          onPress={() => go(target ?? '/read')}
          style={[styles.primary, { backgroundColor: j.buttonFill }]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.primaryText, { color: j.buttonInk }]}>
            {copy.continueReading}
          </Text>
        </Pressable>
        {review}
      </View>
    </Glass>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  card: { marginHorizontal: 20, padding: 18, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  texts: { flex: 1, gap: 2 },
  title: { fontFamily: 'Inter-SemiBold', fontSize: 17, lineHeight: 23 },
  detail: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  ring: { width: RING, height: RING },
  ringLabelBox: { alignItems: 'center', justifyContent: 'center' },
  ringLabel: { fontFamily: 'Sora-SemiBold', fontSize: 15 },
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
