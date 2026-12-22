import { Capsule, HStack, Rectangle, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import { accessibilityAddTraits, accessibilityHidden, foregroundStyle, frame, padding, rotationEffect } from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../copy';
import { useHijri } from '../../features/prayer/usePrayerData';
import { dateLine } from '../../features/today/dateLine';
import { RULE } from '../../features/today/StarRule';
import { useLanguageCode } from '../../i18n/store';
import { useJariya } from '../../theme/theme';
import { size } from '../../theme/scale';
import { swiftFont } from '../../ui/swift';

type Props = {
  date: Date;
  /** Empty for a guest: the greeting then stands without a name. */
  name: string;
};

/** The top of Today: the date, Gregorian and Hijri, then the greeting over a small gold star rule. Progress lives in the portion card below. */
export function TodayBarSwift({ date, name }: Props) {
  const j = useJariya();
  const locale = useLanguageCode();
  const hijri = useHijri();
  return (
    <VStack alignment="leading" spacing={4} testID="today-bar">
      <Text modifiers={[swiftFont('uiMedium', size.subhead), foregroundStyle(j.muted)]}>
        {dateLine(date, hijri?.formatted ?? null, locale)}
      </Text>
      <Text modifiers={[swiftFont('display', size.title), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader'])]}>{copy.greeting(name)}</Text>
      <StarRuleSwift />
    </VStack>
  );
}

/**
 * The SwiftUI twin of `StarRule`: a short gold line, an eight-point star (two small squares, one
 * turned 45 degrees), a longer faint line. Native shapes only; hidden from VoiceOver.
 */
function StarRuleSwift() {
  const j = useJariya();
  // A square whose turned twin makes an eight-point star as wide as the RN one's.
  const side = Math.round(RULE.star * 0.72);
  const square = [frame({ width: side, height: side }), foregroundStyle(j.gold)];
  return (
    <HStack testID="today-star-rule" spacing={RULE.gap} alignment="center" modifiers={[padding({ top: 2 }), accessibilityHidden(true)]}>
      <Capsule modifiers={[frame({ width: RULE.lead, height: RULE.line }), foregroundStyle(j.gold)]} />
      <ZStack modifiers={[frame({ width: RULE.star, height: RULE.star })]}>
        <Rectangle modifiers={square} />
        <Rectangle modifiers={[...square, rotationEffect(45)]} />
      </ZStack>
      <Capsule modifiers={[frame({ width: RULE.tail, height: RULE.line }), foregroundStyle(j.goldFaint)]} />
    </HStack>
  );
}
