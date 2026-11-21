import { router } from 'expo-router';
import { Divider, HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { foregroundStyle, lineLimit, padding } from '@expo/ui/swift-ui/modifiers';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { ProfileToolbarButton, SwiftButton, SwiftError, SwiftLoading, SwiftScreen, swiftFont, tappable } from '../../ui/swift';
import { useTodayData } from '../../features/today/useTodayData';

/** The Today tab as a SwiftUI screen: matches §3 wireframe (portion hero, hizb-quarter progress, review, reflection). */
export function TodaySwift() {
  const j = useJariya();
  const data = useTodayData();

  const handleContinue = () => {
    void haptics.select();
    router.push(data.targetPath as never);
  };

  const handleReview = () => {
    void haptics.select();
    router.push('/review');
  };

  const handleReflection = () => {
    if (data.reflectionPath) {
      void haptics.select();
      router.push(data.reflectionPath as never);
    }
  };

  return (
    <SwiftScreen title="Today" trailing={<ProfileToolbarButton />} onRefresh={data.refresh} testID="today-swift">
      <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.quiet)]}>{data.dateFormatted}</Text>

      {data.meFailed && data.meError ? (
        <SwiftError error={data.meError} onRetry={() => void data.refresh()} />
      ) : data.isLoading ? (
        <SwiftLoading label="Loading" />
      ) : (
        <VStack alignment="leading" spacing={12} modifiers={[padding({ top: 8 })]}>
          <VStack alignment="leading" spacing={8} modifiers={[padding({ vertical: 8 })]} testID="hero-section">
            <Text modifiers={[swiftFont('display', 40), foregroundStyle(j.ink)]}>{data.heroTitle}</Text>
            <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.quiet)]}>{data.heroSubtitle}</Text>
            <VStack modifiers={[padding({ top: 8 })]}>
              <SwiftButton label={data.buttonLabel} onPress={handleContinue} />
            </VStack>
          </VStack>

          <Divider modifiers={[padding({ vertical: 4 })]} />

          <HStack spacing={12} alignment="center" modifiers={[padding({ vertical: 6 })]} testID="quarters-row">
            <HStack spacing={6} alignment="center">
              {data.quarters.markers.map((filled, i) => (
                <Text
                  key={i}
                  modifiers={[
                    swiftFont('display', 20),
                    foregroundStyle(filled ? j.illumination : j.quiet),
                  ]}
                >
                  {filled ? '۞' : '◇'}
                </Text>
              ))}
            </HStack>
            <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.quiet)]}>{data.quarters.label}</Text>
          </HStack>

          <Divider modifiers={[padding({ vertical: 4 })]} />

          {data.dueCount > 0 ? (
            <HStack
              spacing={12}
              alignment="center"
              testID="due-row"
              modifiers={[
                padding({ vertical: 10 }),
                ...tappable(data.dueLabel, handleReview),
              ]}
            >
              <Text modifiers={[swiftFont('ui', 16), foregroundStyle(j.ink)]}>{data.dueLabel}</Text>
              <Spacer />
              <Image systemName="chevron.right" size={14} color={j.quiet} />
            </HStack>
          ) : null}

          {data.reflectionQuote ? (
            <HStack
              spacing={12}
              alignment="center"
              testID="reflection-row"
              modifiers={[
                padding({ vertical: 10 }),
                ...(data.reflectionPath ? tappable(data.reflectionQuote, handleReflection) : []),
              ]}
            >
              <Text modifiers={[swiftFont('reading', 16), foregroundStyle(j.ink), lineLimit(1)]}>
                {`${data.reflectionQuote} ${data.reflectionRef ?? ''}`}
              </Text>
              <Spacer />
              <Image systemName="chevron.right" size={14} color={j.quiet} />
            </HStack>
          ) : null}
        </VStack>
      )}
    </SwiftScreen>
  );
}
