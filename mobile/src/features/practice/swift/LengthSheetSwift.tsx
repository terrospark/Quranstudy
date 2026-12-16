import { useLocalSearchParams } from 'expo-router';
import { router } from '../../../navigation/router';
import { HStack, Text } from '@expo/ui/swift-ui';
import { accessibilityAddTraits, foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { SwiftButton, SwiftSheet, swiftFont } from '../../../ui/swift';
import { LENGTHS, quizPath } from '../lengthRoute';

/** "Choose a practice length" in SwiftUI: two buttons, carrying the mode and range on to the quiz. */
export function LengthSheetSwift() {
  const j = useJariya();
  const params = useLocalSearchParams<{ mode?: string; chapter?: string; from?: string; to?: string }>();
  return (
    <SwiftSheet testID="length-sheet-swift">
      <Text modifiers={[swiftFont('display', 20), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader'])]}>{copy.practiceLengthTitle}</Text>
      <HStack spacing={12}>
        {LENGTHS.map((n) => (
          <SwiftButton key={n} label={copy.lengthOption(n)} variant="tinted" fill={false} onPress={() => router.push(quizPath(params, n) as never)} />
        ))}
      </HStack>
    </SwiftSheet>
  );
}
