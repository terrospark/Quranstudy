import { router } from 'expo-router';
import { Divider, HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { background, clipShape, cornerRadius, foregroundStyle, frame, lineLimit, minimumScaleFactor, padding } from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { scale } from '../../theme/type';
import { useJariya } from '../../theme/theme';
import { SwiftCard, swiftFont, tappable } from '../../ui/swift';
import { usePrayerData } from './usePrayerData';
import { usePrayerNotificationSync } from './usePrayerNotificationSync';
import { formatPrayerTime, METHOD_SPECS, PRAYER_NAMES, type PrayerName } from './times';
import { resolvePrayerColours } from './colours';
import { usePrayerSettings } from './settings';

/** Prayer times on Today: the next prayer leads, the five times sit in one row, the night times close it. */
export function PrayerCardSwift() {
  const j = useJariya();
  const prayer = usePrayerData();
  const settings = usePrayerSettings();
  const colours = resolvePrayerColours(settings.colours, { accent: j.tintInk, highlight: j.tintFill, text: j.ink });
  usePrayerNotificationSync();
  const methodSpec = prayer.methodSpec ?? METHOD_SPECS[settings.method] ?? METHOD_SPECS.mwl;
  const sunnah = prayer.sunnah;
  const asrLabel = settings.asrSchool === 'hanafi' ? 'Hanafi' : 'Standard';
  const night: [string, Date][] = sunnah
    ? [
        ['Sunrise', sunnah.sunrise],
        ['Midnight', sunnah.middleOfTheNight],
        ['Last third', sunnah.lastThirdOfTheNight],
      ]
    : [];

  return (
    <SwiftCard testID="prayer-card-swift">
      <HStack alignment="center" spacing={8}>
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.muted)]}>Next prayer</Text>
          <Text modifiers={[swiftFont('display', scale.title), foregroundStyle(j.ink), lineLimit(1), minimumScaleFactor(0.7)]}>
            {`${prayer.nextPrayer} ${formatPrayerTime(prayer.nextPrayerTime)}`}
          </Text>
        </VStack>
        <Spacer />
        <HStack
          modifiers={[
            padding({ horizontal: 6 }),
            frame({ minWidth: 44, minHeight: 44 }),
            ...tappable(copy.qiblaLink, () => {
              void haptics.select();
              router.navigate('/prayer/qibla');
            }),
          ]}
        >
          <Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(colours.accent), lineLimit(1)]}>{copy.qiblaLink}</Text>
        </HStack>
        <Text
          modifiers={[
            swiftFont('uiSemiBold', 13),
            foregroundStyle(colours.accent),
            lineLimit(1),
            padding({ horizontal: 10, vertical: 5 }),
            background(colours.highlight),
            clipShape('capsule'),
          ]}
        >
          {`in ${prayer.countdown}`}
        </Text>
      </HStack>
      <HStack spacing={4} alignment="center">
        {PRAYER_NAMES.map((name: PrayerName) => {
          const active = prayer.currentPrayer === name;
          return (
            <VStack
              key={name}
              alignment="center"
              spacing={3}
              modifiers={[
                padding({ horizontal: 2, vertical: 8 }),
                frame({ maxWidth: Infinity }),
                ...(active ? [background(colours.highlight), cornerRadius(10)] : []),
              ]}
            >
              <Text modifiers={[swiftFont(active ? 'uiSemiBold' : 'ui', 12), foregroundStyle(active ? colours.accent : j.muted), lineLimit(1)]}>{name}</Text>
              <Text modifiers={[swiftFont(active ? 'uiSemiBold' : 'uiMedium', 13), foregroundStyle(colours.text), lineLimit(1), minimumScaleFactor(0.75)]}>
                {formatPrayerTime(prayer.times[name])}
              </Text>
            </VStack>
          );
        })}
      </HStack>
      {night.length ? (
        <>
          <Divider />
          <HStack spacing={4} alignment="center">
            {night.map(([label, time]) => (
              <VStack key={label} alignment="center" spacing={2} modifiers={[frame({ maxWidth: Infinity })]}>
                <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted), lineLimit(1)]}>{label}</Text>
                <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.ink), lineLimit(1)]}>{formatPrayerTime(time)}</Text>
              </VStack>
            ))}
          </HStack>
        </>
      ) : null}
      <Text
        modifiers={[
          swiftFont('ui', 12),
          foregroundStyle(j.muted),
          lineLimit(1),
          minimumScaleFactor(0.8),
          ...tappable(`Prayer location ${prayer.city}, tap to change settings`, () => router.navigate('/settings')),
        ]}
      >
        {`${prayer.city} · ${prayer.hijri.formatted} · ${methodSpec.shortLabel}, ${asrLabel} Asr`}
      </Text>
    </SwiftCard>
  );
}
