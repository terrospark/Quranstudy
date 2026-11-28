import { Text, VStack } from '@expo/ui/swift-ui';
import { accessibilityAddTraits, foregroundStyle, frame, multilineTextAlignment } from '@expo/ui/swift-ui/modifiers';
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
          <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{status.title}</Text>
          <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{status.sub}</Text>
          {view.complete ? (
            <SwiftButton label={copy.reciteStartAgain} onPress={view.restart} />
          ) : (
            <>
              <SwiftButton
                label={view.listening ? copy.reciteStop : copy.reciteStart}
                systemImage={view.listening ? 'stop.fill' : 'mic.fill'}
                onPress={view.toggle}
              />
              <SwiftButton label={copy.reciteShowWord} variant="tinted" onPress={view.peek} />
            </>
          )}
          <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft), multilineTextAlignment('center'), frame({ maxWidth: Infinity })]}>
            {copy.recitePrivacy}
          </Text>
        </>
      )}
    </SwiftCard>
  );
}
