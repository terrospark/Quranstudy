import { memo, useId, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Mask, Path, Pattern, RadialGradient, Rect, Stop } from 'react-native-svg';
import { withAlpha } from '../../theme/contrast';
import { GLOSS, lacquer, mix, type Lacquer } from '../../theme/lacquer';
import { useJariya } from '../../theme/theme';
import { useGlassOn } from '../../ui/a11y';
import { GlyphPaths, type HisnGlyph } from './glyphs';
import { starPath } from './ornament';
import { petals, rosettePaths } from './rosette';

/** The cover's colours for the theme now showing; flat when decoration or transparency is turned off. */
export function useLacquer(): Lacquer {
  const j = useJariya();
  const on = useGlassOn();
  return useMemo(() => lacquer(j, on), [j, on]);
}

const hidden = { accessible: false, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const };

/** Web keeps every screen's drawing in one document, so each drawing needs gradient names of its own. */
const useSvgId = () => useId().replace(/[^a-zA-Z0-9]/g, '');

const TILE = 44;
const TILE_STAR = starPath(TILE / 2, TILE / 2, TILE / 2);
const TILE_HEART = starPath(TILE / 2, TILE / 2, TILE * 0.2);

/**
 * The cover itself, under the content of whatever holds it: the ground, the star pattern if asked for,
 * a curved gloss, and one or two gold rules. A still drawing, never a live blur.
 */
export function LacquerGround({ radius, corners, pattern = false, rules = true, l }: { radius: number; corners?: StyleProp<ViewStyle>; pattern?: boolean; rules?: boolean; l: Lacquer }) {
  const id = useSvgId();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    setBox((was) => (was.w === w && was.h === h ? was : { w, h }));
  };
  const { w, h } = box;
  // One plain object: on web a corner from a style sheet loses to an inline radius.
  const round: ViewStyle = { borderRadius: radius, ...StyleSheet.flatten(corners) };
  return (
    <View
      testID="lacquer"
      pointerEvents="none"
      {...hidden}
      onLayout={onLayout}
      style={[StyleSheet.absoluteFill, styles.clip, { ...round, backgroundColor: l.ground }]}
    >
      {l.glossy && w > 0 ? (
        <Svg testID="lacquer-gloss" width={w} height={h} style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id={`${id}f`} x1="0.4" y1="0" x2="0.6" y2="1">
              <Stop offset={0} stopColor={l.fill[0]} />
              <Stop offset={0.46} stopColor={l.fill[1]} />
              <Stop offset={1} stopColor={l.fill[2]} />
            </LinearGradient>
            <LinearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset={0} stopColor="#FFFFFF" stopOpacity={GLOSS} />
              <Stop offset={1} stopColor="#FFFFFF" stopOpacity={0.03} />
            </LinearGradient>
            {pattern ? (
              <>
                <Pattern id={`${id}p`} width={TILE} height={TILE} patternUnits="userSpaceOnUse">
                  <Path d={TILE_STAR} fill="none" stroke={l.metal} strokeOpacity={0.2} strokeWidth={1} />
                  <Path d={TILE_HEART} fill={l.metal} fillOpacity={0.1} />
                </Pattern>
                <LinearGradient id={`${id}q`} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset={0} stopColor="#FFFFFF" stopOpacity={1} />
                  <Stop offset={1} stopColor="#FFFFFF" stopOpacity={0.15} />
                </LinearGradient>
                <Mask id={`${id}m`} x="0" y="0" width={w} height={h} maskUnits="userSpaceOnUse">
                  <Rect width={w} height={h} fill={`url(#${id}q)`} />
                </Mask>
              </>
            ) : null}
          </Defs>
          <Rect width={w} height={h} fill={`url(#${id}f)`} />
          {pattern ? <Rect width={w} height={h} fill={`url(#${id}p)`} mask={`url(#${id}m)`} /> : null}
          <Path d={`M0 0H${w}V${h * 0.26}C${w * 0.66} ${h * 0.5} ${w * 0.3} ${h * 0.46} 0 ${h * 0.62}Z`} fill={`url(#${id}g)`} />
        </Svg>
      ) : null}
      {rules ? (
        <>
          <View style={[StyleSheet.absoluteFill, { ...round, borderWidth: 1.5, borderColor: withAlpha(l.metal, 0.75) }]} />
          <View style={[styles.inner, { borderRadius: radius - 5, borderColor: withAlpha(l.metal, 0.32) }]} />
        </>
      ) : null}
    </View>
  );
}

/** A shadow in the cover's own colour, for the box that holds it. Null where the cover is flat. */
export const lacquerShadow = (l: Lacquer): ViewStyle | null =>
  l.glossy ? { shadowColor: l.foot, shadowOpacity: 0.3, shadowRadius: 11, shadowOffset: { width: 0, height: 8 }, elevation: 5 } : null;

/** The binding's flap folded over the cover from its far edge; its point holds the way into the book. */
export const Flap = memo(function Flap({ width: w, height: h, rtl, l }: { width: number; height: number; rtl: boolean; l: Lacquer }) {
  const id = useSvgId();
  const m = h / 2;
  const edge =
    `M${w} 0H${w * 0.52}C${w * 0.44} ${h * 0.2} ${w * 0.36} ${h * 0.3} ${w * 0.17} ${h * 0.4}C${w * 0.09} ${h * 0.44} ${w * 0.05} ${h * 0.47} 1.5 ${m}` +
    `C${w * 0.05} ${h * 0.53} ${w * 0.09} ${h * 0.56} ${w * 0.17} ${h * 0.6}C${w * 0.36} ${h * 0.7} ${w * 0.44} ${h * 0.8} ${w * 0.52} ${h}H${w}Z`;
  const tooled =
    `M${w * 0.62} -2C${w * 0.54} ${h * 0.22} ${w * 0.44} ${h * 0.34} ${w * 0.27} ${h * 0.42}C${w * 0.2} ${h * 0.455} ${w * 0.17} ${h * 0.48} ${w * 0.145} ${m}` +
    `C${w * 0.17} ${h * 0.52} ${w * 0.2} ${h * 0.545} ${w * 0.27} ${h * 0.58}C${w * 0.44} ${h * 0.66} ${w * 0.54} ${h * 0.78} ${w * 0.62} ${h + 2}`;
  return (
    <Svg {...hidden} width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={rtl ? styles.mirrored : undefined}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0.7" y2="1">
          <Stop offset={0} stopColor={l.flap[0]} />
          <Stop offset={0.42} stopColor={l.flap[1]} />
          <Stop offset={1} stopColor={l.flap[2]} />
        </LinearGradient>
      </Defs>
      {l.glossy ? <Path d={edge} fill="#000000" fillOpacity={0.24} transform="translate(-3 1.5)" /> : null}
      <Path d={edge} fill={`url(#${id})`} />
      <Path d={tooled} fill="none" stroke={l.onFlap} strokeOpacity={0.45} strokeWidth={1} />
      {l.glossy ? <Path d={edge} fill="none" stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={1} /> : null}
    </Svg>
  );
});

/**
 * The illuminator's medallion: a petal turns gold for each dhikr said. Decoration only, the count is
 * always in words beside it or inside it (`children`).
 */
export const Rosette = memo(function Rosette({
  size,
  total,
  done,
  glyph,
  petal,
  rtl = false,
  l,
  testID = 'adhkar-rosette',
  children,
}: {
  size: number;
  total: number;
  done: number;
  glyph?: HisnGlyph;
  petal?: number;
  rtl?: boolean;
  l: Lacquer;
  testID?: string;
  children?: ReactNode;
}) {
  const id = useSvgId();
  const { count, gilt } = petals(total, done);
  const d = useMemo(() => rosettePaths(size, count, gilt, petal, rtl), [size, count, gilt, petal, rtl]);
  const c = size / 2;
  const tones = [l.metalLo, mix(l.metalLo, l.metal, 0.55), l.metal, l.metalHi];
  const icon = d.disc * 1.02;
  return (
    <View testID={testID} style={{ width: size, height: size }}>
      <Svg {...hidden} width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Defs>
          <RadialGradient id={id} cx="0.36" cy="0.28" r="0.85">
            <Stop offset={0} stopColor={l.glossy ? mix(l.ground, '#FFFFFF', 0.2) : l.ground} />
            <Stop offset={0.6} stopColor={l.ground} />
            <Stop offset={1} stopColor={l.glossy ? mix(l.ground, '#000000', 0.35) : l.ground} />
          </RadialGradient>
        </Defs>
        {d.plain ? <Path testID="rosette-plain" d={d.plain} fill={l.metal} fillOpacity={0.1} stroke={l.metal} strokeOpacity={0.62} strokeWidth={size > 100 ? 1 : 0.9} strokeLinejoin="round" /> : null}
        {d.gilt.map((path, i) => (path ? <Path key={i} testID="rosette-gilt" d={path} fill={tones[i]} /> : null))}
        {d.tips ? <Path d={d.tips} fill={l.metal} /> : null}
        {d.plainTips ? <Path d={d.plainTips} fill={l.metal} fillOpacity={0.5} /> : null}
        <Circle cx={c} cy={c} r={d.disc} fill={`url(#${id})`} stroke={l.metal} strokeWidth={1.25} />
        {glyph ? (
          <G transform={`translate(${c - icon / 2} ${c - icon / 2}) scale(${icon / 24})`}>
            <GlyphPaths name={glyph} color={l.metalHi} />
          </G>
        ) : null}
      </Svg>
      {children ? <View style={styles.middle}>{children}</View> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  inner: { position: 'absolute', top: 5, left: 5, right: 5, bottom: 5, borderWidth: 1 },
  mirrored: { transform: [{ scaleX: -1 }] },
  middle: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
