import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { scale } from '../../theme/type';
import { Card } from '../../ui/primitives/Card';
import { usePrayerData } from './usePrayerData';
import { usePrayerNotificationSync } from './usePrayerNotificationSync';
import { formatPrayerTime, METHOD_SPECS, PRAYER_NAMES, type PrayerName } from './times';
import { resolvePrayerColours } from './colours';
import { usePrayerSettings } from './settings';

export function PrayerCard() {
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
    <Card testID="prayer-card" style={styles.card}>
      <View style={styles.heading}>
        <View style={styles.headingText}>
          <Text style={[styles.eyebrow, { color: j.muted }]}>Next prayer</Text>
          <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={[styles.title, { color: j.ink }]}>
            {`${prayer.nextPrayer} ${formatPrayerTime(prayer.nextPrayerTime)}`}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.qiblaLink}
          onPress={() => {
            void haptics.select();
            router.navigate('/prayer/qibla');
          }}
          style={styles.qibla}
        >
          <Text numberOfLines={1} style={[styles.qiblaText, { color: colours.accent }]}>{copy.qiblaLink}</Text>
        </Pressable>
        <View style={[styles.countdownPill, { backgroundColor: colours.highlight }]}>
          <Text numberOfLines={1} style={[styles.countdown, { color: colours.accent }]}>{`in ${prayer.countdown}`}</Text>
        </View>
      </View>

      <View style={styles.prayers}>
        {PRAYER_NAMES.map((name: PrayerName) => {
          const active = prayer.currentPrayer === name;
          return (
            <View
              key={name}
              accessible
              accessibilityLabel={`${name}${active ? ', current prayer' : ''}, ${formatPrayerTime(prayer.times[name])}`}
              style={[styles.prayer, active && { backgroundColor: colours.highlight }]}
            >
              <Text numberOfLines={1} style={[styles.prayerName, { color: active ? colours.accent : j.muted }, active && styles.activeText]}>{name}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.time, { color: colours.text }, active && styles.activeText]}>
                {formatPrayerTime(prayer.times[name])}
              </Text>
            </View>
          );
        })}
      </View>

      {night.length ? (
        <View testID="prayer-sunnah-strip" style={[styles.night, { borderTopColor: j.cardBorder }]}>
          {night.map(([label, time]) => (
            <View key={label} style={styles.nightCell}>
              <Text numberOfLines={1} style={[styles.prayerName, { color: j.muted }]}>{label}</Text>
              <Text numberOfLines={1} style={[styles.time, { color: j.ink }]}>{formatPrayerTime(time)}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Prayer location ${prayer.city}, tap to change settings`}
        onPress={() => router.navigate('/settings')}
        hitSlop={8}
      >
        <Text numberOfLines={1} style={[styles.footnote, { color: j.muted }]}>
          {`${prayer.city} · ${prayer.hijri.formatted} · ${methodSpec.shortLabel}, ${asrLabel} Asr`}
        </Text>
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 20, gap: 12 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  headingText: { flex: 1 },
  qibla: { minHeight: 44, minWidth: 44, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  qiblaText: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  eyebrow: { fontFamily: 'Inter-Medium', fontSize: 13 },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: scale.title },
  countdownPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  countdown: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  prayers: { flexDirection: 'row', gap: 4 },
  prayer: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 2, gap: 3 },
  prayerName: { fontFamily: 'Inter-Regular', fontSize: 12 },
  time: { fontFamily: 'Inter-Medium', fontSize: 13 },
  activeText: { fontFamily: 'Inter-SemiBold' },
  night: { flexDirection: 'row', gap: 4, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12 },
  nightCell: { flex: 1, alignItems: 'center', gap: 2 },
  footnote: { fontFamily: 'Inter-Regular', fontSize: 12 },
});
