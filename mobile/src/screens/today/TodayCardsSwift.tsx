import { router } from '../../navigation/router';
import { HStack, Image, RNHostView, Spacer, Text, UnevenRoundedRectangle, VStack, ZStack } from '@expo/ui/swift-ui';
import { foregroundStyle, frame, padding } from '@expo/ui/swift-ui/modifiers';
import type { SFSymbol } from 'sf-symbols-typescript';
import { copy } from '../../copy';
import { lessonLine, lessonRoute } from '../../features/today/NextLessonCard';
import { StatTiles } from '../../features/today/StatTiles';
import { openReadPortion } from '../../features/portion/openReadPortion';
import type { NextUp } from '../../features/today/useNextUp';
import type { TodayLesson, TodayStats } from '../../features/today/useTodayCards';
import { NICHE } from '../../features/today/niche';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { useColumns } from '../../ui/primitives/columns';
import { SwiftCard, swiftFont } from '../../ui/swift';

/** The streak under the portion: the RN card, hosted and told its width; the page has the side margins. */
export function StatTilesSwift({ stats }: { stats: TodayStats }) {
  const { column } = useColumns();
  return (
    <RNHostView matchContents={{ vertical: true }}>
      <StatTiles stats={stats} width={column} />
    </RNHostView>
  );
}

/**
 * A Today row: the icon stands in an arched niche (round at the top, soft at the foot, like the
 * miḥrāb on the Ḥiṣn card's portal), a small line above a heading, a chevron. Native shapes only,
 * so the row costs no extra hosted view.
 */
function RowContent({ symbol, subtitle, title }: { symbol: SFSymbol; subtitle: string; title: string }) {
  const j = useJariya();
  return (
    <HStack spacing={14} alignment="center">
      <ZStack testID="today-row-niche" modifiers={[frame({ width: NICHE.width, height: NICHE.height })]}>
        <UnevenRoundedRectangle
          topLeadingRadius={NICHE.top}
          topTrailingRadius={NICHE.top}
          bottomLeadingRadius={NICHE.foot}
          bottomTrailingRadius={NICHE.foot}
          modifiers={[foregroundStyle(j.tintFill)]}
        />
        <Image systemName={symbol} size={22} color={j.tintInk} modifiers={[padding({ top: NICHE.drop })]} />
      </ZStack>
      <VStack alignment="leading" spacing={2}>
        <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>{subtitle}</Text>
        <Text modifiers={[swiftFont('display', 17), foregroundStyle(j.ink)]}>{title}</Text>
      </VStack>
      <Spacer />
      <Image systemName="chevron.forward" size={15} color={j.muted} />
    </HStack>
  );
}

/** The Learner's next ayah of Al-Fātiḥah; tapping it opens that ayah's lesson with the Malam. */
export function NextLessonSwift({ lesson }: { lesson: TodayLesson }) {
  const line = lessonLine(lesson);
  return (
    <SwiftCard
      testID="lesson-card"
      label={`${line}, ${copy.fatihahSit}`}
      onPress={() => {
        void haptics.select();
        router.push(lessonRoute(lesson) as never);
      }}
    >
      <RowContent symbol="point.topleft.down.to.point.bottomright.curvepath" subtitle={line} title={copy.fatihahSit} />
    </SwiftCard>
  );
}

/** Where reading carries on once today's portion is read; tapping it opens the reader there. */
export function NextUpSwift({ next }: { next: NextUp }) {
  return (
    <SwiftCard
      testID="next-up-card"
      label={`${next.subtitle}, ${next.title}`}
      onPress={() => {
        void haptics.select();
        openReadPortion(next.path);
      }}
    >
      <RowContent symbol="book" subtitle={next.subtitle} title={next.title} />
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
      <RowContent symbol="target" subtitle={copy.reviewStrengthen} title={count} />
    </SwiftCard>
  );
}
