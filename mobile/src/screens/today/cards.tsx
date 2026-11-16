import { HStack, RNHostView, Spacer, Text } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { AccessibleText as RNText } from '../../ui/AccessibleText';
import type { WirdDay } from '../../api/family';
import { copy } from '../../copy';
import { WeekDrops } from '../../features/river/WeekDrops';
import { useRootOfTheDayCard } from '../../features/roots/useRootOfTheDayCard';
import { useMemorizeSummary } from '../../features/today/useMemorizeSummary';
import { useReflectionText } from '../../features/today/useReflectionText';
import { useJariya } from '../../theme/theme';
import { SwiftCard, SwiftError, SwiftLoading, swiftFont } from '../../ui/swift';

/** "The family flowed N ayat this week" beside the week's drops. */
export function WeekLineSwift({ days, weekAyat }: { days: WirdDay[]; weekAyat: number | null }) {
  const j = useJariya();
  return (
    <HStack spacing={10} alignment="center">
      {weekAyat !== null ? (
        <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{copy.familyWeek(weekAyat)}</Text>
      ) : null}
      <Spacer />
      <RNHostView matchContents>
        <WeekDrops days={days} />
      </RNHostView>
    </HStack>
  );
}

export function RootOfTheDaySwift() {
  const j = useJariya();
  const card = useRootOfTheDayCard();
  if (card.status === 'hidden') return null;
  if (card.status === 'loading') return <SwiftLoading label="Loading" />;
  return (
    <SwiftCard onPress={card.open} label={card.a11yLabel} testID="root-of-the-day">
      <Text modifiers={[swiftFont('uiSemiBold', 12), foregroundStyle(j.soft)]}>{copy.rootOfTheDay}</Text>
      <RNHostView matchContents>
        <RNText accessibilityLanguage="ar" style={{ fontFamily: 'NotoKufiArabic-SemiBold', fontSize: 28, color: j.ink, textAlign: 'center', writingDirection: 'rtl' }}>
          {card.letters}
        </RNText>
      </RNHostView>
      {card.meaning !== '' ? <Text modifiers={[swiftFont('ui', 16), foregroundStyle(j.ink)]}>{card.meaning}</Text> : null}
      {card.words !== '' ? <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.muted)]}>{card.words}</Text> : null}
    </SwiftCard>
  );
}

export function MemorizeSwift() {
  const j = useJariya();
  const card = useMemorizeSummary();
  if (card.status === 'hidden') return null;
  if (card.status === 'loading') return <SwiftLoading label="Loading" />;
  if (card.status === 'error') return <SwiftError error={card.error} onRetry={card.retry} />;
  const { juz, memorized, total } = card;
  return (
    <SwiftCard testID="memorize-card">
      <Text modifiers={[swiftFont('uiSemiBold', 12), foregroundStyle(j.accent)]}>Memorize</Text>
      <Text modifiers={[swiftFont('display', 28), foregroundStyle(j.ink)]}>{total > 0 ? `${memorized} / ${total}` : `${memorized}`}</Text>
      <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{`Juz ${juz}`}</Text>
    </SwiftCard>
  );
}

export function ReflectionSwift() {
  const j = useJariya();
  const reflection = useReflectionText();
  if (reflection.status === 'error') return <SwiftError error={reflection.error} onRetry={reflection.retry} />;
  if (reflection.status === 'empty') return null;
  if (reflection.status === 'loading') return <SwiftLoading label="Loading" />;
  const { arabic, translation, credit } = reflection;
  return (
    <SwiftCard testID="reflection-card">
      <Text modifiers={[swiftFont('uiSemiBold', 12), foregroundStyle(j.soft)]}>Reflection of the day</Text>
      <RNHostView matchContents={{ vertical: true }}>
        <RNText accessibilityLanguage="ar" style={{ fontFamily: 'AmiriQuran', fontSize: 26, lineHeight: 52, textAlign: 'center', writingDirection: 'rtl', color: j.ink }}>
          {arabic}
        </RNText>
      </RNHostView>
      {translation.length > 0 ? <Text modifiers={[swiftFont('reading', 16), foregroundStyle(j.ink)]}>{`“${translation}”`}</Text> : null}
      <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>{credit}</Text>
    </SwiftCard>
  );
}
