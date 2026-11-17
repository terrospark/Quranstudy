import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useJariya } from '../../theme/theme';
import { Card } from '../../ui/primitives/Card';
import { prayerGradient } from './gradients';
import { usePrayerSettings } from './settings';
import { usePrayerData } from './usePrayerData';
import { usePrayerNotificationSync } from './usePrayerNotificationSync';
import { formatPrayerTime, PRAYER_NAMES, type PrayerName } from './times';

export function PrayerCard() {
  const j = useJariya();
  const prayer = usePrayerData();
  const gradientId = usePrayerSettings((settings) => settings.gradient);
  const gradient = prayerGradient(gradientId, prayer.currentPrayer);
  usePrayerNotificationSync();
  return (
    <Card
      testID="prayer-card"
      style={[
        styles.card,
        gradient ? { backgroundColor: 'transparent', overflow: 'hidden' } : null,
      ]}
    >
      {gradient ? (
        <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%">
          <Defs>
            <LinearGradient
              id="prayer-card-gradient"
              x1={gradient.startPoint.x}
              y1={gradient.startPoint.y}
              x2={gradient.endPoint.x}
              y2={gradient.endPoint.y}
            >
              {gradient.colors.map((color, index) => (
                <Stop key={color} offset={index / (gradient.colors.length - 1)} stopColor={color} />
              ))}
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#prayer-card-gradient)" />
        </Svg>
      ) : null}
      <View style={styles.heading}>
        <View>
          <Text accessibilityRole="header" style={[styles.title, { color: gradient?.ink ?? j.ink }]}>Prayer times</Text>
          <Text style={[styles.subtitle, { color: gradient?.muted ?? j.muted }]}>{prayer.city} · {prayer.hijri.formatted}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open Qibla compass"
          onPress={() => router.push('/prayer/qibla')}
          style={[styles.qiblaButton, { borderColor: j.cardBorder }]}
        >
          <Text style={[styles.qiblaText, { color: gradient?.ink ?? j.ink }]}>Qibla</Text>
        </Pressable>
      </View>
      <View style={styles.prayers}>
        {PRAYER_NAMES.map((name: PrayerName) => {
          const active = prayer.currentPrayer === name;
          return (
            <View
              key={name}
              accessibilityLabel={`${name}${active ? ', current prayer' : ''}, ${formatPrayerTime(prayer.times[name])}`}
              style={[styles.prayer, active && { backgroundColor: gradient?.activeSurface ?? j.surface }]}
            >
              <Text style={[styles.prayerName, { color: active ? gradient?.ink ?? j.ink : gradient?.muted ?? j.muted }, active && styles.activeName]}>{name}</Text>
              <Text style={[styles.time, { color: active ? gradient?.ink ?? j.ink : gradient?.soft ?? j.soft }, active && styles.activeTime]}>{formatPrayerTime(prayer.times[name])}</Text>
            </View>
          );
        })}
      </View>
      <Text style={[styles.countdown, { color: gradient?.soft ?? j.soft }]}>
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
