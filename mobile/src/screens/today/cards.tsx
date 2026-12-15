import { quranStyle, quranText } from '../../ui/QuranText';
import { HStack, Image, RNHostView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { AccessibleText as RNText } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { RootLettersBox, useRootOfTheDayLine } from '../../features/roots/RootOfTheDayCard';
import { useRootOfTheDayCard } from '../../features/roots/useRootOfTheDayCard';
import { useReflectionText } from '../../features/today/useReflectionText';
import { useJariya } from '../../theme/theme';
import { SwiftCard, SwiftError, SwiftLoading, swiftFont } from '../../ui/swift';

/** Root of the day as the board's compact row: the letters in a tint box, the label, the count, a chevron. */
export function RootOfTheDaySwift() {
  const j = useJariya();
  const card = useRootOfTheDayCard();
  const ready = card.status === 'ready';
  const line = useRootOfTheDayLine(ready ? card.letters : '', ready ? card.meaning : '');
  if (card.status === 'hidden') return null;
  if (card.status === 'loading') return <SwiftLoading label="Loading" />;
  return (
    <SwiftCard
      onPress={card.open}
      label={line && line !== card.meaning ? `${card.a11yLabel}, ${line}` : card.a11yLabel}
      testID="root-of-the-day"
    >
      <HStack spacing={14} alignment="center">
        <RNHostView matchContents>
          <RootLettersBox letters={card.letters} />
        </RNHostView>
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>{copy.rootOfTheDay}</Text>
          {line !== '' ? <Text modifiers={[swiftFont('display', 17, line), foregroundStyle(j.ink)]}>{line}</Text> : null}
        </VStack>
        <Spacer />
        <Image systemName="chevron.forward" size={15} color={j.muted} />
      </HStack>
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
      {/* The host view clips at its edges; the padding keeps tall marks on the first line and tails on the last inside it. */}
      <RNHostView matchContents={{ vertical: true }}>
        <RNText accessibilityLanguage="ar" style={{ ...quranStyle(26), textAlign: 'center', writingDirection: 'rtl', color: j.ink }}>
          {quranText(arabic)}
        </RNText>
      </RNHostView>
      {translation.length > 0 ? <Text modifiers={[swiftFont('reading', 18, translation), foregroundStyle(j.ink)]}>{`“${translation}”`}</Text> : null}
      <Text modifiers={[swiftFont('uiMedium', 12.5), foregroundStyle(j.muted)]}>{credit}</Text>
    </SwiftCard>
  );
}
