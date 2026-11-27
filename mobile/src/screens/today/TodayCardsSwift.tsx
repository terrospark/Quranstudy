import { router } from 'expo-router';
import { HStack, Spacer, Text } from '@expo/ui/swift-ui';
import { foregroundStyle, lineLimit, minimumScaleFactor } from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../copy';
import { lessonLine } from '../../features/today/NextLessonCard';
import { statTiles } from '../../features/today/statTiles';
import type { TodayLesson, TodayStats } from '../../features/today/useTodayCards';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { SwiftCard, swiftFont } from '../../ui/swift';

/** Streak, ayat read and this week, as equal tiles under the portion. */
export function StatTilesSwift({ stats }: { stats: TodayStats }) {
  const j = useJariya();
  return (
    <HStack testID="stat-tiles" spacing={10} alignment="top">
      {statTiles(stats).map((tile) => (
        <SwiftCard key={tile.key} compact testID="stat-tile" label={`${tile.label}, ${tile.value}`}>
          {/* One line that shrinks to fit: at the largest text sizes a third of the row is narrow. */}
          <Text testID="stat-tile-value" modifiers={[swiftFont('display', 20), foregroundStyle(j.ink), lineLimit(1), minimumScaleFactor(0.6)]}>
            {tile.value}
          </Text>
          <Text testID="stat-tile-label" modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft), lineLimit(2), minimumScaleFactor(0.8)]}>
            {tile.label}
          </Text>
        </SwiftCard>
      ))}
    </HStack>
  );
}

/** The next lesson in the course; tapping it opens that lesson. */
export function NextLessonSwift({ lesson }: { lesson: TodayLesson }) {
  const j = useJariya();
  const line = lessonLine(lesson);
  return (
    <SwiftCard
      testID="lesson-card"
      label={`${line}, ${lesson.title}`}
      onPress={() => {
        void haptics.select();
        router.push(`/practice/lesson?id=${lesson.id}` as never);
      }}
    >
      <Text modifiers={[swiftFont('uiMedium', 14), foregroundStyle(j.soft)]}>{line}</Text>
      <Text modifiers={[swiftFont('display', 18), foregroundStyle(j.ink)]}>{lesson.title}</Text>
    </SwiftCard>
  );
}

/** Memorized ayat that are due again. Drawn only when there are some. */
export function ReviewSwift({ due }: { due: number }) {
  const j = useJariya();
  if (due <= 0) return null;
  const count = copy.dueCount(due);
  return (
    <SwiftCard
      testID="review-card"
      label={`${copy.reviewStrengthen}, ${count}`}
      onPress={() => {
        void haptics.select();
        router.push('/review');
      }}
    >
      <HStack spacing={8} alignment="center">
        <Text modifiers={[swiftFont('display', 18), foregroundStyle(j.ink)]}>{copy.reviewStrengthen}</Text>
        <Spacer />
        <Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(j.accent)]}>{count}</Text>
      </HStack>
    </SwiftCard>
  );
}
