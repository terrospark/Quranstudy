import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useJariya } from '../../theme/theme';
import { Card } from '../../ui/primitives/Card';
import { usePrayerData } from './usePrayerData';
import { usePrayerNotificationSync } from './usePrayerNotificationSync';
import { formatPrayerTime, PRAYER_NAMES, type PrayerName } from './times';
import { resolvePrayerColours } from './colours';
import { usePrayerSettings } from './settings';

export function PrayerCard() {
  const j = useJariya();
  const prayer = usePrayerData();
  const settings = usePrayerSettings();
  const colours = resolvePrayerColours(settings.colours, { accent: j.accent, highlight: j.surface, text: j.ink });
  usePrayerNotificationSync();
  return (
    <Card testID="prayer-card" style={styles.card}>
      <View style={styles.heading}>
        <View>
          <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>Prayer times</Text>
          <Text style={[styles.subtitle, { color: j.muted }]}>{prayer.city} · {prayer.hijri.formatted}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open Qibla compass"
          onPress={() => router.push('/prayer/qibla')}
          style={[styles.qiblaButton, { borderColor: j.cardBorder }]}
        >
          <Text style={[styles.qiblaText, { color: colours.accent }]}>Qibla</Text>
        </Pressable>
      </View>
      <View style={styles.prayers}>
        {PRAYER_NAMES.map((name: PrayerName) => {
          const active = prayer.currentPrayer === name;
          return (
            <View
              key={name}
              accessibilityLabel={`${name}${active ? ', current prayer' : ''}, ${formatPrayerTime(prayer.times[name])}`}
              style={[styles.prayer, active && { backgroundColor: colours.highlight }]}
            >
              <Text style={[styles.prayerName, { color: active ? colours.accent : j.muted }, active && styles.activeName]}>{name}</Text>
              <Text style={[styles.time, { color: colours.text }, active && styles.activeTime]}>{formatPrayerTime(prayer.times[name])}</Text>
            </View>
          );
        })}
      </View>
      <Text style={[styles.countdown, { color: j.soft }]}>
        {`${prayer.nextPrayer} in ${prayer.countdown} · ${formatPrayerTime(prayer.nextPrayerTime)}`}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 20, padding: 16, gap: 12 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 20 },
  subtitle: { fontFamily: 'Inter-Regular', fontSize: 13, marginTop: 3 },
  qiblaButton: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7 },
  qiblaText: { fontFamily: 'Inter-Medium', fontSize: 13 },
  prayers: { flexDirection: 'row', gap: 4 },
  prayer: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 10, paddingVertical: 5, gap: 3 },
  prayerName: { fontFamily: 'Inter-Regular', fontSize: 11 },
  activeName: { fontFamily: 'Inter-SemiBold' },
  time: { fontFamily: 'Inter-Regular', fontSize: 12 },
  activeTime: { fontFamily: 'Inter-SemiBold' },
  countdown: { fontFamily: 'Inter-Medium', fontSize: 13, textAlign: 'center' },
});
