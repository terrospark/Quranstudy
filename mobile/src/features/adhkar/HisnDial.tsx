import { StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useCardFinish } from '../../ui/primitives/finish';

/** The drawing is stretched over the card, so it is made of filled shapes: a stroke would stretch too. */
const BOX = 100;
const RAYS = 28;
/** Where the portal stands, from the leading edge. */
const PORTAL_X = 89;
const PORTAL_Y = 42;
const CRYSTAL = 'M0 0H100V34Q50 60 0 34Z';

/** Thin wedges fanning out from the portal, as a watchmaker engraves a sunburst under the enamel. */
export function sunburst(cx: number, cy: number): string {
  const reach = BOX * 1.6;
  const step = (2 * Math.PI) / RAYS;
  const at = (angle: number) => `${(cx + reach * Math.cos(angle)).toFixed(1)} ${(cy + reach * Math.sin(angle)).toFixed(1)}`;
  return Array.from({ length: RAYS }, (_, i) => `M${cx} ${cy}L${at(i * step)}L${at((i + 0.5) * step)}Z`).join('');
}

/**
 * The face of the Hisnul Muslim card: rays engraved out from the portal, a deeper tint, and a curved
 * crystal catching the light over the top. One still drawing, for the SwiftUI card and the RN one.
 */
export function HisnDial({ rtl }: { rtl: boolean }) {
  const finish = useCardFinish();
  if (!finish) return null;
  const { dial } = finish;
  const cx = rtl ? BOX - PORTAL_X : PORTAL_X;
  return (
    <Svg
      testID="hisn-dial"
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      width="100%"
      height="100%"
      viewBox={`0 0 ${BOX} ${BOX}`}
      preserveAspectRatio="none"
      style={StyleSheet.absoluteFill}
    >
      <Defs>
        <RadialGradient id="hisn-rays" cx={cx} cy={PORTAL_Y} r={70} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={dial.ray} stopOpacity={dial.rayOpacity} />
          <Stop offset="1" stopColor={dial.ray} stopOpacity={0} />
        </RadialGradient>
        <LinearGradient id="hisn-crystal" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={dial.crystal} stopOpacity={dial.crystalOpacity} />
          <Stop offset="1" stopColor={dial.crystal} stopOpacity={dial.crystalOpacity * 0.35} />
        </LinearGradient>
      </Defs>
      <Rect width={BOX} height={BOX} fill={dial.tint} />
      <Path d={sunburst(cx, PORTAL_Y)} fill="url(#hisn-rays)" />
      <Path testID="hisn-crystal" d={CRYSTAL} fill="url(#hisn-crystal)" />
    </Svg>
  );
}
