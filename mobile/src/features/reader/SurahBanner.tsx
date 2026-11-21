import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path, Polygon, Rect } from 'react-native-svg';
import { MAX_FONT_SCALE } from '../../theme/type';
import { getMushafStyle, type MushafStyle } from './mushafStyles';

/**
 * The printed Madinah surah banner: a layered double-ruled illuminated frame with mirrored
 * arabesque end-panels, 8-pointed khatam star-rosettes, and a dead-center scalloped cartouche
 * holding the surah name in KFGQPC UthmanicHafs calligraphy.
 *
 * Each Mushaf style (Madinah Green, Cyan & Rose, Warm Parchment, Madinah Night) carries its
 * own dual-tone illumination palette and ornament detailing.
 */
export const SurahBanner = memo(function SurahBanner({
  name,
  height,
  style,
  color,
}: {
  name: string;
  height: number;
  /** Preferred: full Mushaf style. */
  style?: MushafStyle;
  /** Back-compat: a single frame colour when no style is given. */
  color?: string;
}) {
  const s = style ?? styleFromLegacyColor(color);
  const cleanName = name.trim();
  const gold = s.bannerGold ?? (s.id === 'green' ? '#C59B27' : s.id === 'warm' ? '#B58932' : s.bannerAccent);
  const cartoucheHeight = Math.max(18, Math.round(height * 0.80));
  const cartoucheRadius = Math.round(cartoucheHeight / 2);
  const nameSize = cleanName.length > 16
    ? Math.round(height * 0.48)
    : cleanName.length > 12
      ? Math.round(height * 0.54)
      : Math.round(height * 0.58);
  const earSize = Math.max(6, Math.round(height * 0.24));

  return (
    <View
      accessibilityLabel={`Surah ${cleanName}`}
      style={[
        styles.outer,
        {
          height,
          borderColor: s.bannerFrame,
          backgroundColor: s.bannerBand,
        },
      ]}
    >
      {/* Inner double-ruled ornamental band with symmetric left & right arabesque panels */}
      <View style={[styles.inner, { borderColor: s.bannerFrame }]}>
        {/* Corner accent ticks */}
        <View pointerEvents="none" style={[styles.cornerTick, styles.cornerTL, { borderColor: gold }]} />
        <View pointerEvents="none" style={[styles.cornerTick, styles.cornerTR, { borderColor: gold }]} />
        <View pointerEvents="none" style={[styles.cornerTick, styles.cornerBL, { borderColor: gold }]} />
        <View pointerEvents="none" style={[styles.cornerTick, styles.cornerBR, { borderColor: gold }]} />

        <View style={styles.wingWrap}>
          <Floral style={s} gold={gold} mirrored={false} />
        </View>
        <View style={styles.wingSpacer} />
        <View style={styles.wingWrap}>
          <Floral style={s} gold={gold} mirrored />
        </View>
      </View>

      {/* Mathematically dead-center absolute overlay for the scalloped cartouche and calligraphy */}
      <View pointerEvents="none" style={styles.centerOverlay}>
        <View style={styles.cartoucheAssembly}>
          {/* Left finial lobe */}
          <View
            style={[
              styles.finialEar,
              styles.finialEarLeft,
              {
                width: earSize,
                height: earSize,
                borderColor: s.bannerFrame,
                backgroundColor: gold,
              },
            ]}
          />

          {/* Main double-ringed cartouche */}
          <View
            style={[
              styles.cartoucheOuter,
              {
                height: cartoucheHeight,
                borderRadius: cartoucheRadius,
                borderColor: s.bannerFrame,
                backgroundColor: s.bannerCartouche,
              },
            ]}
          >
            <View
              style={[
                styles.cartoucheInner,
                {
                  borderRadius: Math.max(4, cartoucheRadius - 2),
                  borderColor: `${gold}88`,
                },
              ]}
            >
              <Text
                accessibilityLanguage="ar"
                allowFontScaling={false}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                style={[
                  styles.name,
                  {
                    color: s.bannerNameInk,
                    fontSize: nameSize,
                    lineHeight: Math.round(cartoucheHeight * 0.92),
                  },
                ]}
              >
                {cleanName}
              </Text>
            </View>
          </View>

          {/* Right finial lobe */}
          <View
            style={[
              styles.finialEar,
              styles.finialEarRight,
              {
                width: earSize,
                height: earSize,
                borderColor: s.bannerFrame,
                backgroundColor: gold,
              },
            ]}
          />
        </View>
      </View>
    </View>
  );
});

function styleFromLegacyColor(color: string | undefined): MushafStyle {
  const base = getMushafStyle('green');
  if (!color) return base;
  return { ...base, bannerFrame: color, bannerAccent: color, rule: color };
}

/**
 * Symmetric arabesque wing panel:
 * - Outer 8-pointed Islamic khatam star-rosette (Rub el Hizb)
 * - Dual-strand intertwined scrolling vines in frame & gold/accent ink
 * - Style-specific floral rosettes (Cyan & Rose uses multi-petal blossoms; Warm & Night use geometric diamonds)
 */
const Floral = memo(function Floral({
  style,
  gold,
  mirrored,
}: {
  style: MushafStyle;
  gold: string;
  mirrored: boolean;
}) {
  const primary = style.bannerFrame;
  const accent = style.bannerAccent;
  const centerFill = style.id === 'cyan' ? '#FFFFFF' : style.bannerCartouche;

  return (
    <Svg
      viewBox="0 0 110 40"
      preserveAspectRatio="xMinYMid slice"
      style={[styles.floral, mirrored && styles.mirrored]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {/* Subtle horizontal centerline filigree thread */}
      <Path
        d="M4 20 L108 20"
        stroke={primary}
        strokeWidth={0.6}
        strokeDasharray="2,2"
        opacity={0.35}
      />

      {/* Outer 8-pointed Rub el Hizb khatam rosette at x=16, y=20 */}
      <Circle cx={16} cy={20} r={12.5} stroke={primary} strokeWidth={1.1} fill={centerFill} opacity={0.92} />
      <Rect
        x={9.5}
        y={13.5}
        width={13}
        height={13}
        stroke={primary}
        strokeWidth={1.0}
        fill="none"
      />
      <Polygon
        points="16,10.8 25.2,20 16,29.2 6.8,20"
        stroke={gold}
        strokeWidth={1.0}
        fill="none"
      />
      <Flower cx={16} cy={20} r={3.4} fill={accent} petal={gold} />

      {/* Primary scrolling arabesque vine */}
      <Path
        d="M29 27 C40 27 42 10 56 10 C70 10 72 30 86 30 C97 30 101 16 108 20"
        stroke={primary}
        strokeWidth={1.5}
        fill="none"
        strokeLinecap="round"
      />
      {/* Counter-scrolling secondary gold/accent vine */}
      <Path
        d="M29 13 C40 13 44 29 58 29 C72 29 76 11 90 11 C99 11 103 17 108 20"
        stroke={gold}
        strokeWidth={1.15}
        fill="none"
        strokeLinecap="round"
        opacity={0.88}
      />
      {/* Delicate leaf tendrils */}
      <Path
        d="M42 25 q5 -9 12 -5 M72 25 q5 -9 12 -5 M55 15 q5 9 12 5"
        stroke={primary}
        strokeWidth={0.95}
        fill="none"
        strokeLinecap="round"
        opacity={0.75}
      />

      {/* Mid-wing blossoms & geometric buds */}
      <Flower cx={57} cy={20} r={3.6} fill={accent} petal={centerFill} />
      <Flower cx={88} cy={20} r={3.1} fill={primary} petal={gold} />
      <Circle cx={39} cy={20} r={1.9} fill={gold} />
      <Circle cx={73} cy={20} r={1.9} fill={accent} />
    </Svg>
  );
});

function Flower({ cx, cy, r, fill, petal }: { cx: number; cy: number; r: number; fill: string; petal: string }) {
  return (
    <G>
      <Circle cx={cx} cy={cy - r} r={r * 0.58} fill={fill} />
      <Circle cx={cx} cy={cy + r} r={r * 0.58} fill={fill} />
      <Circle cx={cx - r} cy={cy} r={r * 0.58} fill={fill} />
      <Circle cx={cx + r} cy={cy} r={r * 0.58} fill={fill} />
      <Circle cx={cx} cy={cy} r={r * 0.46} fill={petal} />
    </G>
  );
}

const styles = StyleSheet.create({
  outer: {
    borderWidth: 1.5,
    borderRadius: 5,
    marginHorizontal: 4,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  inner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 0.9,
    borderRadius: 3,
    margin: 2,
    overflow: 'hidden',
  },
  cornerTick: {
    position: 'absolute',
    width: 5,
    height: 5,
    zIndex: 1,
  },
  cornerTL: { top: 1, left: 1, borderTopWidth: 1.2, borderLeftWidth: 1.2 },
  cornerTR: { top: 1, right: 1, borderTopWidth: 1.2, borderRightWidth: 1.2 },
  cornerBL: { bottom: 1, left: 1, borderBottomWidth: 1.2, borderLeftWidth: 1.2 },
  cornerBR: { bottom: 1, right: 1, borderBottomWidth: 1.2, borderRightWidth: 1.2 },
  wingWrap: {
    width: '33%',
    height: '100%',
  },
  wingSpacer: {
    flex: 1,
  },
  floral: {
    width: '100%',
    height: '100%',
  },
  mirrored: {
    transform: [{ scaleX: -1 }],
  },
  centerOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartoucheAssembly: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: '64%',
  },
  finialEar: {
    borderWidth: 1.2,
    transform: [{ rotate: '45deg' }],
    zIndex: 1,
  },
  finialEarLeft: {
    marginRight: -4,
  },
  finialEarRight: {
    marginLeft: -4,
  },
  cartoucheOuter: {
    borderWidth: 1.35,
    minWidth: 124,
    padding: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  cartoucheInner: {
    flex: 1,
    alignSelf: 'stretch',
    borderWidth: 0.8,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    fontFamily: 'UthmanicHafs',
    textAlign: 'center',
    textAlignVertical: 'center',
    includeFontPadding: false,
    writingDirection: 'rtl',
    width: '100%',
  },
});
