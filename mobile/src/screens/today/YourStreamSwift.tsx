import { router } from 'expo-router';
import { HStack, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { accessibilityLabel, accessibilityValue, foregroundStyle, progressViewStyle, tint } from '@expo/ui/swift-ui/modifiers';
import { useChapters } from '../../api/queries';
import type { DailyPortionState } from '../../api/types';
import { copy } from '../../copy';
import { streamFill } from '../../features/river/fill';
import { continuePath, whereLabel } from '../../features/river/YourStreamCard';
import { haptics } from '../../haptics';
import { useSessionAction } from '../../features/session/useSessionAction';
import { useReaderPosition } from '../../state/readerPosition';
import { useJariya } from '../../theme/theme';
import { SwiftButton, SwiftCard, SwiftError, SwiftLoading, swiftFont } from '../../ui/swift';

const PASSAGE_ERROR = "Couldn't load today's passage.";

interface Props {
  learnerId: string;
  state: DailyPortionState | undefined;
  error: Error | null;
  onRetry: () => void;
  dueCount: number;
  /** The portion and due count are both known, so the session button can say the right thing. */
  sessionReady: boolean;
}

/**
 * The top card of Today in SwiftUI: today's portion, how far along it is, and the one filled button
 * that starts it. Continue reading and Review sit beside it as quieter choices.
 */
export function YourStreamSwift({ learnerId, state, error, onRetry, dueCount, sessionReady }: Props) {
  const j = useJariya();
  const session = useSessionAction(learnerId, state?.portion ?? null, dueCount);
  const chapters = useChapters().data ?? [];
  const lastReaderPath = useReaderPosition((s) => s.lastReaderPath);

  if (error) return <SwiftError error={error} onRetry={onRetry} />;
  if (state?.portionError) return <SwiftError error={new Error(PASSAGE_ERROR)} onRetry={onRetry} />;
  if (!state) return <SwiftLoading label="Loading" />;

  const go = (path: string) => {
    void haptics.select();
    router.push(path as never);
  };
  const review = dueCount > 0 ? <SwiftButton variant="tinted" fill={false} label={copy.review(dueCount)} onPress={() => go('/review')} /> : null;

  const fill = streamFill(state);
  if (!fill) {
    return (
      <SwiftCard testID="your-stream">
        <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.soft)]}>{copy.todayPortion}</Text>
        <Text modifiers={[swiftFont('uiSemiBold', 20), foregroundStyle(j.ink)]}>{copy.noGoal}</Text>
        <SwiftButton label={copy.setGoal} onPress={() => go(`/family/${learnerId}`)} />
        <HStack spacing={10}>
          {sessionReady ? <SwiftButton variant="tinted" label={session.label} onPress={session.press} /> : null}
          {review}
        </HStack>
      </SwiftCard>
    );
  }

  const { done, goal, fraction, unit } = fill;
  const joined = state.today.completed || fraction >= 1;
  const title = joined ? copy.streamJoined : copy.streamToGo(Math.max(0, goal - done), unit);
  const target = lastReaderPath ?? (state.portion ? continuePath(state.portion) : null);
  const where = target ? whereLabel(target, chapters) : null;
  const pct = Math.min(100, Math.round(fraction * 100));
  return (
    <SwiftCard testID="your-stream">
      <HStack spacing={8} alignment="center">
        <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.soft)]}>{copy.todayPortion}</Text>
        <Spacer />
        <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.soft)]}>
          {joined ? 'Completed ✓' : `${Math.min(done, goal)}/${goal} · ${pct}%`}
        </Text>
      </HStack>
      <HStack spacing={14} alignment="center">
        <VStack alignment="leading" spacing={4}>
          <Text modifiers={[swiftFont('uiSemiBold', 20), foregroundStyle(j.ink)]}>{title}</Text>
          {where ? <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{where}</Text> : null}
        </VStack>
      </HStack>
      <ProgressView
        value={Math.min(done, goal) / Math.max(goal, 1)}
        modifiers={[
          progressViewStyle('linear'),
          tint(j.accent),
          accessibilityLabel(`${done} of ${goal} ${copy.unitLabel(goal, unit)} read`),
          accessibilityValue(`${done} of ${goal}`),
        ]}
      />
      {sessionReady ? <SwiftButton label={session.label} onPress={session.press} /> : null}
      <HStack spacing={10}>
        <SwiftButton variant="tinted" label={copy.continueReading} onPress={() => go(target ?? '/read')} />
        {review}
      </HStack>
    </SwiftCard>
  );
}
