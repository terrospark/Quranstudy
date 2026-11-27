import { router } from 'expo-router';
import { HStack, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { accessibilityLabel, accessibilityValue, foregroundStyle, progressViewStyle, tint } from '@expo/ui/swift-ui/modifiers';
import { useChapters } from '../../api/queries';
import type { DailyPortionState } from '../../api/types';
import { copy } from '../../copy';
import { portionCard } from '../../features/river/portionCard';
import { haptics } from '../../haptics';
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
}

/**
 * The Daily Portion card on Today in SwiftUI: what to read today, how far along it is, and the one
 * filled button that opens it. Once the portion is read the card goes quiet. What it says comes
 * from `portionCard`, shared with the React Native twin.
 */
export function YourStreamSwift({ learnerId, state, error, onRetry, dueCount }: Props) {
  const j = useJariya();
  const chapters = useChapters().data ?? [];
  const lastReaderPath = useReaderPosition((s) => s.lastReaderPath);

  if (error) return <SwiftError error={error} onRetry={onRetry} />;
  if (state?.portionError) return <SwiftError error={new Error(PASSAGE_ERROR)} onRetry={onRetry} />;
  if (!state) return <SwiftLoading label="Loading" />;

  const card = portionCard(state, chapters, lastReaderPath);
  const go = (path: string) => {
    void haptics.select();
    router.push(path as never);
  };
  const review = dueCount > 0 ? <SwiftButton variant="tinted" fill={false} label={copy.review(dueCount)} onPress={() => go('/review')} /> : null;
  const eyebrow = <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.soft)]}>{copy.todayPortion}</Text>;
  const texts = (title: string, detail: string | null) => (
    <VStack alignment="leading" spacing={4}>
      <Text modifiers={[swiftFont('uiSemiBold', 20), foregroundStyle(j.ink)]}>{title}</Text>
      {detail ? <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{detail}</Text> : null}
    </VStack>
  );

  const setUp = () => {
    void haptics.select();
    router.push({ pathname: '/family/daily-goal', params: { id: learnerId } });
  };

  if (card.kind === 'unset') {
    return (
      <SwiftCard testID="your-stream">
        {eyebrow}
        <Text modifiers={[swiftFont('uiSemiBold', 20), foregroundStyle(j.ink)]}>{copy.noGoal}</Text>
        <SwiftButton label={copy.setGoal} onPress={setUp} />
        {review ? <HStack spacing={10}>{review}</HStack> : null}
      </SwiftCard>
    );
  }

  if (card.kind === 'done') {
    return (
      <SwiftCard testID="your-stream">
        {eyebrow}
        {texts(copy.doneToday, card.detail)}
        <HStack spacing={10}>
          <SwiftButton variant="tinted" fill={false} label={copy.keepReading} onPress={() => go(card.path)} />
          {review}
          <SwiftButton variant="plain" fill={false} label={copy.changePortion} onPress={setUp} />
        </HStack>
      </SwiftCard>
    );
  }

  const { done, goal, unit } = card;
  return (
    <SwiftCard testID="your-stream">
      <HStack spacing={8} alignment="center">
        {eyebrow}
        <Spacer />
        <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.soft)]}>{`${done}/${goal}`}</Text>
      </HStack>
      {texts(card.title, card.detail)}
      <ProgressView
        value={done / Math.max(goal, 1)}
        modifiers={[
          progressViewStyle('linear'),
          tint(j.accent),
          accessibilityLabel(`${done} of ${goal} ${copy.unitLabel(goal, unit)} read`),
          accessibilityValue(`${done} of ${goal}`),
        ]}
      />
      <SwiftButton label={card.action} onPress={() => go(card.path)} />
      <HStack spacing={10}>
        {review}
        <SwiftButton variant="plain" fill={false} label={copy.changePortion} onPress={setUp} />
      </HStack>
    </SwiftCard>
  );
}
