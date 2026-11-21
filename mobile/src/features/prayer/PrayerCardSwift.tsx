import { router } from 'expo-router';
import { Button, HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { background, cornerRadius, foregroundStyle, frame, padding } from '@expo/ui/swift-ui/modifiers';
import { useJariya } from '../../theme/theme';
import { SwiftGlassCard, swiftFont } from '../../ui/swift';
import { usePrayerData } from './usePrayerData';
import { usePrayerNotificationSync } from './usePrayerNotificationSync';
import { formatPrayerTime, METHOD_SPECS, PRAYER_NAMES, type PrayerName } from './times';
import { resolvePrayerColours } from './colours';
import { usePrayerSettings } from './settings';

export function PrayerCardSwift() {
  const j = useJariya();
  const prayer = usePrayerData();
  const settings = usePrayerSettings();
  const colours = resolvePrayerColours(settings.colours, { accent: j.accent, highlight: j.surface, text: j.ink });
  usePrayerNotificationSync();
  const methodSpec = prayer.methodSpec ?? METHOD_SPECS[settings.method] ?? METHOD_SPECS.mwl;
  const sunnah = prayer.sunnah;
  const asrLabel = settings.asrSchool === 'hanafi' ? 'Hanafi' : 'Standard';

  return (
    <SwiftGlassCard testID="prayer-card-swift">
      <HStack alignment="center" spacing={8}>
        <VStack alignment="leading" spacing={2}>
          <HStack spacing={6} alignment="center">
            <Text modifiers={[swiftFont('display', 20), foregroundStyle(j.ink)]}>Prayer times</Text>
            <Text modifiers={[swiftFont('uiSemiBold', 11), foregroundStyle(colours.accent)]}>
              {`${methodSpec.shortLabel} · ${asrLabel}`}
            </Text>
          </HStack>
          <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>{`${prayer.city} · ${prayer.hijri.formatted}`}</Text>
        </VStack>
        <Spacer />
        <Button onPress={() => router.push('/prayer/qibla')}>
          <Image systemName="location.north.fill" size={16} color={j.ink} />
          <Text modifiers={[swiftFont('uiMedium', 14), foregroundStyle(colours.accent)]}>Qibla</Text>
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
                ...(active ? [padding({ horizontal: 3, vertical: 6 }), background(colours.highlight), cornerRadius(9)] : []),
              ]}
            >
              <Text modifiers={[swiftFont(active ? 'uiSemiBold' : 'ui', 11), foregroundStyle(active ? colours.accent : j.muted)]}>{name}</Text>
              <Text modifiers={[swiftFont(active ? 'uiSemiBold' : 'ui', 12), foregroundStyle(colours.text)]}>{formatPrayerTime(prayer.times[name])}</Text>
            </VStack>
          );
        })}
      </HStack>
      {sunnah ? (
        <HStack spacing={8} alignment="center">
          <Text modifiers={[swiftFont('ui', 11), foregroundStyle(j.muted)]}>
            {`Sunrise ${formatPrayerTime(sunnah.sunrise)}`}
          </Text>
          <Spacer />
          <Text modifiers={[swiftFont('ui', 11), foregroundStyle(j.muted)]}>
            {`Midnight ${formatPrayerTime(sunnah.middleOfTheNight)}`}
          </Text>
          <Spacer />
          <Text modifiers={[swiftFont('uiSemiBold', 11), foregroundStyle(colours.accent)]}>
            {`Last 3rd ${formatPrayerTime(sunnah.lastThirdOfTheNight)}`}
          </Text>
        </HStack>
      ) : null}
      <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.soft)]}>
        {`${prayer.nextPrayer} in ${prayer.countdown} · ${formatPrayerTime(prayer.nextPrayerTime)}`}
      </Text>
    </SwiftGlassCard>
  );
}
