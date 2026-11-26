import { router } from 'expo-router';
import { HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { useJariya } from '../../../theme/theme';
import { SwiftButton, SwiftCard, swiftFont, tappable } from '../../../ui/swift';
import { usePracticeLessons } from '../usePracticeLessons';

const SESSION_CAP = 10;

/**
 * Ticket 01 (SwiftUI): Unified "Today's Practice" hero card above the Words | Grammar segmented picker.
 */
export function TodaysPracticeHeroSwift() {
  const j = useJariya();
  const v = usePracticeLessons();

  if (v.loading || (!v.nextLesson && v.dueCount <= 0)) return null;

  const batch = Math.min(SESSION_CAP, v.dueCount);
  const reviewing = v.dueCount > 0;

  if (reviewing) {
    return (
      <SwiftCard>
        <VStack alignment="leading" spacing={10}>
          <Text modifiers={[swiftFont('uiSemiBold', 12), foregroundStyle(j.accent)]}>
            {"TODAY'S PRACTICE · ~2 MIN"}
          </Text>
          <Text modifiers={[swiftFont('display', 20), foregroundStyle(j.ink)]}>
            {`Strengthen ${batch} due ${batch === 1 ? 'item' : 'items'}`}
          </Text>
          <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>
            {v.dueCount > SESSION_CAP
              ? `${v.dueCount} total in your FSRS queue · capped at ${SESSION_CAP} for a calm session`
              : 'Words and grammar ready for spaced repetition'}
          </Text>
          <SwiftButton
            label={`Review ${batch} due · ~2 min`}
            variant="filled"
            tone="teal"
            fill={false}
            onPress={() => router.push('/practice/length?mode=review')}
          />
          {v.nextLesson ? (
            <HStack
              spacing={6}
              alignment="center"
              modifiers={tappable(`Next lesson ${v.nextLesson.title}`, () =>
                router.push(`/practice/lesson?id=${encodeURIComponent(v.nextLesson!.id)}`),
              )}
            >
              <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.accent)]}>
                {`Or start next lesson: ${v.nextLesson.title} (${v.nextLesson.estimatedMinutes} min)`}
              </Text>
              <Spacer />
              <Image systemName="chevron.right" size={13} color={j.accent} />
            </HStack>
          ) : null}
        </VStack>
      </SwiftCard>
    );
  }

  return (
    <SwiftCard>
      <VStack alignment="leading" spacing={10}>
        <Text modifiers={[swiftFont('uiSemiBold', 12), foregroundStyle(j.accent)]}>
          {v.allComplete
            ? `CURRICULUM COMPLETE · ${v.completedCount}/${v.totalCount}`
            : `TODAY'S PRACTICE · ${v.nextLesson!.estimatedMinutes} MIN`}
        </Text>
        <Text modifiers={[swiftFont('display', 20), foregroundStyle(j.ink)]}>{v.nextLesson!.title}</Text>
        <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>{v.nextLesson!.subtitle}</Text>
        <SwiftButton
          label={`Start lesson · ${v.nextLesson!.estimatedMinutes} min`}
          variant="filled"
          tone="teal"
          fill={false}
          onPress={() => router.push(`/practice/lesson?id=${encodeURIComponent(v.nextLesson!.id)}`)}
        />
      </VStack>
    </SwiftCard>
  );
}
