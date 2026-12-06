import { memo, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";
import Svg, {
  Circle,
  Defs,
  Path,
  RadialGradient,
  Stop,
} from "react-native-svg";
import { copy } from "../../copy";
import { bodyAt, RING_COUNT, type OrbitBody, type OrbitsModel } from "./model";
import type { DomeStop, SkyPalette } from "./skyPalette";
import type { SkyMotion } from "./useSkyMotion";

/** Ring radii as a share of the sky's half-width. */
const RING_SHARE = [0.32, 0.52, 0.7, 0.86];

function ringRadii(size: number) {
  return RING_SHARE.map((s) => (s * size) / 2);
}

function arcPath(cx: number, cy: number, r: number, share: number) {
  // iOS crashes on NaN in a path, so a bad number draws nothing.
  if (![cx, cy, r, share].every(Number.isFinite)) return "M0 0";
  const a0 = -Math.PI / 2;
  const a1 = a0 + share * 2 * Math.PI;
  const large = share > 0.5 ? 1 : 0;
  return `M ${cx + r * Math.cos(a0)} ${cy + r * Math.sin(a0)} A ${r} ${r} 0 ${large} 1 ${cx + r * Math.cos(a1)} ${cy + r * Math.sin(a1)}`;
}

/** One ring's lights, drawn once. The ring's View turns; the SVG never redraws while it does. */
const RingLights = memo(function RingLights({
  bodies,
  radius,
  size,
  sky,
}: {
  bodies: OrbitBody[];
  radius: number;
  size: number;
  sky: SkyPalette;
}) {
  const c = size / 2;
  return (
    <Svg width={size} height={size} pointerEvents="none">
      <Defs>
        <RadialGradient id="gw" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={sky.gold} stopOpacity="0.55" />
          <Stop offset="1" stopColor={sky.gold} stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id="gb" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={sky.cool} stopOpacity="0.55" />
          <Stop offset="1" stopColor={sky.cool} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      {bodies.map((b) => {
        const x = c + Math.cos(b.angle) * radius;
        const y = c + Math.sin(b.angle) * radius;
        return (
          <Light
            key={b.chapter}
            b={b}
            x={x}
            y={y}
            hue={b.gold ? sky.gold : sky.cool}
            arc={sky.goldSoft}
            floor={sky.lightFloor}
          />
        );
      })}
    </Svg>
  );
});

function Light({
  b,
  x,
  y,
  hue,
  arc,
  floor,
}: {
  b: OrbitBody;
  floor: number;
  x: number;
  y: number;
  hue: string;
  arc: string;
}) {
  return (
    <>
      <Circle
        cx={x}
        cy={y}
        r={b.size * 4.2}
        fill={b.gold ? "url(#gw)" : "url(#gb)"}
        opacity={b.fresh}
      />
      <Circle
        cx={x}
        cy={y}
        r={b.size}
        fill={hue}
        opacity={floor + (1 - floor) * b.fresh}
      />
      {b.share > 0 && b.share < 1 ? (
        <Path
          d={arcPath(x, y, b.size + 2.2, b.share)}
          stroke={arc}
          strokeWidth={1.4}
          fill="none"
          opacity={0.9}
        />
      ) : null}
    </>
  );
}

/** Due rings sit in their own layer so one shared value can pulse them all. */
const DueRings = memo(function DueRings({
  bodies,
  radius,
  size,
  colour,
}: {
  bodies: OrbitBody[];
  radius: number;
  size: number;
  colour: string;
}) {
  const c = size / 2;
  const due = bodies.filter((b) => b.due);
  if (!due.length) return null;
  return (
    <Svg
      width={size}
      height={size}
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
    >
      {due.map((b) => (
        <Circle
          key={b.chapter}
          cx={c + Math.cos(b.angle) * radius}
          cy={c + Math.sin(b.angle) * radius}
          r={b.size + 5}
          stroke={colour}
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
  sky,
}: {
  bodies: OrbitBody[];
  radius: number;
  size: number;
  turn: SharedValue<number>;
  pulse: SharedValue<number>;
  sky: SkyPalette;
}) {
  const spin = useAnimatedStyle(() => ({
    transform: [{ rotate: `${turn.value}rad` }],
  }));
  const glow = useAnimatedStyle(() => ({ opacity: 0.25 + 0.6 * pulse.value }));
  const hasDue = bodies.some((b) => b.due);
  // The lights only turn, so iOS can keep them as one cached bitmap. The pulsing due rings sit in
  // their own turning layer: inside the cached one, their opacity change would throw the cache
  // away and redraw the whole ring every frame.
  return (
    <>
      <Animated.View
        style={[StyleSheet.absoluteFill, spin]}
        pointerEvents="none"
        renderToHardwareTextureAndroid
        shouldRasterizeIOS
      >
        <RingLights bodies={bodies} radius={radius} size={size} sky={sky} />
      </Animated.View>
      {hasDue && (
        <Animated.View style={[StyleSheet.absoluteFill, spin]} pointerEvents="none">
          <Animated.View style={[StyleSheet.absoluteFill, glow]} pointerEvents="none">
            <DueRings bodies={bodies} radius={radius} size={size} colour={sky.gold} />
          </Animated.View>
        </Animated.View>
      )}
    </>
  );
}

/** Ring paths and the faint background stars: static, drawn once per size. */
const Backdrop = memo(function Backdrop({
  size,
  sky,
  dome,
}: {
  size: number;
  sky: SkyPalette;
  dome?: DomeStop[];
}) {
  const c = size / 2;
  const stars = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => {
        const r = (n: number) => {
          const x = Math.sin(i * 9301 + n * 49297) * 233280;
          return x - Math.floor(x);
        };
        return {
          x: r(1) * size,
          y: r(2) * size,
          r: r(3) * 1.1 + 0.2,
          o: 0.15 + r(4) * 0.35,
        };
      }),
    [size],
  );
  // Inside a dome, stars stay under its dark part: white stars on the light page would read as dust.
  const shown = dome
    ? stars.filter((s) => Math.hypot(s.x - c, s.y - c) < c * 0.88)
    : stars;
  return (
    <Svg
      width={size}
      height={size}
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
    >
      {dome ? (
        <>
          <Defs>
            <RadialGradient id="dome" cx="50%" cy="50%" r="50%">
              {dome.map((d) => (
                <Stop
                  key={d.offset}
                  offset={d.offset}
                  stopColor={d.color}
                  stopOpacity={d.opacity}
                />
              ))}
            </RadialGradient>
          </Defs>
          <Circle cx={c} cy={c} r={c} fill="url(#dome)" testID="orbits-dome" />
        </>
      ) : null}
      {shown.map((s, i) => (
        <Circle
          key={i}
          cx={s.x}
          cy={s.y}
          r={s.r}
          fill={sky.star}
          opacity={Math.min(1, s.o * sky.starOpacity)}
        />
      ))}
      {ringRadii(size).map((r, i) => (
        <Circle
          key={`r${i}`}
          cx={c}
          cy={c}
          r={r}
          stroke={sky.ring}
          strokeOpacity={1 - i * sky.ringFade}
          strokeWidth={sky.dark ? 1 : 1.25}
          strokeDasharray={i > 1 ? "2 5" : undefined}
          fill="none"
        />
      ))}
    </Svg>
  );
});

function Centre({
  size,
  breath,
  sky,
}: {
  size: number;
  breath: SharedValue<number>;
  sky: SkyPalette;
}) {
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: breath.value }],
  }));
  const r = 46;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          left: size / 2 - r,
          top: size / 2 - r,
          width: r * 2,
          height: r * 2,
        },
        style,
      ]}
    >
      <Svg width={r * 2} height={r * 2}>
        <Defs>
          <RadialGradient id="core" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={sky.core} stopOpacity="0.95" />
            <Stop offset="0.25" stopColor={sky.gold} stopOpacity="0.55" />
            <Stop offset="1" stopColor={sky.gold} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx={r} cy={r} r={r} fill="url(#core)" />
        <Circle cx={r} cy={r} r={9} fill={sky.core} />
      </Svg>
    </Animated.View>
  );
}

export interface OrbitsSkyProps {
  model: OrbitsModel;
  size: number;
  motion: SkyMotion;
  sky: SkyPalette;
  centreLabel: string;
  centreSub: string;
  chapterName: (id: number) => string;
  onCentre?: () => void;
  /** A dusk dome to draw the sky in, for light pages. */
  dome?: DomeStop[];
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
export const OrbitsSky = memo(function OrbitsSky({
  model,
  size,
  motion,
  sky,
  centreLabel,
  centreSub,
  chapterName,
  onCentre,
  dome,
}: OrbitsSkyProps) {
  const radii = useMemo(() => ringRadii(size), [size]);
  const [tip, setTip] = useState<OrbitBody | null>(null);

  const onPress = (e: {
    nativeEvent: { locationX: number; locationY: number };
  }) => {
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
        <Backdrop size={size} sky={sky} dome={dome} />
        {Array.from({ length: RING_COUNT }, (_, i) => (
          <Ring
            key={i}
            bodies={model.rings[i]}
            radius={radii[i]}
            size={size}
            turn={motion.turns[i]}
            pulse={motion.pulse}
            sky={sky}
          />
        ))}
        <Centre size={size} breath={motion.breath} sky={sky} />
      </Pressable>
      <View
        style={[styles.centreText, { top: size / 2 + 52 }]}
        pointerEvents="none"
      >
        {/* A backing so the ring lines and passing lights never run through the words. */}
        <View
          style={[
            styles.centrePill,
            { backgroundColor: sky.panel, borderColor: sky.panelEdge },
          ]}
        >
          <Text
            style={[styles.centreLabel, { color: sky.ink }]}
            numberOfLines={1}
          >
            {centreLabel}
          </Text>
          <Text style={[styles.centreSub, { color: sky.soft }]}>
            {centreSub.toUpperCase()}
          </Text>
        </View>
      </View>
      {tip ? (
        <View
          style={[
            styles.tip,
            { backgroundColor: sky.panel, borderColor: sky.panelEdge },
          ]}
          accessibilityLiveRegion="polite"
          testID="orbits-tip"
        >
          <Text style={[styles.tipTitle, { color: sky.ink }]}>
            {tip.chapter}. {chapterName(tip.chapter)}
          </Text>
          <Text style={[styles.tipBody, { color: sky.soft }]}>
            {copy.orbitsTip(tip.memorized, tip.total, freshWord(tip.fresh))}
            {tip.due ? ` · ${copy.orbitsDueToday}` : ""}
          </Text>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  centreText: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 2,
  },
  centrePill: {
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  centreLabel: { fontFamily: "Inter-SemiBold", fontSize: 13 },
  centreSub: {
    fontFamily: "Inter-Regular",
    fontSize: 11,
    letterSpacing: 1.2,
    marginTop: 2,
  },
  tip: {
    position: "absolute",
    left: 12,
    right: 12,
    bottom: 0,
    borderRadius: 18,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tipTitle: { fontFamily: "Inter-SemiBold", fontSize: 15 },
  tipBody: { fontFamily: "Inter-Regular", fontSize: 13, marginTop: 2 },
});
