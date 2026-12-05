import { memo, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { copy } from '../../copy';
import { bodyAt, RING_COUNT, type OrbitBody, type OrbitsModel } from './model';
import type { SkyMotion } from './useSkyMotion';

export const SKY = {
  gold: '#E8C277',
  gold2: '#F6E2B0',
  ink: '#EEF0FA',
  soft: '#9AA2C4',
  blue: '176,190,255',
  warm: '246,226,176',
} as const;

/** Ring radii as a share of the sky's half-width. */
const RING_SHARE = [0.32, 0.52, 0.7, 0.86];

function ringRadii(size: number) {
  return RING_SHARE.map((s) => (s * size) / 2);
}

function arcPath(cx: number, cy: number, r: number, share: number) {
  const a0 = -Math.PI / 2;
  const a1 = a0 + share * 2 * Math.PI;
  const large = share > 0.5 ? 1 : 0;
  return `M ${cx + r * Math.cos(a0)} ${cy + r * Math.sin(a0)} A ${r} ${r} 0 ${large} 1 ${cx + r * Math.cos(a1)} ${cy + r * Math.sin(a1)}`;
}

/** One ring's lights, drawn once. The ring's View turns; the SVG never redraws while it does. */
const RingLights = memo(function RingLights({ bodies, radius, size }: { bodies: OrbitBody[]; radius: number; size: number }) {
  const c = size / 2;
  return (
    <Svg width={size} height={size} pointerEvents="none">
      <Defs>
        <RadialGradient id="gw" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={`rgb(${SKY.warm})`} stopOpacity="0.55" />
          <Stop offset="1" stopColor={`rgb(${SKY.warm})`} stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id="gb" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={`rgb(${SKY.blue})`} stopOpacity="0.55" />
          <Stop offset="1" stopColor={`rgb(${SKY.blue})`} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      {bodies.map((b) => {
        const x = c + Math.cos(b.angle) * radius;
        const y = c + Math.sin(b.angle) * radius;
        const hue = b.gold ? SKY.warm : SKY.blue;
        return <Light key={b.chapter} b={b} x={x} y={y} hue={hue} />;
      })}
    </Svg>
  );
});

function Light({ b, x, y, hue }: { b: OrbitBody; x: number; y: number; hue: string }) {
  return (
    <>
      <Circle cx={x} cy={y} r={b.size * 4.2} fill={b.gold ? 'url(#gw)' : 'url(#gb)'} opacity={b.fresh} />
      <Circle cx={x} cy={y} r={b.size} fill={`rgb(${hue})`} opacity={0.35 + 0.65 * b.fresh} />
      {b.share > 0 && b.share < 1 ? (
        <Path d={arcPath(x, y, b.size + 2.2, b.share)} stroke={SKY.gold2} strokeWidth={1.4} fill="none" opacity={0.9} />
      ) : null}
    </>
  );
}

/** Due rings sit in their own layer so one shared value can pulse them all. */
const DueRings = memo(function DueRings({ bodies, radius, size }: { bodies: OrbitBody[]; radius: number; size: number }) {
  const c = size / 2;
  const due = bodies.filter((b) => b.due);
  if (!due.length) return null;
  return (
    <Svg width={size} height={size} pointerEvents="none" style={StyleSheet.absoluteFill}>
      {due.map((b) => (
        <Circle
          key={b.chapter}
          cx={c + Math.cos(b.angle) * radius}
          cy={c + Math.sin(b.angle) * radius}
          r={b.size + 5}
          stroke={SKY.gold}
          strokeWidth={1}
          fill="none"
        />
      ))}
    </Svg>
  );
});

function Ring({
  bodies,
  radius,
  size,
  turn,
  pulse,
}: {
  bodies: OrbitBody[];
  radius: number;
  size: number;
  turn: SharedValue<number>;
  pulse: SharedValue<number>;
}) {
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}rad` }] }));
  const glow = useAnimatedStyle(() => ({ opacity: 0.25 + 0.6 * pulse.value }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, spin]} pointerEvents="none" renderToHardwareTextureAndroid shouldRasterizeIOS>
      <RingLights bodies={bodies} radius={radius} size={size} />
      <Animated.View style={[StyleSheet.absoluteFill, glow]} pointerEvents="none">
        <DueRings bodies={bodies} radius={radius} size={size} />
      </Animated.View>
    </Animated.View>
  );
}

/** Ring paths and the faint background stars: static, drawn once per size. */
const Backdrop = memo(function Backdrop({ size }: { size: number }) {
  const c = size / 2;
  const stars = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => {
        const r = (n: number) => {
          const x = Math.sin(i * 9301 + n * 49297) * 233280;
          return x - Math.floor(x);
        };
        return { x: r(1) * size, y: r(2) * size, r: r(3) * 1.1 + 0.2, o: 0.15 + r(4) * 0.35 };
      }),
    [size],
  );
  return (
    <Svg width={size} height={size} pointerEvents="none" style={StyleSheet.absoluteFill}>
      {stars.map((s, i) => (
        <Circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" opacity={s.o} />
      ))}
      {ringRadii(size).map((r, i) => (
        <Circle
          key={`r${i}`}
          cx={c}
          cy={c}
          r={r}
          stroke="rgb(180,195,255)"
          strokeOpacity={0.1 - i * 0.015}
          strokeDasharray={i > 1 ? '2 5' : undefined}
          fill="none"
        />
      ))}
    </Svg>
  );
});

function Centre({ size, breath }: { size: number; breath: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ transform: [{ scale: breath.value }] }));
  const r = 46;
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', left: size / 2 - r, top: size / 2 - r, width: r * 2, height: r * 2 }, style]}
    >
      <Svg width={r * 2} height={r * 2}>
        <Defs>
          <RadialGradient id="core" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="rgb(255,236,190)" stopOpacity="0.95" />
            <Stop offset="0.25" stopColor={SKY.gold} stopOpacity="0.55" />
            <Stop offset="1" stopColor={SKY.gold} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx={r} cy={r} r={r} fill="url(#core)" />
        <Circle cx={r} cy={r} r={9} fill="#FFF6DF" />
      </Svg>
    </Animated.View>
  );
}

export interface OrbitsSkyProps {
  model: OrbitsModel;
  size: number;
  motion: SkyMotion;
  centreLabel: string;
  centreSub: string;
  chapterName: (id: number) => string;
  onCentre?: () => void;
}

function freshWord(fresh: number) {
  if (fresh > 0.85) return copy.orbitsFresh;
  if (fresh > 0.6) return copy.orbitsHolding;
  return copy.orbitsFading;
}

/**
 * The learner's hifz as a turning sky. Each ring is one View turned by one shared value on the
 * UI thread; the lights inside are static SVG drawn once per data change, so a frame costs a few
 * transforms and no JavaScript.
 */
export const OrbitsSky = memo(function OrbitsSky({ model, size, motion, centreLabel, centreSub, chapterName, onCentre }: OrbitsSkyProps) {
  const radii = useMemo(() => ringRadii(size), [size]);
  const [tip, setTip] = useState<OrbitBody | null>(null);

  const onPress = (e: { nativeEvent: { locationX: number; locationY: number } }) => {
    const x = e.nativeEvent.locationX - size / 2;
    const y = e.nativeEvent.locationY - size / 2;
    if (Math.hypot(x, y) < 26) {
      setTip(null);
      onCentre?.();
      return;
    }
    const turns = motion.turns.map((t) => t.value);
    const hit = bodyAt(model, radii, turns, x, y);
    setTip((cur) => (hit && cur?.chapter !== hit.chapter ? hit : null));
  };

  return (
    <View style={{ width: size, height: size + 44 }}>
      <Pressable
        onPress={onPress}
        style={{ width: size, height: size }}
        accessible
        accessibilityRole="image"
        accessibilityLabel={copy.orbitsSkyLabel(model.count)}
        testID="orbits-sky"
      >
        <Backdrop size={size} />
        {Array.from({ length: RING_COUNT }, (_, i) => (
          <Ring key={i} bodies={model.rings[i]} radius={radii[i]} size={size} turn={motion.turns[i]} pulse={motion.pulse} />
        ))}
        <Centre size={size} breath={motion.breath} />
      </Pressable>
      <View style={[styles.centreText, { top: size / 2 + 50 }]} pointerEvents="none">
        <Text style={styles.centreLabel} numberOfLines={1}>
          {centreLabel}
        </Text>
        <Text style={styles.centreSub}>{centreSub.toUpperCase()}</Text>
      </View>
      {tip ? (
        <View style={styles.tip} accessibilityLiveRegion="polite" testID="orbits-tip">
          <Text style={styles.tipTitle}>
            {tip.chapter}. {chapterName(tip.chapter)}
          </Text>
          <Text style={styles.tipBody}>
            {copy.orbitsTip(tip.memorized, tip.total, freshWord(tip.fresh))}
            {tip.due ? ` · ${copy.orbitsDueToday}` : ''}
          </Text>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  centreText: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  centreLabel: { color: SKY.ink, fontFamily: 'Inter-SemiBold', fontSize: 13 },
  centreSub: { color: SKY.soft, fontFamily: 'Inter-Regular', fontSize: 11, letterSpacing: 1.2, marginTop: 2 },
  tip: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 0,
    borderRadius: 18,
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: 'rgba(20,26,64,0.92)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  tipTitle: { color: SKY.ink, fontFamily: 'Inter-SemiBold', fontSize: 15 },
  tipBody: { color: SKY.soft, fontFamily: 'Inter-Regular', fontSize: 13, marginTop: 2 },
});
