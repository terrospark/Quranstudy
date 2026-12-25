import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, Pattern, RadialGradient, Rect, Stop } from 'react-native-svg';
import { isRtlLayout } from '../../i18n/layoutDirection';
import { contrast } from '../../theme/contrast';
import { rimWidthFor } from '../../theme/enamel';
import { mix } from '../../theme/lacquer';
import { shape } from '../../theme/shape';
import { useJariya } from '../../theme/theme';
import { useDecorStrength, useGlassOn } from '../../ui/a11y';
import { Glint } from './Gloss';

/** The eight-point star (two squares turned 45° apart) as one outline, centred on (cx, cy). */
export function starPath(cx: number, cy: number, r: number): string {
  const inner = r * (Math.SQRT1_2 / Math.cos(Math.PI / 8));
  const points: string[] = [];
  for (let i = 0; i < 16; i += 1) {
    const radius = i % 2 === 0 ? r : inner;
    const angle = (Math.PI / 8) * i - Math.PI / 2;
    points.push(`${(cx + radius * Math.cos(angle)).toFixed(2)},${(cy + radius * Math.sin(angle)).toFixed(2)}`);
  }
  return `M${points.join('L')}Z`;
}

/** The corner radius of the portion hero, in both its versions. */
export const HERO_RADIUS = shape.heroRadius;
const TILE = 40;
const TILE_STAR = starPath(TILE / 2, TILE / 2, 11);
const MEDALLION = [starPath(0, 0, 92), starPath(0, 0, 66), starPath(0, 0, 40)];

/** How much of the corner glow can lie under words; the brightest part is out at the corner itself. */
export const GLOW_AT_WORDS = 0.6;

const throughColour = (fill: string) => mix(fill, '#FFFFFF', 0.35);

/** The lightest ground under the lowest line of words, where the light comes back out of the foot. */
export const footGround = (fill: string, shade: number, through: number) => mix(mix(fill, '#000000', shade * 0.8), throughColour(fill), through * 0.5);

/**
 * How strong the glow and the sheen may be for the words to keep 4.5 to 1. What the sheen gives up
 * under light words comes back as shade along the bottom, so the card still looks lit from above.
 * `glazed` asks for the portion card's stronger light, under the same rule.
 */
export function heroLight(fill: string, ink: string, metal: string, k: number, glazed = false) {
  const at = (part: number) => ({ glow: 0.32 * k * part, sheen: (glazed ? 0.2 : 0.14) * part });
  const reads = ({ glow, sheen }: { glow: number; sheen: number }) => {
    const glowing = mix(fill, metal, glow * GLOW_AT_WORDS);
    return [glowing, mix(fill, '#FFFFFF', sheen), mix(glowing, '#FFFFFF', sheen)].every((ground) => contrast(ink, ground) >= 4.5);
  };
  let part = 1;
  while (part > 0 && !reads(at(part))) part = Math.max(0, part - 0.05);
  const lightInk = contrast(ink, '#000000') > contrast(ink, '#FFFFFF');
  // Light words only gain from a darker ground, so a glazed card always has depth under them.
  const shade = lightInk ? (glazed ? 0.3 : 0.14 * (1 - part)) : 0;
  let through = glazed && lightInk ? 0.75 : 0;
  while (through > 0 && contrast(ink, footGround(fill, shade, through)) < 4.5) through = Math.max(0, through - 0.05);
  return { ...at(part), shade, through };
}

interface Props {
  /** The card's own colour, behind all of this. */
  fill: string;
  /** The hero's text colour: the lattice is drawn in it, faintly, so it never fights the words. */
  ink: string;
  /** The theme's metal (gold, champagne, copper): the glow in the corner. */
  metal: string;
  /** The hero's own corner radius, to give it the polished rim of Today's cards; none elsewhere. */
  rim?: number;
  /** The day's portion is finished: the rim turns to full gold and the light runs round it again. */
  lit?: boolean;
}

/**
 * The sliver of light along the top of a polished stone, thin at both ends. It stays inside the card's
 * top padding, above the words, so it can be bright in every theme.
 */
export function crescentPath(width: number, radius: number): string {
  const inset = radius * 0.62;
  const far = width - inset;
  return `M${inset},5Q${(inset + 8).toFixed(1)},3 ${(inset + 22).toFixed(1)},3H${(far - 22).toFixed(1)}Q${(far - 8).toFixed(1)},3 ${far},5Q${(width / 2).toFixed(1)},17 ${inset},5Z`;
}

/**
 * What sits behind the portion hero's glass: a faint eight-point-star lattice, a larger medallion
 * cut off at the trailing corner, a warm glow of the theme's metal and a sheen along the top edge.
 * Decoration only: hidden from VoiceOver and TalkBack, and dropped under Increase Contrast.
 */
export function HeroBackdrop({ fill, ink, metal, rim, lit = false }: Props) {
  const { highContrast } = useJariya();
  const k = useDecorStrength();
  const glass = useGlassOn();
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  if (highContrast || k === 0) return null;
  // The words start at the other side in Arabic, so the glow and the medallion change sides too.
  const rtl = isRtlLayout();
  const glazed = rim !== undefined && glass;
  const light = heroLight(fill, ink, metal, k, glazed);
  return (
    <View
      testID="hero-backdrop"
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
      style={StyleSheet.absoluteFill}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id="lattice" width={TILE} height={TILE} patternUnits="userSpaceOnUse">
            <Path d={TILE_STAR} fill="none" stroke={ink} strokeOpacity={0.07 * k} strokeWidth={1} />
          </Pattern>
          <RadialGradient id="glow" cx={rtl ? '0%' : '100%'} cy="0%" r="75%">
            <Stop offset="0" stopColor={metal} stopOpacity={light.glow} />
            <Stop offset="1" stopColor={metal} stopOpacity={0} />
          </RadialGradient>
          <LinearGradient id="sheen" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={light.sheen} />
            <Stop offset="0.35" stopColor="#FFFFFF" stopOpacity={0} />
            <Stop offset="0.65" stopColor="#000000" stopOpacity={0} />
            <Stop offset="1" stopColor="#000000" stopOpacity={light.shade} />
          </LinearGradient>
          <LinearGradient id="hero-rim" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.55} />
            <Stop offset="0.4" stopColor={metal} stopOpacity={lit ? 1 : 0.5} />
            <Stop offset="0.7" stopColor={metal} stopOpacity={lit ? 0.8 : 0.12} />
            <Stop offset="1" stopColor={metal} stopOpacity={lit ? 1 : 0.6} />
          </LinearGradient>
          <LinearGradient id="crescent" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.75} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0.12} />
          </LinearGradient>
          <LinearGradient id="depth" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={light.sheen} />
            <Stop offset="0.3" stopColor="#FFFFFF" stopOpacity={0} />
            <Stop offset="0.3" stopColor="#000000" stopOpacity={0} />
            <Stop offset="0.78" stopColor="#000000" stopOpacity={light.shade} />
            <Stop offset="1" stopColor="#000000" stopOpacity={light.shade * 0.7} />
          </LinearGradient>
          <RadialGradient id="through" cx="50%" cy="112%" rx="62%" ry="46%">
            <Stop offset="0" stopColor={throughColour(fill)} stopOpacity={light.through} />
            <Stop offset="1" stopColor={throughColour(fill)} stopOpacity={0} />
          </RadialGradient>
          <LinearGradient id="bevel" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.5} />
            <Stop offset="0.3" stopColor="#FFFFFF" stopOpacity={0.06} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0.16} />
          </LinearGradient>
          <LinearGradient id="inlay" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={metal} />
            <Stop offset="0.45" stopColor={mix(metal, '#FFFFFF', 0.65)} />
            <Stop offset="1" stopColor={metal} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#lattice)" />
        <Rect width="100%" height="100%" fill="url(#glow)" />
        {width > 0 ? (
          <G transform={`translate(${rtl ? 24 : width - 24} 24)`}>
            {MEDALLION.map((d, i) => (
              <Path key={d} d={d} fill="none" stroke={glazed ? 'url(#inlay)' : metal} strokeOpacity={glazed ? Math.min(1, (0.3 + i * 0.18) * k) : (0.3 - i * 0.07) * k} strokeWidth={1.2} />
            ))}
          </G>
        ) : null}
        <Rect width="100%" height="100%" fill={glazed ? 'url(#depth)' : 'url(#sheen)'} />
        {/* Light that entered at the top and leaves at the foot, as it does through a real stone. */}
        {light.through > 0 ? <Rect width="100%" height="100%" fill="url(#through)" /> : null}
        {glazed && width > 0 ? <Path testID="hero-crescent" d={crescentPath(width, rim)} fill="url(#crescent)" /> : null}
        {glazed && width > 0 ? <Rect x={2} y={2} width={width - 4} height={height - 4} rx={rim - 2} fill="none" stroke="url(#bevel)" strokeWidth={1} /> : null}
        {/* The same polished rim as the cards below it: half the stroke falls outside and is cut off. */}
        {glazed ? (
          <Rect testID="hero-rim" width="100%" height="100%" rx={rim} fill="none" stroke="url(#hero-rim)" strokeWidth={rimWidthFor(k) * (lit ? 3 : 2)} />
        ) : null}
        {glazed && width > 0 ? <Glint width={width} height={height} radius={rim} metal={metal} lit={lit} /> : null}
      </Svg>
    </View>
  );
}
