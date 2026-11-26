import { router } from 'expo-router';
import { HStack, ProgressView, RNHostView, Spacer, Text } from '@expo/ui/swift-ui';
import { foregroundStyle, progressViewStyle, tint } from '@expo/ui/swift-ui/modifiers';
import { AccessibleText as RNText } from '../../ui/AccessibleText';
import type { DailyPortionDay } from '../../api/family';
import { copy } from '../../copy';
import { WeekDrops } from '../../features/river/WeekDrops';
import { useRootOfTheDayCard } from '../../features/roots/useRootOfTheDayCard';
import { useMemorizeSummary } from '../../features/today/useMemorizeSummary';
import { useReflectionText } from '../../features/today/useReflectionText';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { SwiftCard, SwiftError, SwiftLoading, swiftFont } from '../../ui/swift';

/** "The family flowed N ayat this week" beside the week's drops. */
export function WeekLineSwift({ days, weekAyat }: { days: DailyPortionDay[]; weekAyat: number | null }) {
  const j = useJariya();
  return (
    <SwiftCard>
      <HStack spacing={10} alignment="center">
        {weekAyat !== null ? (
          <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{copy.familyWeek(weekAyat)}</Text>
        ) : null}
        <Spacer />
        <RNHostView matchContents>
          <WeekDrops days={days} />
        </RNHostView>
      </HStack>
    </SwiftCard>
  );
}

export function RootOfTheDaySwift() {
  const j = useJariya();
  const card = useRootOfTheDayCard();
  if (card.status === 'hidden') return null;
  if (card.status === 'loading') return <SwiftLoading label="Loading" />;
  return (
    <SwiftCard onPress={card.open} label={card.a11yLabel} testID="root-of-the-day">
      <HStack spacing={8} alignment="center">
        <Text modifiers={[swiftFont('display', 18), foregroundStyle(j.ink)]}>{copy.rootOfTheDay}</Text>
        <Spacer />
        <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.accent)]}>Explore ›</Text>
      </HStack>
      <RNHostView matchContents>
        <RNText accessibilityLanguage="ar" style={{ fontFamily: 'NotoKufiArabic-SemiBold', fontSize: 30, color: j.ink, textAlign: 'center', writingDirection: 'rtl' }}>
          {card.letters}
        </RNText>
      </RNHostView>
      {card.meaning !== '' ? <Text modifiers={[swiftFont('display', 20), foregroundStyle(j.ink)]}>{card.meaning}</Text> : null}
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
  const fraction = total > 0 ? Math.min(1, Math.max(0, memorized / total)) : 0;
  const pct = total > 0 ? Math.round(fraction * 100) : null;
  return (
    <SwiftCard
      testID="memorize-card"
      onPress={() => {
        void haptics.select();
        router.navigate('/memorize');
      }}
      label={`Memorize: ${total > 0 ? `${memorized} of ${total}` : memorized} in Juz ${juz}`}
    >
      <HStack spacing={8} alignment="center">
        <Text modifiers={[swiftFont('display', 18), foregroundStyle(j.accent)]}>Memorize</Text>
        <Spacer />
        <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.soft)]}>{`Juz ${juz}`}</Text>
      </HStack>
      <HStack spacing={8} alignment="firstTextBaseline">
        <Text modifiers={[swiftFont('display', 28), foregroundStyle(j.ink)]}>{total > 0 ? `${memorized} / ${total}` : `${memorized}`}</Text>
        <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>ayahs memorized</Text>
        <Spacer />
        <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.soft)]}>
          {pct !== null ? `${pct}% · Open ›` : 'Open ›'}
        </Text>
      </HStack>
      {total > 0 ? (
        <ProgressView value={fraction} modifiers={[progressViewStyle('linear'), tint(j.accent)]} />
      ) : null}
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
      <HStack spacing={8} alignment="center">
        <Text modifiers={[swiftFont('display', 18), foregroundStyle(j.ink)]}>Reflection of the day</Text>
        <Spacer />
        <Text modifiers={[swiftFont('uiSemiBold', 11), foregroundStyle(j.accent)]}>QUR’AN</Text>
      </HStack>
      <RNHostView matchContents={{ vertical: true }}>
        <RNText accessibilityLanguage="ar" style={{ fontFamily: 'AmiriQuran', fontSize: 26, lineHeight: 52, textAlign: 'center', writingDirection: 'rtl', color: j.ink }}>
          {arabic}
        </RNText>
      </RNHostView>
      {translation.length > 0 ? <Text modifiers={[swiftFont('reading', 18, translation), foregroundStyle(j.ink)]}>{`“${translation}”`}</Text> : null}
      <Text modifiers={[swiftFont('uiMedium', 12.5), foregroundStyle(j.muted)]}>{credit}</Text>
    </SwiftCard>
  );
}
