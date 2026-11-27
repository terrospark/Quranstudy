import { HStack, RNHostView, Spacer, Text } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { AccessibleText as RNText } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { useRootOfTheDayCard } from '../../features/roots/useRootOfTheDayCard';
import { useReflectionText } from '../../features/today/useReflectionText';
import { useJariya } from '../../theme/theme';
import { SwiftCard, SwiftError, SwiftLoading, swiftFont } from '../../ui/swift';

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
        <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.accent)]}>{copy.explore}</Text>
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
