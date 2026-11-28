import { Button, HStack, Image, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityLabel,
  background,
  cornerRadius,
  foregroundStyle,
  frame,
  multilineTextAlignment,
  padding,
} from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { SwiftButton, SwiftCard, SwiftLoading, SwiftRNHostView, swiftFont } from '../../../ui/swift';
import { ReciteWords, openPhoneSettings, passageTitle, reciteBlocked, reciteStatus, type ReciteCardProps } from '../ReciteCard';

/** SwiftUI twin of the recite card. The wrapping Arabic word row is hosted so it lays out as in React Native. */
export function ReciteCardSwift({ view, passage, onReview }: ReciteCardProps) {
  const j = useJariya();
  const blocked = reciteBlocked(view.support);
  const status = reciteStatus(view, passage.ayat.length);
  return (
    <SwiftCard testID="recite-card-swift">
      <Text modifiers={[swiftFont('display', 22), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader'])]}>
        {passageTitle(passage)}
      </Text>
      <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{copy.reciteBody}</Text>
      {view.support === 'checking' ? (
        <VStack modifiers={[frame({ maxWidth: Infinity, minHeight: 96 })]}>
          <SwiftLoading label={copy.grammarLoading} />
        </VStack>
      ) : blocked ? (
        <>
          <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{blocked}</Text>
          {view.support === 'needs-download' ? (
            <SwiftButton label={copy.reciteDownload} systemImage="arrow.down.circle" onPress={view.download} />
          ) : null}
          {view.support === 'denied' ? (
            <SwiftButton label={copy.reciteOpenSettings} systemImage="gearshape" onPress={openPhoneSettings} />
          ) : null}
          <SwiftButton label={copy.nextUpReviewCta} variant="tinted" onPress={onReview} />
        </>
      ) : (
        <>
          <SwiftRNHostView>
            <View style={{ width: '100%' }}>
              <ReciteWords words={view.words} />
            </View>
          </SwiftRNHostView>
          <HStack
            spacing={12}
            modifiers={[
              padding({ top: 12, bottom: 12, leading: 14, trailing: 14 }),
              frame({ maxWidth: Infinity, alignment: 'leading' }),
              background(j.tintFill),
              cornerRadius(30),
            ]}
          >
            {view.complete ? null : (
              <Button
                onPress={view.toggle}
                modifiers={[accessibilityLabel(view.listening ? copy.reciteStop : copy.reciteStart)]}
              >
                <Image
                  systemName={view.listening ? 'stop.fill' : 'mic.fill'}
                  size={24}
                  color={view.listening ? j.ink : j.buttonInk}
                  modifiers={[frame({ width: 60, height: 60 }), background(view.listening ? j.gold : j.buttonFill), cornerRadius(30)]}
                />
              </Button>
            )}
            <VStack alignment="leading" spacing={4} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
              <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(j.ink)]}>{status.title}</Text>
              <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>{status.sub}</Text>
            </VStack>
            <Button
              onPress={view.complete ? view.restart : view.peek}
              modifiers={[accessibilityLabel(view.complete ? copy.reciteStartAgain : copy.reciteShowWord)]}
            >
              <Text
                modifiers={[
                  swiftFont('uiSemiBold', 14),
                  foregroundStyle(j.tintInk),
                  padding({ leading: 14, trailing: 14 }),
                  frame({ minHeight: 48 }),
                  background(j.card),
                  cornerRadius(24),
                ]}
              >
                {view.complete ? copy.reciteStartAgain : copy.reciteShowWord}
              </Text>
            </Button>
          </HStack>
          <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft), multilineTextAlignment('center'), frame({ maxWidth: Infinity })]}>
            {copy.recitePrivacy}
          </Text>
        </>
      )}
    </SwiftCard>
  );
}
