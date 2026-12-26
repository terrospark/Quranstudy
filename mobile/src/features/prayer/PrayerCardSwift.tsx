import { router } from '../../navigation/router';
import { HStack, Image, RNHostView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityElement,
  accessibilityLabel,
  background,
  clipShape,
  cornerRadius,
  foregroundStyle,
  frame,
  fixedSize,
  lineLimit,
  minimumScaleFactor,
  monospacedDigit,
  padding,
} from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useIsChildDevice } from '../../state/childDevice';
import { useSettingsClosed } from '../../state/childPhone';
import { useJariya } from '../../theme/theme';
import { SwiftCard, swiftFont, tappable } from '../../ui/swift';
import { mosquesText } from '../mosques/mosquesText';
import { usePrayerData } from './usePrayerData';
import { formatPrayerTime, PRAYER_NAMES, type PrayerName } from './times';
import { prayerTileColours } from './colours';
import { usePrayerSettings } from './settings';
import { PrayerBackdrop } from './PrayerBackdrop';
import { todayText, nextPrayerTileLabel, prayerLabel, prayerNextLine, prayerSettingsLabel, prayerTileLabel } from '../today/todayText';

/**
 * Prayer times on Today in SwiftUI, as the board draws them: the title and where the times are
 * for, the Qibla pill, and the five times in one row with the next prayer filled. The night times
 * keep one quiet line underneath, since nowhere else shows them.
 */
export function PrayerCardSwift() {
  const j = useJariya();
  const child = useIsChildDevice();
  const settingsClosed = useSettingsClosed();
  const prayer = usePrayerData();
  const settings = usePrayerSettings();
  const colours = prayerTileColours(settings.colours, j);
  const sunnah = prayer.sunnah;
  const nextTime = formatPrayerTime(prayer.nextPrayerTime);
  const night: [string, Date][] = sunnah
    ? [
        [todayText.prayerSunrise, sunnah.sunrise],
        [todayText.prayerMidnight, sunnah.middleOfTheNight],
        [todayText.prayerLastThird, sunnah.lastThirdOfTheNight],
      ]
    : [];

  return (
    <SwiftCard
      testID="prayer-card-swift"
      compact
      backdrop={
        <RNHostView>
          <PrayerBackdrop times={prayer.times} now={prayer.now} timeZone={prayer.location?.timeZone} accent={colours.accent} />
        </RNHostView>
      }
    >
      <HStack alignment="center" spacing={12}>
        <VStack
          alignment="leading"
          spacing={2}
          modifiers={[
            frame({ maxWidth: Infinity, minHeight: 44, alignment: 'leading' }),
            // A younger child's phone has no prayer settings to open, so the city line is just text.
            ...(settingsClosed ? [] : tappable(prayerSettingsLabel(prayer.city), () => router.navigate('/prayer-settings'))),
          ]}
        >
          <Text modifiers={[swiftFont('display', 17), foregroundStyle(j.ink)]}>{todayText.prayerTimesTitle}</Text>
          <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>
            {prayerNextLine(prayer.city, prayer.nextPrayer, nextTime)}
          </Text>
        </VStack>
        <HStack
          spacing={8}
          modifiers={[
            padding({ horizontal: 16 }),
            frame({ minWidth: 44, minHeight: 44 }),
            // No fill, so the sun behind the card shows through the Qibla button late in the day.
            clipShape('capsule'),
            ...tappable(copy.qiblaLink, () => {
              void haptics.select();
              router.navigate('/prayer/qibla');
            }),
          ]}
        >
          <Image systemName="location.north.circle" size={17} color={colours.accent} />
          <Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(colours.accent), fixedSize({ horizontal: true, vertical: false })]}>{copy.qiblaLink}</Text>
        </HStack>
      </HStack>
      <HStack spacing={6} alignment="center">
        {PRAYER_NAMES.map((name: PrayerName) => {
          const next = prayer.nextPrayer === name;
          const time = formatPrayerTime(prayer.times[name]);
          return (
            <VStack
              key={name}
              testID={next ? 'prayer-next-tile' : undefined}
              alignment="center"
              spacing={3}
              modifiers={[
                padding({ horizontal: 2, vertical: 7 }),
                frame({ maxWidth: Infinity }),
                // Only the next prayer is filled; the rest sit straight on the card.
                ...(next ? [background(colours.activeTile), cornerRadius(14)] : []),
                accessibilityElement('ignore'),
                accessibilityLabel(next ? nextPrayerTileLabel(name, time, prayer.countdown) : prayerTileLabel(prayerLabel(name), time)),
              ]}
            >
              <Text modifiers={[swiftFont(next ? 'uiSemiBold' : 'ui', 12), foregroundStyle(next ? colours.activeName : colours.name), lineLimit(1), minimumScaleFactor(0.5)]}>{prayerLabel(name)}</Text>
              <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(next ? colours.activeTime : colours.time), lineLimit(1), minimumScaleFactor(0.5), monospacedDigit()]}>
                {time}
              </Text>
            </VStack>
          );
        })}
      </HStack>
      {night.length ? (
        <HStack spacing={6} alignment="top">
          {night.flatMap(([label, time], i) => [
            ...(i > 0 ? [<Spacer key={`gap-${label}`} />] : []),
            // Label over time, so neither is cut short on a narrow phone.
            <VStack key={label} spacing={0} alignment={(['leading', 'center', 'trailing'] as const)[i]}>
              <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted)]}>{label}</Text>
              <Text modifiers={[swiftFont('uiSemiBold', 12), foregroundStyle(j.ink), fixedSize({ horizontal: true, vertical: false }), monospacedDigit()]}>{formatPrayerTime(time)}</Text>
            </VStack>,
          ])}
        </HStack>
      ) : null}
      {child ? null : (
        <HStack
          spacing={12}
          modifiers={[
            frame({ maxWidth: Infinity, minHeight: 44 }),
            ...tappable(mosquesText.link, () => {
              void haptics.select();
              router.navigate('/prayer/mosques');
            }),
          ]}
        >
          <Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(j.ink)]}>{mosquesText.link}</Text>
          <Spacer />
          <Image systemName="chevron.forward" size={13} color={j.muted} />
        </HStack>
      )}
    </SwiftCard>
  );
}
