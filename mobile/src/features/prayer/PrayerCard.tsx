import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { Card } from '../../ui/primitives/Card';
import { Icon } from '../../ui/icons';
import { usePrayerData } from './usePrayerData';
import { usePrayerNotificationSync } from './usePrayerNotificationSync';
import { formatPrayerTime, METHOD_SPECS, PRAYER_NAMES, type PrayerName } from './times';
import { resolvePrayerColours } from './colours';
import { usePrayerSettings } from './settings';

export function PrayerCard() {
  const j = useJariya();
  const prayer = usePrayerData();
  const settings = usePrayerSettings();
  const colours = resolvePrayerColours(settings.colours, { accent: j.accent, highlight: j.surface, text: j.ink });
  usePrayerNotificationSync();
  const methodSpec = prayer.methodSpec ?? METHOD_SPECS[settings.method] ?? METHOD_SPECS.mwl;
  const sunnah = prayer.sunnah;
  const asrLabel = settings.asrSchool === 'hanafi' ? 'Hanafi' : 'Standard';

  return (
    <Card testID="prayer-card" style={[styles.card, { borderColor: j.cardBorder }]}>
      <View style={styles.heading}>
        <View style={styles.headingText}>
          <View style={styles.titleRow}>
            <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>Prayer times</Text>
            <View style={[styles.methodBadge, { backgroundColor: withAlpha(colours.accent, 0.12), borderColor: withAlpha(colours.accent, 0.3) }]}>
              <Text allowFontScaling={false} style={[styles.methodBadgeText, { color: colours.accent }]}>
                {`${methodSpec.shortLabel} · ${asrLabel}`}
              </Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Prayer location ${prayer.city}, tap to change settings`}
            onPress={() => router.navigate('/settings')}
            hitSlop={4}
          >
            <Text style={[styles.subtitle, { color: j.muted }]}>{prayer.city} · {prayer.hijri.formatted} ›</Text>
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open Qibla compass"
          onPress={() => router.push('/prayer/qibla')}
          style={[styles.qiblaButton, { borderColor: withAlpha(colours.accent, 0.4), backgroundColor: withAlpha(colours.accent, 0.08) }]}
        >
          <Icon name="target" color={colours.accent} size={14} />
          <Text style={[styles.qiblaText, { color: colours.accent }]}>Qibla</Text>
        </Pressable>
      </View>

      <View style={styles.prayers}>
        {PRAYER_NAMES.map((name: PrayerName) => {
          const active = prayer.currentPrayer === name;
          const isNext = !active && prayer.nextPrayer === name;
          return (
            <View
              key={name}
              accessibilityLabel={`${name}${active ? ', current prayer' : ''}, ${formatPrayerTime(prayer.times[name])}`}
              style={[
                styles.prayer,
                active && [styles.activePrayer, { backgroundColor: colours.highlight, borderColor: withAlpha(colours.accent, 0.45) }],
                isNext && { borderColor: j.cardBorder, borderWidth: StyleSheet.hairlineWidth },
              ]}
            >
              {active && <View style={[styles.activeDot, { backgroundColor: colours.accent }]} />}
              <Text style={[styles.prayerName, { color: active ? colours.accent : j.muted }, active && styles.activeName]}>{name}</Text>
              <Text style={[styles.time, { color: colours.text }, active && styles.activeTime]}>{formatPrayerTime(prayer.times[name])}</Text>
            </View>
          );
        })}
      </View>

      {sunnah ? (
        <View testID="prayer-sunnah-strip" style={[styles.sunnahStrip, { borderColor: j.cardBorder, backgroundColor: withAlpha(j.ink, 0.025) }]}>
          <View style={styles.sunnahCell}>
            <Text style={[styles.sunnahLabel, { color: j.muted }]}>Sunrise</Text>
            <Text style={[styles.sunnahTime, { color: j.ink }]}>{formatPrayerTime(sunnah.sunrise)}</Text>
          </View>
          <View style={[styles.sunnahDivider, { backgroundColor: j.cardBorder }]} />
          <View style={styles.sunnahCell}>
            <Text style={[styles.sunnahLabel, { color: j.muted }]}>Midnight</Text>
            <Text style={[styles.sunnahTime, { color: j.ink }]}>{formatPrayerTime(sunnah.middleOfTheNight)}</Text>
          </View>
          <View style={[styles.sunnahDivider, { backgroundColor: j.cardBorder }]} />
          <View style={styles.sunnahCell}>
            <Text style={[styles.sunnahLabel, { color: j.muted }]}>Last 3rd (Qiyam)</Text>
            <Text style={[styles.sunnahTime, { color: colours.accent }]}>{formatPrayerTime(sunnah.lastThirdOfTheNight)}</Text>
          </View>
        </View>
      ) : null}

      <View style={styles.countdownRow}>
        <View style={[styles.countdownPill, { backgroundColor: withAlpha(colours.accent, 0.1) }]}>
          <View style={[styles.pulseDot, { backgroundColor: colours.accent }]} />
          <Text style={[styles.countdown, { color: j.soft }]}>
            {`${prayer.nextPrayer} in ${prayer.countdown} · ${formatPrayerTime(prayer.nextPrayerTime)}`}
          </Text>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 20, padding: 16, gap: 12, borderRadius: 18 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  headingText: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 20 },
  methodBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  methodBadgeText: { fontFamily: 'Inter-SemiBold', fontSize: 10.5, letterSpacing: 0.2 },
  subtitle: { fontFamily: 'Inter-Regular', fontSize: 13, marginTop: 3 },
  qiblaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  qiblaText: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  prayers: { flexDirection: 'row', gap: 5 },
  prayer: {
    flex: 1,
    minHeight: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    paddingVertical: 6,
    gap: 3,
    position: 'relative',
  },
  activePrayer: {
    borderWidth: 1,
  },
  activeDot: {
    width: 4.5,
    height: 4.5,
    borderRadius: 2.25,
    marginBottom: 1,
  },
  prayerName: { fontFamily: 'Inter-Regular', fontSize: 11 },
  activeName: { fontFamily: 'Inter-SemiBold' },
  time: { fontFamily: 'Inter-Regular', fontSize: 12 },
  activeTime: { fontFamily: 'Inter-SemiBold' },
  sunnahStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 7,
    paddingHorizontal: 10,
  },
  sunnahCell: { flex: 1, alignItems: 'center', gap: 1 },
  sunnahDivider: { width: StyleSheet.hairlineWidth, height: 22 },
  sunnahLabel: { fontFamily: 'Inter-Regular', fontSize: 10.5 },
  sunnahTime: { fontFamily: 'Inter-SemiBold', fontSize: 11.5 },
  countdownRow: { alignItems: 'center' },
  countdownPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  pulseDot: { width: 6, height: 6, borderRadius: 3 },
  countdown: { fontFamily: 'Inter-Medium', fontSize: 13, textAlign: 'center' },
});
