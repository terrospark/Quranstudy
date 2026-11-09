import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedProps,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, G, RadialGradient, Stop } from 'react-native-svg';
import type { Chapter, HifzSummary } from '../../api/types';
import type { Jariya } from '../../theme/palettes';
import { useJariya } from '../../theme/theme';
import { useA11y, useIsActive } from '../../ui/a11y';
import { starAt, starBrightness, starLayout, starStateFor, type StarState } from './sky';

const AnimatedG = Animated.createAnimatedComponent(G);

/** One full twinkle cycle; every star shares this clock. */
const TWINKLE_MS = 5600;
/** Stars are split into this many phase groups so neighbours do not pulse together. */
const PHASES = 3;
/** How far a star dims at the bottom of its twinkle. */
export const TWINKLE_DEPTH = 0.1;
/**
 * Lowest drawn opacity per state. Stars are tappable, so even at the twinkle trough
 * (floor × (1 − TWINKLE_DEPTH)) each must keep 3:1 against bg in every palette; the
 * accent floor is set by Noor light, the ink floor by Night & Gold light.
 */
export const STAR_FLOOR: Record<StarState, number> = { none: 0.55, learning: 0.85, memorized: 0.55 };
/** The accessible area around each star, centred on it. */
const A11Y_BOX = 24;

const RADIUS: Record<StarState, number> = { none: 1.6, learning: 3.6, memorized: 4.4 };

/** Ink for none and memorized (told apart by size and brightness), accent for learning. */
export const starColour = (j: Jariya, state: StarState) => (state === 'learning' ? j.accent : j.ink);

/** `starBrightness`, raised to the state's contrast floor. */
export const starOpacity = (state: StarState, brightness: number) => Math.max(brightness, STAR_FLOOR[state]);

interface Props {
  /** Undefined while loading or after an error: every star is drawn dim. */
  summary?: HifzSummary;
  chapters?: Chapter[];
  /** Gets the surah number (1-114). */
  onSelect: (chapter: number) => void;
}

function TwinkleGroup({
  clock,
  phase,
  on,
  children,
}: {
  clock: SharedValue<number>;
  phase: number;
  on: boolean;
  children: ReactNode;
}) {
  const animatedProps = useAnimatedProps(() => {
    if (!on) return { opacity: 1 };
    const wave = 0.5 + 0.5 * Math.sin(2 * Math.PI * (clock.value + phase / PHASES));
    return { opacity: 1 - TWINKLE_DEPTH * wave };
  }, [on, phase]);
  return <AnimatedG animatedProps={animatedProps}>{children}</AnimatedG>;
}

/** 114 stars on concentric rings, one per surah, lit by how much of it is memorized. */
export function QuranSky({ summary, chapters, onSelect }: Props) {
  const j = useJariya();
  const { reduceMotion } = useA11y();
  const active = useIsActive();
  const [size, setSize] = useState(0);
  const stars = starLayout();
  const twinkle = active && !reduceMotion;

  // A single clock drives every star; it stops whenever the tab is hidden or motion is reduced.
  const clock = useSharedValue(0);
  useEffect(() => {
    cancelAnimation(clock);
    clock.value = 0;
    if (!twinkle) return;
    clock.value = withRepeat(withTiming(1, { duration: TWINKLE_MS, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(clock);
  }, [twinkle, clock]);

  const info = useMemo(() => {
    const byId = new Map((chapters ?? []).map((c) => [c.id, c]));
    return stars.map((s) => {
      const chapter = byId.get(s.chapter);
      const total = chapter?.versesCount ?? 0;
      const progress = summary?.chapters[s.chapter];
      const memorized = progress?.memorized ?? 0;
      const state = starStateFor(progress, total);
      const name = chapter?.nameSimple ?? `Surah ${s.chapter}`;
      return {
        state,
        brightness: starBrightness(memorized, total),
        label: total > 0 ? `${name}, ${memorized} of ${total} ayat memorized` : name,
      };
    });
  }, [stars, chapters, summary]);

  const centre = size / 2;

  return (
    <Pressable
      testID="quran-sky"
      accessible={false}
      onLayout={(e) => setSize(e.nativeEvent.layout.width)}
      onPress={(e) => {
        const n = starAt(e.nativeEvent.locationX, e.nativeEvent.locationY, size, stars);
        if (n !== null) onSelect(n);
      }}
      style={styles.sky}
    >
      {size > 0 && (
        <>
          <View pointerEvents="none">
            <Svg width={size} height={size}>
              <Defs>
                <RadialGradient id="sky-glow" cx="50%" cy="50%" r="50%">
                  <Stop offset="0" stopColor={j.accent} stopOpacity={0.07} />
                  <Stop offset="1" stopColor={j.accent} stopOpacity={0} />
                </RadialGradient>
              </Defs>
              {!reduceMotion && <Circle cx={centre} cy={centre} r={0.5 * size} fill="url(#sky-glow)" />}
              {[0.46, 0.28].map((f) => (
                <Circle
                  key={f}
                  cx={centre}
                  cy={centre}
                  r={f * size}
                  fill="none"
                  stroke={j.glassEdge}
                  strokeOpacity={0.6}
                  strokeWidth={1}
                />
              ))}
              {Array.from({ length: PHASES }, (_, phase) => (
                <TwinkleGroup key={phase} clock={clock} phase={phase} on={twinkle}>
                  {stars.map((s, i) =>
                    i % PHASES !== phase ? null : (
                      <Circle
                        key={s.chapter}
                        testID={`star-${s.chapter}`}
                        cx={s.x * size}
                        cy={s.y * size}
                        r={RADIUS[info[i].state]}
                        fill={starColour(j, info[i].state)}
                        fillOpacity={starOpacity(info[i].state, info[i].brightness)}
                      />
                    ),
                  )}
                </TwinkleGroup>
              ))}
            </Svg>
          </View>
          {/* Screen readers get one button per star; touches fall through to the sky's nearest-star hit test. */}
          {stars.map((s, i) => (
            <View
              key={s.chapter}
              accessible
              accessibilityRole="button"
              accessibilityLabel={info[i].label}
              accessibilityActions={[{ name: 'activate' }]}
              onAccessibilityAction={(e) => e.nativeEvent.actionName === 'activate' && onSelect(s.chapter)}
              pointerEvents="box-none"
              style={[
                styles.a11yBox,
                { left: s.x * size - A11Y_BOX / 2, top: s.y * size - A11Y_BOX / 2 },
              ]}
            />
          ))}
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sky: { width: '100%', aspectRatio: 1 },
  a11yBox: { position: 'absolute', width: A11Y_BOX, height: A11Y_BOX },
});
