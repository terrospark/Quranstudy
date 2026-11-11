import { router } from 'expo-router';
import { HStack, Image, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  accessibilityValue,
  background,
  clipShape,
  foregroundStyle,
  onTapGesture,
  padding,
  progressViewStyle,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../copy';
import { bandLine } from '../../features/today/bands';
import { haptics } from '../../haptics';
import type { DayBand } from '../../theme/palettes';
import { useJariya } from '../../theme/theme';
import { swiftFont } from '../../ui/swift';

type Props = {
  band: DayBand;
  date: Date;
  name: string;
  /** Consecutive days flowing; null while it is not known. */
  streak: number | null;
  /** Today's progress toward the daily goal, or null with no goal. */
  goal: { done: number; goal: number; unit: 'ayahs' | 'pages' | 'minutes' } | null;
};

/**
 * The top of Today: a greeting and the time of day, a streak chip that opens the Family tab, and
 * a slim bar toward today's goal. It replaces the bare band line.
 */
export function TodayBarSwift({ band, date, name, streak, goal }: Props) {
  const j = useJariya();
  const streakLabel = streak === null ? null : copy.streakDays(streak);
  return (
    <VStack alignment="leading" spacing={10} testID="today-bar">
      <HStack spacing={12} alignment="center">
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[swiftFont('display', 20), foregroundStyle(j.ink)]}>{copy.greeting(name)}</Text>
          <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.soft)]}>{bandLine(band, date)}</Text>
        </VStack>
        <Spacer />
        {streakLabel ? (
          <HStack
            spacing={6}
            alignment="center"
            modifiers={[
              padding({ horizontal: 12, vertical: 8 }),
              background(j.card),
              clipShape('capsule'),
              onTapGesture(() => {
                void haptics.select();
                router.navigate('/family');
              }),
              accessibilityLabel(streakLabel),
            ]}
          >
            <Image systemName="flame.fill" size={16} color={j.flame} />
            <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(j.ink)]}>{String(streak)}</Text>
          </HStack>
        ) : null}
      </HStack>
      {goal ? (
        <ProgressView
          value={Math.min(goal.done, goal.goal) / Math.max(goal.goal, 1)}
          modifiers={[
            progressViewStyle('linear'),
            tint(j.accent),
            accessibilityLabel(copy.todayGoal(goal.done, goal.goal, goal.unit)),
            accessibilityValue(`${goal.done} of ${goal.goal}`),
          ]}
        />
      ) : null}
    </VStack>
  );
}
