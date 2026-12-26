import { useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';
import { router } from '../../navigation/router';
import { Animated, AppState, Linking, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { size, space } from '../../theme/scale';
import { useJariya } from '../../theme/theme';
import { LargeTitle } from '../../ui/LargeTitle';
import { numeric } from '../../theme/type';
import { haptics } from '../../haptics';
import { Icon } from '../../ui/icons';
import { watchCompass, type CompassWatch } from './compass';
import { usePrayerLocation } from './location';
import { usePrayerSettings } from './settings';
import { distanceToKaabaKm, normalizeHeading, qiblaBearing, signedTurn } from './qibla';
import { wholeNumber } from '../progress/progressText';
import { qiblaText, qiblaBearingLine, qiblaDistance, qiblaTurn } from './qiblaText';

const DIAL = 288;
const C = DIAL / 2;
const ALIGNED_DEG = 3;
/** Readings closer than this to the last one are sensor noise and do not move the dial. */
const DEADBAND_DEG = 0.6;
const TICKS = Array.from({ length: 72 }, (_, i) => i * 5);

/** A point `r` from the centre at `deg` clockwise from the top. */
function at(deg: number, r: number) {
  const rad = (deg * Math.PI) / 180;
  return { x: C + r * Math.sin(rad), y: C - r * Math.cos(rad) };
}

/**
 * The dial face, drawn as vectors so every tick, letter and the Kaaba stay sharp at any scale. It is
 * static: the whole face turns as one layer on the native driver.
 */
function DialFace({ bearing, aligned }: { bearing: number; aligned: boolean }) {
  const j = useJariya();
  const ring = aligned ? j.gold : j.cardBorder;
  const k = at(bearing, C - 74);
  const lineEnd = at(bearing, C - 92);
  return (
    <Svg width={DIAL} height={DIAL} viewBox={`0 0 ${DIAL} ${DIAL}`}>
      <Circle cx={C} cy={C} r={C - 1.5} fill={aligned ? j.goldFaint : j.card} stroke={ring} strokeWidth={aligned ? 3 : 1.5} />
      <Circle cx={C} cy={C} r={C - 40} fill="none" stroke={j.cardBorder} strokeWidth={StyleSheet.hairlineWidth * 2} />
      {TICKS.map((deg) => {
        const major = deg % 90 === 0;
        const mid = deg % 15 === 0;
        const a = at(deg, C - 8);
        const b = at(deg, C - 8 - (major ? 14 : mid ? 11 : 6));
        return (
          <Line
            key={deg}
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke={major ? j.ink : mid ? j.muted : j.cardBorder}
            strokeWidth={major ? 2 : 1}
            strokeLinecap="round"
          />
        );
      })}
      {(['N', 'E', 'S', 'W'] as const).map((letter, i) => {
        const p = at(i * 90, C - 40);
        return (
          <SvgText
            key={letter}
            x={p.x}
            y={p.y + 6}
            fontSize={17}
            fontFamily="Fraunces-SemiBold"
            textAnchor="middle"
            fill={letter === 'N' ? j.accent : j.muted}
            transform={`rotate(${i * 90} ${p.x} ${p.y})`}
          >
            {letter}
          </SvgText>
        );
      })}
      <Line x1={C} y1={C} x2={lineEnd.x} y2={lineEnd.y} stroke={j.accent} strokeOpacity={0.45} strokeWidth={2} strokeLinecap="round" strokeDasharray="2 5" />
      <G transform={`rotate(${bearing} ${k.x} ${k.y})`}>
        <Rect x={k.x - 14} y={k.y - 14} width={28} height={28} rx={5} fill="#111" stroke={aligned ? j.gold : j.accent} strokeWidth={1.5} />
        <Rect x={k.x - 13} y={k.y - 8} width={26} height={4} fill={j.gold} />
      </G>
      <Circle cx={C} cy={C} r={5} fill={j.ink} />
    </Svg>
  );
}

export function QiblaScreen() {
  const j = useJariya();
  const { location, status, request } = usePrayerLocation();
  const useDeviceLocation = usePrayerSettings((s) => s.useDeviceLocation);
  const bearing = qiblaBearing(location.latitude, location.longitude);
  const km = Math.round(distanceToKaabaKm(location.latitude, location.longitude));
  const [heading, setHeading] = useState<number | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  // Why the compass is off: location can still be asked for, only Settings can allow it, or no compass.
  const [blocked, setBlocked] = useState<'ask' | 'settings' | 'compass' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [spin] = useState(() => new Animated.Value(0));
  const [glow] = useState(() => new Animated.Value(0));
  const unwrapped = useRef<number | null>(null);
  const wasAligned = useRef(false);

  useEffect(() => {
    let sub: CompassWatch | undefined;
    let mounted = true;
    void (async () => {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!mounted && !permission.granted) return;
        if (!permission.granted) {
          setBlocked(permission.canAskAgain ? 'ask' : 'settings');
          return;
        }
        if (mounted) setBlocked(null);
        const watch = await watchCompass((h) => {
          // trueHeading is tilt-compensated and corrected for magnetic declination; -1 means unknown.
          const raw = h.trueHeading >= 0 ? h.trueHeading : h.magHeading;
          if (!mounted || raw < 0) return;
          const next = normalizeHeading(raw);
          const prev = unwrapped.current;
          const delta = prev === null ? 0 : signedTurn(normalizeHeading(prev), next);
          if (prev !== null && Math.abs(delta) < DEADBAND_DEG) return;
          // Follow the shortest arc, so the dial never whips round at 0/360.
          const target = prev === null ? next : prev + delta;
          unwrapped.current = target;
          // A soft spring from wherever the dial is now: each reading carries on the last movement
          // instead of starting and stopping, so the dial glides rather than steps.
          Animated.spring(spin, {
            toValue: -target,
            stiffness: 90,
            damping: 18,
            mass: 1,
            overshootClamping: false,
            restDisplacementThreshold: 0.05,
            restSpeedThreshold: 0.05,
            useNativeDriver: true,
          }).start();
          // The words re-render only when the whole degree shown (or the accuracy) changes.
          setHeading(Math.round(normalizeHeading(target)) % 360);
          setAccuracy(h.accuracy);
        });
        // Leaving the screen while the permission prompt or the first reading was pending used to
        // leave the compass running in the background.
        if (!mounted) watch.remove();
        else sub = watch;
      } catch {
        if (mounted) setBlocked('compass');
      }
    })();
    return () => {
      mounted = false;
      sub?.remove();
      spin.stopAnimation();
    };
  }, [spin, attempt]);

  // Back from Settings with location now allowed: start the compass without another tap.
  const needsPermission = blocked === 'ask' || blocked === 'settings';
  useEffect(() => {
    if (!needsPermission) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void Location.getForegroundPermissionsAsync().then(
        (permission) => {
          if (permission.granted) setAttempt((n) => n + 1);
        },
        () => undefined,
      );
    });
    return () => sub.remove();
  }, [needsPermission]);

  // The place was refused along with the compass; ask for it again once location is allowed. Only
  // once: a place that still cannot be had would otherwise be asked for without end.
  const compassOn = heading !== null;
  const askedAgain = useRef(false);
  useEffect(() => {
    if (!compassOn || !useDeviceLocation || status !== 'denied' || askedAgain.current) return;
    askedAgain.current = true;
    void request();
  }, [compassOn, useDeviceLocation, status, request]);

  const turn = heading === null ? null : signedTurn(heading, bearing);
  const aligned = turn !== null && Math.abs(turn) <= ALIGNED_DEG;
  useEffect(() => {
    if (aligned && !wasAligned.current) void haptics.success();
    wasAligned.current = aligned;
    Animated.timing(glow, { toValue: aligned ? 1 : 0, duration: 260, useNativeDriver: true }).start();
  }, [aligned, glow]);

  const rotate = spin.interpolate({ inputRange: [-100000, 100000], outputRange: ['-100000deg', '100000deg'] });
  const glowScale = glow.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.04] });
  // Facing the Qibla turns the dial gold, as on the board; otherwise the pointer is the accent.
  const pointer = aligned ? j.gold : j.accent;
  const messageColor = aligned ? j.goldText : j.ink;

  const message = blocked
    ? qiblaText.qiblaNeedsLocation
    : turn === null
      ? qiblaText.qiblaFindingNorth
      : aligned
        ? qiblaText.qiblaFacing
        : qiblaTurn(Math.round(Math.abs(turn)), turn > 0);

  return (
    <LargeTitle
      title={qiblaText.qiblaTitle}
      top={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={qiblaText.qiblaBack}
          onPress={() => router.back()}
          style={({ pressed }) => [styles.back, { backgroundColor: j.card, borderColor: j.cardBorder }, pressed && styles.pressed]}
        >
          <Icon name="back" color={j.ink} size={20} />
        </Pressable>
      }
    >
      <View style={styles.content}>
        <Text style={[styles.location, { color: j.muted }]}>{qiblaDistance(location.name, wholeNumber(km))}</Text>

        <View style={styles.stage}>
          <Svg width={26} height={22} viewBox="0 0 26 22" style={styles.pointer}>
            <Path d="M13 21 L2.5 3.5 Q1.5 1 4.5 1 L21.5 1 Q24.5 1 23.5 3.5 Z" fill={pointer} />
          </Svg>
          <View style={styles.dialBox}>
            <Animated.View
              pointerEvents="none"
              style={[styles.halo, { backgroundColor: j.gold, opacity: Animated.multiply(glow, 0.18), transform: [{ scale: glowScale }] }]}
            />
            <Animated.View style={[styles.dial, { transform: [{ rotate }] }]} renderToHardwareTextureAndroid shouldRasterizeIOS={false}>
              <DialFace bearing={bearing} aligned={aligned} />
            </Animated.View>
          </View>
        </View>

        <Text style={[styles.turn, { color: messageColor }]} accessibilityLiveRegion="polite">
          {message}
        </Text>
        {needsPermission ? (
          <Pressable
            testID="qibla-allow"
            accessibilityRole="button"
            onPress={() => {
              if (blocked === 'settings') void Linking.openSettings();
              else setAttempt((n) => n + 1);
            }}
            style={({ pressed }) => [styles.allow, { backgroundColor: j.buttonFill }, pressed && styles.pressed]}
          >
            <Text style={[styles.allowText, { color: j.buttonInk }]}>
              {blocked === 'settings' ? copy.reminderOpenSettings : qiblaText.qiblaAllowLocation}
            </Text>
          </Pressable>
        ) : null}
        <Text style={[styles.detail, { color: j.muted }]}>{qiblaBearingLine(Math.round(bearing))}</Text>
        {accuracy !== null && accuracy < 2 ? (
          <Text style={[styles.detail, { color: j.error }]}>{qiblaText.qiblaCalibrate}</Text>
        ) : null}
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: 'center', gap: 14, paddingHorizontal: 24, paddingTop: 12 },
  location: { fontFamily: 'Inter-Regular', fontSize: 14 },
  stage: { width: DIAL + 24, height: DIAL + 34, alignItems: 'center', justifyContent: 'flex-end' },
  pointer: { position: 'absolute', top: 0, zIndex: 2 },
  dialBox: { width: DIAL + 24, height: DIAL + 24, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: DIAL + 24, height: DIAL + 24, borderRadius: (DIAL + 24) / 2 },
  dial: { width: DIAL, height: DIAL },
  turn: { fontFamily: 'Fraunces-SemiBold', fontSize: 26, textAlign: 'center', ...numeric },
  detail: { maxWidth: 320, fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20, textAlign: 'center', ...numeric },
  back: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  allow: { minHeight: 48, borderRadius: 24, paddingHorizontal: space.xl, alignItems: 'center', justifyContent: 'center' },
  allowText: { fontFamily: 'Inter-SemiBold', fontSize: size.body, textAlign: 'center' },
});
