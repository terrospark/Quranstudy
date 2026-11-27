import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useChapters } from '../../api/queries';
import type { DailyPortionState } from '../../api/types';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useReaderPosition } from '../../state/readerPosition';
import { useJariya } from '../../theme/theme';
import { withAlpha } from '../../theme/contrast';
import { ErrorCard } from '../../ui/ErrorCard';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Card } from '../../ui/primitives/Card';
import { ShimmerList } from '../../ui/Shimmer';
import { portionCard } from './portionCard';
import { MAX_FONT_SCALE } from '../../theme/type';

const PASSAGE_ERROR = "Couldn't load today's passage.";

interface Props {
  learnerId: string;
  state: DailyPortionState | undefined;
  error: Error | null;
  onRetry: () => void;
  dueCount: number;
}

/**
 * The Daily Portion card on Today: what to read today, how far along it is, and the one filled
 * button that opens it. Once the portion is read the card goes quiet. What it says comes from
 * `portionCard`, shared with the SwiftUI twin.
 */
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

  const card = portionCard(state, chapters, lastReaderPath);
  const go = (path: string) => {
    void haptics.select();
    router.push(path as never);
  };
  const review = dueCount > 0 ? <ActionButton variant="tinted" label={copy.review(dueCount)} onPress={() => go('/review')} /> : null;
  const eyebrow = <Text style={[styles.eyebrow, { color: j.soft }]}>{copy.todayPortion}</Text>;

  const setUp = () => {
    void haptics.select();
    router.push({ pathname: '/family/daily-goal', params: { id: learnerId } });
  };

  if (card.kind === 'unset') {
    return (
      <Card testID="your-stream" style={styles.card}>
        {eyebrow}
        <Text style={[styles.title, { color: j.ink }]}>{copy.noGoal}</Text>
        <ActionButton variant="filled" label={copy.setGoal} onPress={setUp} />
        {review ? <View style={styles.actions}>{review}</View> : null}
      </Card>
    );
  }

  if (card.kind === 'done') {
    return (
      <Card testID="your-stream" style={styles.card}>
        {eyebrow}
        <View style={styles.texts}>
          <Text style={[styles.title, { color: j.ink }]}>{copy.doneToday}</Text>
          {card.detail ? <Text style={[styles.detail, { color: j.soft }]}>{card.detail}</Text> : null}
        </View>
        <View style={styles.actions}>
          <ActionButton variant="tinted" label={copy.keepReading} onPress={() => go(card.path)} />
          {review}
          <ActionButton variant="plain" label={copy.changePortion} onPress={setUp} />
        </View>
      </Card>
    );
  }

  const { done, goal, unit } = card;
  return (
    <Card testID="your-stream" style={styles.card}>
      <View style={styles.eyebrowRow}>
        {eyebrow}
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.count, { color: j.soft }]}>
          {`${done}/${goal}`}
        </Text>
      </View>
      <View style={styles.texts}>
        <Text style={[styles.title, { color: j.ink }]}>{card.title}</Text>
        {card.detail ? <Text style={[styles.detail, { color: j.soft }]}>{card.detail}</Text> : null}
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={`${done} of ${goal} ${copy.unitLabel(goal, unit)} read`}
        accessibilityValue={{ min: 0, max: goal, now: done }}
        style={[styles.progressTrack, { backgroundColor: withAlpha(j.accent, 0.14) }]}
      >
        <View style={[styles.progressFill, { width: `${(done / Math.max(goal, 1)) * 100}%`, backgroundColor: j.accent }]} />
      </View>
      <ActionButton variant="filled" label={card.action} onPress={() => go(card.path)} />
      <View style={styles.actions}>
        {review}
        <ActionButton variant="plain" label={copy.changePortion} onPress={setUp} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  card: { marginHorizontal: 20, padding: 18, gap: 14 },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  eyebrow: { fontFamily: 'Inter-Medium', fontSize: 13 },
  count: { fontFamily: 'Inter-Medium', fontSize: 13, fontVariant: ['tabular-nums'] },
  texts: { gap: 3 },
  title: { fontFamily: 'Inter-SemiBold', fontSize: 20, lineHeight: 26 },
  detail: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  progressTrack: { height: 6, width: '100%', overflow: 'hidden', borderRadius: 3 },
  progressFill: { height: '100%', borderRadius: 3 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
