import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path, Polygon, Rect } from 'react-native-svg';
import { withAlpha } from '../../theme/contrast';
import { MAX_FONT_SCALE } from '../../theme/type';
import { getMushafStyle, type MushafStyle } from './mushafStyles';

const CARTOUCHE_MAX_WIDTH = 224;
const CARTOUCHE_PAD = 16;
const CHEVRON_ROOM = 15; // 10pt glyph + 5pt gap

/** Width available to the surah name inside the cartouche. */
export function textRoom(hasChevron: boolean): number {
  return CARTOUCHE_MAX_WIDTH - 2 * CARTOUCHE_PAD - (hasChevron ? CHEVRON_ROOM : 0);
}

/**
 * Upper bound, in ems of UthmanicHafs, for a "سُورَةُ …" name of `chars` base letters. Measured
 * over all 114 names (2.26–4.82em; widest "سُورَةُ المرسلات"); this line sits above every one of them even with 3% native shaping drift.
 */
export function estimateNameEm(chars: number): number {
  return 0.34 * chars + 0.98;
}

/**
 * The printed Madinah surah banner: a layered double-ruled illuminated frame with mirrored
 * arabesque end-panels, 8-pointed khatam star-rosettes, and a dead-center scalloped cartouche
 * holding the surah name in KFGQPC UthmanicHafs calligraphy.
 *
 * When `onPress` is provided, the banner acts as a smart surah-selection chip that opens the
 * Surah & Juz map directly from the Mushaf page.
 */
export const SurahBanner = memo(function SurahBanner({
  name,
  height,
  style,
  color,
  revelationPlace,
  versesCount,
  onPress,
}: {
  name: string;
  height: number;
  /** Preferred: full Mushaf style. */
  style?: MushafStyle;
  /** Back-compat: a single frame colour when no style is given. */
  color?: string;
  /** Optional revelation place ('makkah' | 'madinah') for illuminated side medallions. */
  revelationPlace?: string;
  /** Optional ayah count for illuminated side medallions. */
  versesCount?: number;
  /** Optional tap handler turning the banner into a smart surah selector chip. */
  onPress?: () => void;
}) {
  const s = style ?? styleFromLegacyColor(color);
  const cleanName = name.trim();
  const gold = s.bannerGold ?? (s.id === 'green' ? '#C59B27' : s.id === 'warm' ? '#B58932' : s.bannerAccent);
  const cartoucheHeight = Math.max(20, Math.round(height * 0.78));
  const cartoucheRadius = Math.round(cartoucheHeight / 2);
  // Strip diacritics when measuring visual character count so long names like "سُورَةُ الممتحنة" scale cleanly.
  const baseCharCount = cleanName.replace(/[\u064B-\u065F\u0670]/g, '').length;
  const preferredSize = baseCharCount > 13
    ? Math.max(11.5, Math.round(height * 0.4))
    : baseCharCount > 10
      ? Math.max(13, Math.round(height * 0.45))
      : Math.max(14, Math.round(height * 0.5));
  // Never let a name outgrow the cartouche: cap the size so the estimated width fits the text room.
  const nameSize = Math.max(
    11,
    Math.min(preferredSize, Math.floor(textRoom(Boolean(onPress)) / estimateNameEm(baseCharCount))),
  );
  const earSize = Math.max(6, Math.round(height * 0.22));
  void revelationPlace;
  void versesCount;

  const content = (
    <View
      accessibilityLabel={onPress ? undefined : `Surah ${cleanName}`}
      style={[
        styles.outer,
        {
          height,
          borderColor: s.bannerFrame,
          backgroundColor: s.bannerBand,
        },
      ]}
    >
      {/* Inner double-ruled ornamental band with symmetric flex:1 left & right arabesque panels */}
      <View style={[styles.inner, { borderColor: s.bannerFrame }]}>
        {/* Corner accent ticks */}
        <View pointerEvents="none" style={[styles.cornerTick, styles.cornerTL, { borderColor: gold }]} />
        <View pointerEvents="none" style={[styles.cornerTick, styles.cornerTR, { borderColor: gold }]} />
        <View pointerEvents="none" style={[styles.cornerTick, styles.cornerBL, { borderColor: gold }]} />
        <View pointerEvents="none" style={[styles.cornerTick, styles.cornerBR, { borderColor: gold }]} />

        <Floral style={s} gold={gold} mirrored={false} />

        <View style={styles.cartoucheAssembly}>
          {/* Left finial lobe */}
          <View
            pointerEvents="none"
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

          {/* Central double-ringed cartouche */}
          <View
            style={[
              styles.cartouche,
              {
                height: cartoucheHeight,
                borderRadius: cartoucheRadius,
                borderColor: s.bannerFrame,
                backgroundColor: s.bannerCartouche,
              },
            ]}
          >
            <View
              pointerEvents="none"
              style={[
                styles.cartoucheInnerRing,
                {
                  borderRadius: Math.max(4, cartoucheRadius - 2),
                  borderColor: `${gold}99`,
                },
              ]}
            />
            <View style={styles.cartoucheContent}>
              {onPress && (
                <Text
                  accessibilityElementsHidden
                  allowFontScaling={false}
                  style={[styles.chevronHint, { color: gold }]}
                >
                  ▾
                </Text>
              )}
              <Text
                accessibilityLanguage="ar"
                allowFontScaling={false}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                style={[
                  styles.name,
                  {
                    color: s.bannerNameInk,
                    fontSize: nameSize,
                    lineHeight: Math.max(16, Math.round(cartoucheHeight - 3)),
                    textShadowColor: withAlpha(gold, 0.24),
                    textShadowOffset: { width: 0, height: 0.5 },
                    textShadowRadius: 1.5,
                  },
                ]}
              >
                {cleanName}
              </Text>
            </View>
          </View>

          {/* Right finial lobe */}
          <View
            pointerEvents="none"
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

        <Floral style={s} gold={gold} mirrored />
      </View>
    </View>
  );

  if (!onPress) return content;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Surah ${cleanName}, switch surah`}
      onPress={(event) => {
        event.stopPropagation();
        onPress();
      }}
      style={({ pressed }) => pressed && styles.pressed}
    >
      {content}
    </Pressable>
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
      preserveAspectRatio="xMidYMid meet"
      style={[styles.floral, mirrored && styles.mirrored]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {/* Subtle horizontal centerline filigree thread & beaded border pearls */}
      <Path
        d="M4 20 L108 20"
        stroke={primary}
        strokeWidth={0.6}
        strokeDasharray="2,2"
        opacity={0.35}
      />
      <Path
        d="M6 3.5 L106 3.5 M6 36.5 L106 36.5"
        stroke={gold}
        strokeWidth={0.75}
        strokeDasharray="1.5,3"
        opacity={0.45}
      />

      {/* Outer 8-pointed Rub el Hizb khatam rosette at x=16, y=20 */}
      <Circle cx={16} cy={20} r={12.5} stroke={primary} strokeWidth={1.15} fill={centerFill} opacity={0.95} />
      <Circle cx={16} cy={20} r={10.4} stroke={gold} strokeWidth={0.65} fill="none" opacity={0.65} />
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
        opacity={0.9}
      />
      {/* Delicate leaf tendrils */}
      <Path
        d="M42 25 q5 -9 12 -5 M72 25 q5 -9 12 -5 M55 15 q5 9 12 5"
        stroke={primary}
        strokeWidth={0.95}
        fill="none"
        strokeLinecap="round"
        opacity={0.78}
      />

      {/* Mid-wing blossoms & geometric buds */}
      <Flower cx={57} cy={20} r={3.6} fill={accent} petal={centerFill} />
      <Flower cx={88} cy={20} r={3.1} fill={primary} petal={gold} />
      <Circle cx={39} cy={20} r={1.9} fill={gold} />
      <Circle cx={73} cy={20} r={1.9} fill={accent} />
      <Circle cx={101} cy={20} r={1.5} fill={gold} />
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
  floral: {
    flex: 1,
    minWidth: 20,
    height: '100%',
  },
  mirrored: {
    transform: [{ scaleX: -1 }],
  },
  cartoucheAssembly: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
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
  cartouche: {
    borderWidth: 1.35,
    minWidth: 118,
    maxWidth: CARTOUCHE_MAX_WIDTH,
    paddingHorizontal: CARTOUCHE_PAD,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  cartoucheContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  chevronHint: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 10,
    opacity: 0.9,
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.992 }],
  },
  cartoucheInnerRing: {
    position: 'absolute',
    top: 2,
    right: 2,
    bottom: 2,
    left: 2,
    borderWidth: 0.8,
  },
  name: {
    fontFamily: 'UthmanicHafs',
    textAlign: 'center',
    textAlignVertical: 'center',
    includeFontPadding: false,
    writingDirection: 'rtl',
  },
});
