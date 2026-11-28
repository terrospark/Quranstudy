import { router } from 'expo-router';
import { Divider, HStack, Image, RNHostView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { background, clipShape, cornerRadius, foregroundStyle, frame, lineLimit, minimumScaleFactor, padding } from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { SwiftCard, swiftFont, tappable } from '../../ui/swift';
import { usePrayerData } from './usePrayerData';
import { usePrayerNotificationSync } from './usePrayerNotificationSync';
import { formatPrayerTime, METHOD_SPECS, PRAYER_NAMES, type PrayerName } from './times';
import { prayerTileColours } from './colours';
import { usePrayerSettings } from './settings';
import { PrayerBackdrop } from './PrayerBackdrop';

/** Prayer times on Today: the next prayer leads, the five times sit in one row, the night times close it. */
export function PrayerCardSwift() {
  const j = useJariya();
  const prayer = usePrayerData();
  const settings = usePrayerSettings();
  const colours = prayerTileColours(settings.colours, j);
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
    <SwiftCard
      testID="prayer-card-swift"
      backdrop={
        <RNHostView>
          <PrayerBackdrop times={prayer.times} />
        </RNHostView>
      }
    >
      <HStack alignment="center" spacing={8}>
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.muted)]}>Next prayer</Text>
          <Text modifiers={[swiftFont('display', 17), foregroundStyle(j.ink), lineLimit(1), minimumScaleFactor(0.7)]}>
            {`${prayer.nextPrayer} ${formatPrayerTime(prayer.nextPrayerTime)}`}
          </Text>
        </VStack>
        <Spacer />
        <HStack
          spacing={8}
          modifiers={[
            padding({ horizontal: 16 }),
            frame({ minWidth: 44, minHeight: 44 }),
            background(colours.pill),
            clipShape('capsule'),
            ...tappable(copy.qiblaLink, () => {
              void haptics.select();
              router.navigate('/prayer/qibla');
            }),
          ]}
        >
          <Image systemName="location.north.circle" size={17} color={colours.accent} />
          <Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(colours.accent), lineLimit(1)]}>{copy.qiblaLink}</Text>
        </HStack>
        <Text
          modifiers={[
            swiftFont('uiSemiBold', 13),
            foregroundStyle(colours.accent),
            lineLimit(1),
            padding({ horizontal: 10, vertical: 5 }),
            background(colours.pill),
            clipShape('capsule'),
          ]}
        >
          {`in ${prayer.countdown}`}
        </Text>
      </HStack>
      <HStack spacing={6} alignment="center">
        {PRAYER_NAMES.map((name: PrayerName) => {
          const active = prayer.currentPrayer === name;
          return (
            <VStack
              key={name}
              alignment="center"
              spacing={4}
              modifiers={[
                padding({ horizontal: 2, vertical: 10 }),
                frame({ maxWidth: Infinity }),
                background(active ? colours.activeTile : colours.tile),
                cornerRadius(14),
              ]}
            >
              <Text modifiers={[swiftFont(active ? 'uiSemiBold' : 'ui', 12), foregroundStyle(active ? colours.activeName : colours.name), lineLimit(1)]}>{name}</Text>
              <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(active ? colours.activeTime : colours.time), lineLimit(1), minimumScaleFactor(0.75)]}>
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
