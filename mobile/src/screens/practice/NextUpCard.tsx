import { Text, VStack } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { SwiftButton, SwiftCard, swiftFont } from '../../ui/swift';

interface Props {
  due: number;
  onReview: () => void;
  onWordPath: () => void;
}

/** The one thing to do next: due reviews outrank new words. */
export function NextUpCard({ due, onReview, onWordPath }: Props) {
  const j = useJariya();
  const reviewing = due > 0;
  return (
    <SwiftCard>
      <VStack alignment="leading" spacing={10}>
        <Text modifiers={[swiftFont('uiMedium', 12), foregroundStyle(j.soft)]}>{copy.nextUpLabel.toUpperCase()}</Text>
        <Text modifiers={[swiftFont('display', 20), foregroundStyle(j.ink)]}>
          {reviewing ? copy.nextUpReview(due) : copy.nextUpContinue}
        </Text>
        <SwiftButton
          label={reviewing ? copy.nextUpReviewCta : copy.nextUpContinueCta}
          variant="filled"
          fill={false}
          onPress={reviewing ? onReview : onWordPath}
        />
      </VStack>
    </SwiftCard>
  );
}
