import { router } from 'expo-router';
import { Button, HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { background, cornerRadius, foregroundStyle, frame, padding } from '@expo/ui/swift-ui/modifiers';
import { useJariya } from '../../theme/theme';
import { SwiftGlassCard, swiftFont } from '../../ui/swift';
import { gradientShapeStyle, prayerGradient } from './gradients';
import { usePrayerSettings } from './settings';
import { usePrayerData } from './usePrayerData';
import { usePrayerNotificationSync } from './usePrayerNotificationSync';
import { formatPrayerTime, PRAYER_NAMES, type PrayerName } from './times';

export function PrayerCardSwift() {
  const j = useJariya();
  const prayer = usePrayerData();
  const gradientId = usePrayerSettings((settings) => settings.gradient);
  const gradient = prayerGradient(gradientId, prayer.currentPrayer);
  usePrayerNotificationSync();
  return (
    <SwiftGlassCard
      testID="prayer-card-swift"
      surface={gradient ? gradientShapeStyle(gradient) : undefined}
    >
      <HStack alignment="center" spacing={8}>
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[swiftFont('display', 20), foregroundStyle(gradient?.ink ?? j.ink)]}>Prayer times</Text>
          <Text modifiers={[swiftFont('ui', 13), foregroundStyle(gradient?.muted ?? j.muted)]}>{`${prayer.city} · ${prayer.hijri.formatted}`}</Text>
        </VStack>
        <Spacer />
        <Button onPress={() => router.push('/prayer/qibla')}>
          <Image systemName="location.north.fill" size={16} color={gradient?.ink ?? j.ink} />
          <Text modifiers={[swiftFont('uiMedium', 14), foregroundStyle(gradient?.ink ?? j.ink)]}>Qibla</Text>
        </Button>
      </HStack>
      <HStack spacing={3} alignment="center">
        {PRAYER_NAMES.map((name: PrayerName) => {
          const active = prayer.currentPrayer === name;
          return (
            <VStack
              key={name}
              alignment="center"
              spacing={4}
              modifiers={[
                frame({ maxWidth: Infinity }),
                ...(active ? [padding({ horizontal: 3, vertical: 6 }), background(gradient?.activeSurface ?? j.surface), cornerRadius(9)] : []),
              ]}
            >
              <Text modifiers={[swiftFont(active ? 'uiSemiBold' : 'ui', 11), foregroundStyle(active ? gradient?.ink ?? j.accent : gradient?.muted ?? j.muted)]}>{name}</Text>
              <Text modifiers={[swiftFont(active ? 'uiSemiBold' : 'ui', 12), foregroundStyle(active ? gradient?.ink ?? j.ink : gradient?.soft ?? j.ink)]}>{formatPrayerTime(prayer.times[name])}</Text>
            </VStack>
          );
        })}
      </HStack>
      <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(gradient?.soft ?? j.soft)]}>
        {`${prayer.nextPrayer} in ${prayer.countdown} · ${formatPrayerTime(prayer.nextPrayerTime)}`}
      </Text>
    </SwiftGlassCard>
  );
}
