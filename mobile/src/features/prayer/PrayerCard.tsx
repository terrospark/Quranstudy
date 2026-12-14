import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { type as typeTokens } from '../../theme/type';
import { Icon } from '../../ui/icons';
import { Card } from '../../ui/primitives/Card';
import { usePrayerData } from './usePrayerData';
import { formatPrayerTime, prayerTimeParts, PRAYER_NAMES, type PrayerName } from './times';
import { prayerTileColours } from './colours';
import { usePrayerSettings } from './settings';
import { PrayerBackdrop } from './PrayerBackdrop';
import { todayText, nextPrayerTileLabel, prayerNextLine, prayerSettingsLabel } from '../today/todayText';

/**
 * Prayer times on Today, as the board draws them: the title and where the times are for, the Qibla
 * pill, and the five times in one row with the next prayer filled. The night times keep one quiet
 * line underneath, since nowhere else shows them.
 */
export function PrayerCard() {
  const j = useJariya();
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
    <Card testID="prayer-card" style={styles.card}>
      <PrayerBackdrop times={prayer.times} />
      <View style={styles.heading}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={prayerSettingsLabel(prayer.city)}
          onPress={() => router.navigate('/settings')}
          style={({ pressed }) => [styles.headingText, pressed && styles.pressed]}
        >
          <Text numberOfLines={1} style={[styles.title, { color: j.ink }]}>{todayText.prayerTimesTitle}</Text>
          <Text numberOfLines={2} style={[styles.sub, { color: j.muted }]}>
            {prayerNextLine(prayer.city, prayer.nextPrayer, nextTime)}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.qiblaLink}
          onPress={() => {
            void haptics.select();
            router.navigate('/prayer/qibla');
          }}
          style={({ pressed }) => [styles.qibla, { borderColor: colours.accent }, pressed && styles.pressed]}
        >
          <Icon name="map" color={colours.accent} size={18} />
          <Text numberOfLines={1} style={[styles.qiblaText, { color: colours.accent }]}>{copy.qiblaLink}</Text>
        </Pressable>
      </View>

      <View style={styles.prayers}>
        {PRAYER_NAMES.map((name: PrayerName) => {
          const next = prayer.nextPrayer === name;
          const time = formatPrayerTime(prayer.times[name]);
          const { clock, period } = prayerTimeParts(prayer.times[name]);
          return (
            <View
              key={name}
              accessible
              accessibilityLabel={next ? nextPrayerTileLabel(name, time, prayer.countdown) : `${name}, ${time}`}
              style={[styles.prayer, { backgroundColor: next ? colours.activeTile : colours.tile }]}
            >
              <Text numberOfLines={1} style={[styles.prayerName, { color: next ? colours.activeName : colours.name }, next && styles.activeText]}>{name}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.time, { color: next ? colours.activeTime : colours.time }]}>
                {clock}
              </Text>
              {!!period && (
                <Text numberOfLines={1} style={[styles.period, { color: next ? colours.activeName : colours.name }]}>{period}</Text>
              )}
            </View>
          );
        })}
      </View>

      {night.length ? (
        <View testID="prayer-sunnah-strip" style={styles.night}>
          {night.map(([label, time]) => (
            <Text key={label} numberOfLines={1} style={[styles.nightText, { color: j.muted }]}>
              {`${label} `}
              <Text style={[styles.nightTime, { color: j.ink }]}>{formatPrayerTime(time)}</Text>
            </Text>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 20, padding: 16, gap: 12 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headingText: { flex: 1, minHeight: 44, justifyContent: 'center', gap: 2 },
  pressed: { opacity: 0.7 },
  // No fill, so the sun or moon behind the card shows through; a thin ring keeps it a button.
  qibla: { minHeight: 44, minWidth: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth * 2, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  qiblaText: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  title: { fontFamily: typeTokens.display, fontSize: 17, lineHeight: 22 },
  sub: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  prayers: { flexDirection: 'row', gap: 6 },
  prayer: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 14, paddingVertical: 10, paddingHorizontal: 2, gap: 4 },
  prayerName: { fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 15 },
  time: { fontFamily: 'Inter-SemiBold', fontSize: 15, fontVariant: ['tabular-nums'] },
  period: { fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 14, marginTop: -3 },
  activeText: { fontFamily: 'Inter-SemiBold' },
  night: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  nightText: { fontFamily: 'Inter-Regular', fontSize: 12, flexShrink: 1 },
  nightTime: { fontFamily: 'Inter-SemiBold' },
});
