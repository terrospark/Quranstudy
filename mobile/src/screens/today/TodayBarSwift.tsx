import { Text, VStack } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../copy';
import { usePrayerData } from '../../features/prayer/usePrayerData';
import { dateLine } from '../../features/today/dateLine';
import { useLanguageCode } from '../../i18n/store';
import { useJariya } from '../../theme/theme';
import { scale } from '../../theme/type';
import { swiftFont } from '../../ui/swift';

type Props = {
  date: Date;
  /** Empty for a guest: the greeting then stands without a name. */
  name: string;
};

/** The top of Today: the date, Gregorian and Hijri, then the greeting. Progress lives in the portion card below. */
export function TodayBarSwift({ date, name }: Props) {
  const j = useJariya();
  const locale = useLanguageCode();
  const { hijri } = usePrayerData();
  return (
    <VStack alignment="leading" spacing={4} testID="today-bar">
      <Text modifiers={[swiftFont('uiMedium', scale.small), foregroundStyle(j.muted)]}>
        {dateLine(date, hijri?.formatted ?? null, locale)}
      </Text>
      <Text modifiers={[swiftFont('display', scale.title), foregroundStyle(j.ink)]}>{copy.greeting(name)}</Text>
    </VStack>
  );
}
