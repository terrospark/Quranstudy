import { useEffect, useState } from 'react';
import { Magnetometer } from 'expo-sensors';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useJariya } from '../../theme/theme';
import { LargeTitle } from '../../ui/LargeTitle';
import { usePrayerLocation } from './location';
import { normalizeHeading, qiblaBearing } from './qibla';

export function QiblaScreen() {
  const j = useJariya();
  const { location } = usePrayerLocation();
  const bearing = qiblaBearing(location.latitude, location.longitude);
  const [heading, setHeading] = useState<number | null>(null);
  const [available, setAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    let subscription: ReturnType<typeof Magnetometer.addListener> | undefined;
    let mounted = true;
    void Magnetometer.isAvailableAsync().then((supported) => {
      if (!mounted) return;
      setAvailable(supported);
      if (!supported) return;
      Magnetometer.setUpdateInterval(250);
      subscription = Magnetometer.addListener(({ x, y }) => {
        setHeading(normalizeHeading((Math.atan2(y, x) * 180) / Math.PI + 90));
      });
    }).catch(() => {
      if (mounted) setAvailable(false);
    });
    return () => {
      mounted = false;
      subscription?.remove();
    };
  }, []);

  const relative = heading === null ? bearing : normalizeHeading(bearing - heading);
  const turn = relative > 180 ? 360 - relative : relative;
  const turnDirection = relative > 180 ? 'counterclockwise' : 'clockwise';
  return (
    <LargeTitle title="Qibla">
      <View style={styles.content}>
        <Text style={[styles.location, { color: j.muted }]}>{location.name}</Text>
        <View style={[styles.compass, { borderColor: j.cardBorder, backgroundColor: j.card }]}>
          <Text style={[styles.north, { color: j.muted }]}>N</Text>
          <View style={[styles.tick, { backgroundColor: j.cardBorder }]} />
          <View style={[styles.arrowWrap, { transform: [{ rotate: `${relative}deg` }] }]}>
            <View style={[styles.arrowHead, { borderBottomColor: j.accent }]} />
            <View style={[styles.arrowStem, { backgroundColor: j.accent }]} />
          </View>
          <View style={[styles.center, { backgroundColor: j.ink }]} />
        </View>
        <Text accessibilityRole="header" style={[styles.degrees, { color: j.ink }]}>{`${Math.round(bearing)}° from north`}</Text>
        {available === false ? (
          <Text style={[styles.help, { color: j.muted }]}>This device has no compass sensor. The Qibla direction is shown relative to north.</Text>
        ) : heading === null ? (
          <Text style={[styles.help, { color: j.muted }]}>Hold your phone flat and rotate until the arrow points up.</Text>
        ) : (
          <Text style={[styles.help, { color: j.muted }]}>{`Turn ${Math.round(turn)}° ${turnDirection} to face the Qibla.`}</Text>
        )}
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={[styles.back, { borderColor: j.cardBorder }]}>
          <Text style={{ color: j.ink }}>Done</Text>
        </Pressable>
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: 'center', gap: 18, paddingHorizontal: 24, paddingTop: 20 },
  location: { fontFamily: 'Inter-Regular', fontSize: 15 },
  compass: { width: 260, height: 260, borderWidth: 1, borderRadius: 130, alignItems: 'center', justifyContent: 'center' },
  north: { position: 'absolute', top: 16, fontFamily: 'Inter-SemiBold', fontSize: 15 },
  tick: { position: 'absolute', top: 42, width: 1, height: 16 },
  arrowWrap: { position: 'absolute', width: 38, height: 132, alignItems: 'center', justifyContent: 'flex-start' },
  arrowHead: { zIndex: 1, borderLeftWidth: 16, borderRightWidth: 16, borderBottomWidth: 28, borderLeftColor: 'transparent', borderRightColor: 'transparent' },
  arrowStem: { width: 6, height: 82, marginTop: -1 },
  center: { width: 12, height: 12, borderRadius: 6 },
  degrees: { fontFamily: 'Fraunces-SemiBold', fontSize: 22 },
  help: { maxWidth: 320, fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 22, textAlign: 'center' },
  back: { minWidth: 100, alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 10 },
});
