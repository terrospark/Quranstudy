import { useEffect, useMemo, useRef, useState } from 'react';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useJariya } from '../../theme/theme';
import { LargeTitle } from '../../ui/LargeTitle';
import { haptics } from '../../haptics';
import { usePrayerLocation } from './location';
import { distanceToKaabaKm, normalizeHeading, qiblaBearing, signedTurn } from './qibla';

const DIAL = 288;
const ALIGNED_DEG = 3;

/** One element placed on the dial at `deg` clockwise from the dial's top. */
function OnDial({ deg, children }: { deg: number; children: React.ReactNode }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', transform: [{ rotate: `${deg}deg` }] }]}>
      {children}
    </View>
  );
}

export function QiblaScreen() {
  const j = useJariya();
  const { location } = usePrayerLocation();
  const bearing = qiblaBearing(location.latitude, location.longitude);
  const km = Math.round(distanceToKaabaKm(location.latitude, location.longitude));
  const [heading, setHeading] = useState<number | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [spin] = useState(() => new Animated.Value(0));
  const unwrapped = useRef<number | null>(null);
  const wasAligned = useRef(false);

  useEffect(() => {
    let sub: Location.LocationSubscription | undefined;
    let mounted = true;
    void (async () => {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!permission.granted) throw new Error('denied');
        const watch = await Location.watchHeadingAsync((h) => {
          // trueHeading is tilt-compensated and corrected for magnetic declination; -1 means unknown.
          const raw = h.trueHeading >= 0 ? h.trueHeading : h.magHeading;
          if (!mounted || raw < 0) return;
          const next = normalizeHeading(raw);
          const prev = unwrapped.current;
          // Smooth along the shortest arc so the dial never whips round at 0/360.
          const target = prev === null ? next : prev + signedTurn(normalizeHeading(prev), next) * 0.4;
          unwrapped.current = target;
          // The dial turns on the native driver; the screen itself re-renders only when the whole
          // degree it shows (or the accuracy) changes, not on every sensor event.
          setHeading(Math.round(normalizeHeading(target)) % 360);
          setAccuracy(h.accuracy);
          Animated.timing(spin, { toValue: -target, duration: 140, easing: Easing.linear, useNativeDriver: true }).start();
        });
        // Leaving the screen while the permission prompt or the first reading was pending used to
        // leave the compass running in the background.
        if (!mounted) watch.remove();
        else sub = watch;
      } catch {
        if (mounted) setFailed(true);
      }
    })();
    return () => {
      mounted = false;
      sub?.remove();
    };
  }, [spin]);

  const turn = heading === null ? null : signedTurn(heading, bearing);
  const aligned = turn !== null && Math.abs(turn) <= ALIGNED_DEG;
  useEffect(() => {
    if (aligned && !wasAligned.current) void haptics.success();
    wasAligned.current = aligned;
  }, [aligned]);

  const ticks = useMemo(() => Array.from({ length: 72 }, (_, i) => i * 5), []);
  const rotate = spin.interpolate({ inputRange: [-100000, 100000], outputRange: ['-100000deg', '100000deg'] });
  const lit = aligned ? j.accent : j.ink;

  const message = failed
    ? 'Allow location to use the compass. The Qibla is still shown from the top of the dial.'
    : turn === null
      ? 'Finding north… hold your phone flat and away from metal.'
      : aligned
        ? 'You are facing the Qibla.'
        : `Turn ${Math.round(Math.abs(turn))}° ${turn > 0 ? 'right' : 'left'}`;

  return (
    <LargeTitle title="Qibla">
      <View style={styles.content}>
        <Text style={[styles.location, { color: j.muted }]}>{`${location.name} · ${km.toLocaleString()} km to the Kaaba`}</Text>

        <View style={styles.stage}>
          <View style={[styles.pointer, { borderBottomColor: lit }]} />
          <Animated.View
            style={[
              styles.dial,
              { borderColor: aligned ? j.accent : j.cardBorder, backgroundColor: j.card, transform: [{ rotate }] },
            ]}
          >
            {ticks.map((deg) => (
              <OnDial key={deg} deg={deg}>
                <View style={{ width: deg % 90 === 0 ? 2 : 1, height: deg % 15 === 0 ? 14 : 7, marginTop: 8, backgroundColor: deg % 90 === 0 ? j.ink : j.cardBorder }} />
              </OnDial>
            ))}
            {(['N', 'E', 'S', 'W'] as const).map((letter, i) => (
              <OnDial key={letter} deg={i * 90}>
                <Text style={[styles.cardinal, { color: letter === 'N' ? j.accent : j.muted, marginTop: 28 }]}>{letter}</Text>
              </OnDial>
            ))}
            <OnDial deg={bearing}>
              <View style={styles.qiblaMark}>
                <View style={[styles.qiblaLine, { backgroundColor: j.accent }]} />
                <View style={[styles.kaaba, { backgroundColor: '#111', borderColor: j.accent }]}>
                  <View style={[styles.kaabaBand, { backgroundColor: j.accent }]} />
                </View>
              </View>
            </OnDial>
            <View style={[styles.hub, { backgroundColor: j.ink }]} />
          </Animated.View>
        </View>

        <Text style={[styles.turn, { color: lit }]} accessibilityLiveRegion="polite">
          {message}
        </Text>
        <Text style={[styles.detail, { color: j.muted }]}>{`Qibla bearing ${Math.round(bearing)}° from true north`}</Text>
        {accuracy !== null && accuracy < 2 ? (
          <Text style={[styles.detail, { color: j.error }]}>Compass needs calibrating — wave your phone in a figure of eight.</Text>
        ) : null}

        <Pressable accessibilityRole="button" onPress={() => router.back()} style={[styles.back, { borderColor: j.cardBorder }]}>
          <Text style={{ color: j.ink }}>Done</Text>
        </Pressable>
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: 'center', gap: 14, paddingHorizontal: 24, paddingTop: 12 },
  location: { fontFamily: 'Inter-Regular', fontSize: 14 },
  stage: { width: DIAL, height: DIAL + 22, alignItems: 'center', justifyContent: 'flex-end' },
  pointer: {
    position: 'absolute',
    top: 0,
    zIndex: 2,
    borderLeftWidth: 11,
    borderRightWidth: 11,
    borderBottomWidth: 20,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    transform: [{ rotate: '180deg' }],
  },
  dial: { width: DIAL, height: DIAL, borderRadius: DIAL / 2, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  cardinal: { fontFamily: 'Fraunces-SemiBold', fontSize: 17 },
  qiblaMark: { alignItems: 'center', marginTop: 44 },
  qiblaLine: { width: 2, height: 62, opacity: 0.45, marginTop: 28, position: 'absolute' },
  kaaba: { width: 28, height: 28, borderRadius: 5, borderWidth: 1.5, overflow: 'hidden' },
  kaabaBand: { width: '100%', height: 4, marginTop: 6 },
  hub: { width: 10, height: 10, borderRadius: 5 },
  turn: { fontFamily: 'Fraunces-SemiBold', fontSize: 26, textAlign: 'center' },
  detail: { maxWidth: 320, fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  back: { minWidth: 100, alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 10 },
});
