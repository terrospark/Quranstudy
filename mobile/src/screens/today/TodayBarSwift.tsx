import { router } from 'expo-router';
import { HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { background, clipShape, foregroundStyle, frame, padding } from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../copy';
import { bandLine } from '../../features/today/bands';
import { haptics } from '../../haptics';
import type { DayBand } from '../../theme/palettes';
import { useJariya } from '../../theme/theme';
import { swiftFont, tappable } from '../../ui/swift';

type Props = {
  band: DayBand;
  date: Date;
  name: string;
  /** Consecutive days flowing; null while it is not known. */
  streak: number | null;
};

/**
 * The top of Today: a greeting, the time of day, and a streak chip that opens the Family tab.
 * Progress lives in the portion card below, once.
 */
export function TodayBarSwift({ band, date, name, streak }: Props) {
  const j = useJariya();
  // A streak of zero is not shown: nothing to celebrate, and nothing to scold.
  const streakLabel = streak !== null && streak > 0 ? copy.streakDays(streak) : null;
  return (
    <VStack alignment="leading" spacing={10} testID="today-bar">
      <HStack spacing={12} alignment="center">
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[swiftFont('uiSemiBold', 20), foregroundStyle(j.ink)]}>{copy.greeting(name)}</Text>
          <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.soft)]}>{bandLine(band, date)}</Text>
        </VStack>
        <Spacer />
        {streakLabel ? (
          <HStack
            spacing={6}
            alignment="center"
            modifiers={[
              padding({ horizontal: 12, vertical: 8 }),
              frame({ minHeight: 44 }),
              background(j.card),
              clipShape('capsule'),
              ...tappable(streakLabel, () => {
                void haptics.select();
                router.navigate('/family');
              }),
            ]}
          >
            <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(j.ink)]}>{String(streak)}</Text>
          </HStack>
        ) : null}
      </HStack>
    </VStack>
  );
}
