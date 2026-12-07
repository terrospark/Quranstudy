import { router } from 'expo-router';
import { HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { background, clipShape, foregroundStyle, frame, lineLimit, minimumScaleFactor } from '@expo/ui/swift-ui/modifiers';
import type { SFSymbol } from 'sf-symbols-typescript';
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
    <HStack testID="stat-tiles" spacing={8} alignment="top">
      {statTiles(stats).map((tile) => (
        <SwiftCard key={tile.key} compact testID="stat-tile" label={`${tile.label}, ${tile.value}`}>
          {/* One line that shrinks to fit: at the largest text sizes a third of the row is narrow. */}
          <Text testID="stat-tile-value" modifiers={[swiftFont('display', 18), foregroundStyle(j.ink), lineLimit(1), minimumScaleFactor(0.6)]}>
            {tile.value}
          </Text>
          <Text testID="stat-tile-label" modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted)]}>
            {tile.label}
          </Text>
        </SwiftCard>
      ))}
    </HStack>
  );
}

/** A Today row as the prototype draws it: a tinted icon square, a small line above a heading, a chevron. */
function RowContent({ symbol, tone, subtitle, title }: { symbol: SFSymbol; tone: 'gold' | 'blue'; subtitle: string; title: string }) {
  const j = useJariya();
  return (
    <HStack spacing={12} alignment="center">
      <Image
        systemName={symbol}
        size={19}
        color={j.tealInk}
        modifiers={[frame({ width: 44, height: 44 }), background(tone === 'gold' ? j.goldFaint : j.sky.night), clipShape('roundedRectangle', 14)]}
      />
      <VStack alignment="leading" spacing={2}>
        <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>{subtitle}</Text>
        <Text modifiers={[swiftFont('display', 16), foregroundStyle(j.ink)]}>{title}</Text>
      </VStack>
      <Spacer />
      <Image systemName="chevron.forward" size={15} color={j.muted} />
    </HStack>
  );
}

/** The next lesson in the course; tapping it opens that lesson. */
export function NextLessonSwift({ lesson }: { lesson: TodayLesson }) {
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
      <RowContent symbol="book" tone="blue" subtitle={line} title={lesson.title} />
    </SwiftCard>
  );
}

/** Memorized ayat that are due again. Drawn only when there are some. */
export function ReviewSwift({ due }: { due: number }) {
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
      <RowContent symbol="target" tone="gold" subtitle={copy.reviewStrengthen} title={count} />
    </SwiftCard>
  );
}
