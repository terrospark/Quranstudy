import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path, Polygon, Rect } from 'react-native-svg';
import { withAlpha } from '../../theme/contrast';
import { MAX_FONT_SCALE } from '../../theme/type';
import { getMushafStyle, type MushafStyle } from './mushafStyles';
import { quranLtr } from '../../ui/quranDirection';
import { SURAH_NAME_FONT, surahNameGlyph } from './surahNameGlyph';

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
 * The calligraphic name's size and line box for a cartouche `height` tall. The SurahNames glyphs
 * (which carry "سورة" themselves) ink from 0.04em to 0.87em above the baseline in a 1.023em line
 * box, so their ink sits centred within 0.02em. At 0.82 of the cartouche the ink fills 68% of it,
 * clear of the inner ring; the widest name (2.49em) then needs at most 2.04 × height across.
 */
export function glyphNameSize(height: number): { fontSize: number; lineHeight: number } {
  const fontSize = Math.max(12, Math.round(height * 0.82));
  return { fontSize, lineHeight: Math.max(fontSize + 1, Math.round(height - 2)) };
}

/**
 * The printed Madinah surah banner: a layered double-ruled illuminated frame with mirrored
 * arabesque end-panels, 8-pointed khatam star-rosettes, and a dead-center scalloped cartouche
 * holding the surah name: the SurahNames calligraphy (as in the surah map) when `chapterId` is
 * given, else the `name` text in KFGQPC UthmanicHafs.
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
  chapterId,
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
  /** The surah's number: draws its name in the calligraphy the surah map uses. `name` stays the spoken label. */
  chapterId?: number;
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
  const glyph = chapterId === undefined ? '' : surahNameGlyph(chapterId);
  const glyphSize = glyphNameSize(cartoucheHeight);
  const earSize = Math.max(6, Math.round(height * 0.22));
  const place = bannerPlace(revelationPlace);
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

        <SidePanel style={s} gold={gold} mirrored={false} place={place} />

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
              {glyph ? (
                <Text
                  testID="surah-banner-glyph"
                  accessibilityElementsHidden
                  importantForAccessibility="no"
                  allowFontScaling={false}
                  numberOfLines={1}
                  style={[
                    styles.glyph,
                    {
                      color: s.bannerNameInk,
                      fontSize: glyphSize.fontSize,
                      lineHeight: glyphSize.lineHeight,
                      textShadowColor: withAlpha(gold, 0.24),
                      textShadowOffset: { width: 0, height: 0.5 },
                      textShadowRadius: 1.5,
                    },
                  ]}
                >
                  {glyph}
                </Text>
              ) : (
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
              )}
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

        <SidePanel style={s} gold={gold} mirrored place={place} />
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

/** Where a surah was revealed, as the banner draws it; anything else gets the plain star. */
export type BannerPlace = 'makkah' | 'madinah' | null;

export function bannerPlace(revelationPlace: string | undefined): BannerPlace {
  const place = revelationPlace?.toLowerCase();
  return place === 'makkah' || place === 'madinah' ? place : null;
}

/**
 * The small picture that says where a surah was revealed: a dome for Madinah, a cube with its
 * band for Makkah. The same two shapes the Mushaf banner carries, for use beside text.
 */
export function PlaceMark({ place, color, band, size = 14 }: { place: BannerPlace; color: string; band: string; size?: number }) {
  if (!place) return null;
  return (
    <Svg
      testID={`place-mark-${place}`}
      width={size}
      height={size}
      viewBox="-10 -12 20 22"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {place === 'madinah' ? (
        <>
          <Path d="M-7 5.5C-7 -1 -3.5 -4 0 -6.5C3.5 -4 7 -1 7 5.5Z" fill={color} />
          <Rect x={-8} y={6.5} width={16} height={2.2} rx={0.6} fill={color} />
          <Path d="M0 -10.5v3.4" stroke={color} strokeWidth={1.2} strokeLinecap="round" />
          <Circle cx={0} cy={-10.6} r={1.1} fill={color} />
        </>
      ) : (
        <G transform="translate(0 -1)">
          <Rect x={-7} y={-7.5} width={14} height={15} rx={1} fill={color} />
          <Rect x={-7} y={-3.6} width={14} height={2.2} fill={band} />
        </G>
      )}
    </Svg>
  );
}

const DIAMONDS: readonly [number, number][] = [[42, 0.9], [56, 0.7], [70, 0.5], [84, 0.32]];
const STAR_POINTS = Array.from({ length: 16 }, (_, k) => {
  const r = k % 2 === 0 ? 7.6 : 5.5;
  const a = (Math.PI * k) / 8;
  return `${(18 + r * Math.cos(a)).toFixed(2)},${(20 + r * Math.sin(a)).toFixed(2)}`;
}).join(' ');

/**
 * One side of the banner: a round medallion at the outer end that says where the surah was
 * revealed (a dome for Madinah, a cube for Makkah, a plain eight-point star when unknown), then
 * two gold rails with a row of diamonds fading in towards the name. Drawn once and mirrored.
 */
const SidePanel = memo(function SidePanel({
  style,
  gold,
  mirrored,
  place,
}: {
  style: MushafStyle;
  gold: string;
  mirrored: boolean;
  place: BannerPlace;
}) {
  const primary = style.bannerFrame;
  const centerFill = style.id === 'cyan' ? '#FFFFFF' : style.bannerCartouche;

  return (
    <Svg
      testID={`banner-mark-${place ?? 'plain'}`}
      viewBox="0 0 110 40"
      preserveAspectRatio="xMidYMid meet"
      style={[styles.floral, mirrored && styles.mirrored]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path d="M35 13.5H106M35 26.5H106" stroke={gold} strokeWidth={0.9} strokeLinecap="round" />
      {DIAMONDS.map(([x, opacity]) => (
        <Path key={x} d={`M${x} 20l4.5 -3.6 4.5 3.6 -4.5 3.6Z`} fill={primary} opacity={opacity} />
      ))}
      <Circle cx={18} cy={20} r={15} fill={centerFill} stroke={primary} strokeWidth={1.4} />
      <Circle cx={18} cy={20} r={12} fill="none" stroke={gold} strokeWidth={0.8} />
      {place === 'madinah' ? (
        <G transform="translate(18 21.4) scale(0.82)">
          <Path d="M-7 5.5C-7 -1 -3.5 -4 0 -6.5C3.5 -4 7 -1 7 5.5Z" fill={primary} />
          <Rect x={-8} y={6.5} width={16} height={2.2} rx={0.6} fill={primary} />
          <Path d="M0 -10.5v3.4" stroke={primary} strokeWidth={1.2} strokeLinecap="round" />
          <Circle cx={0} cy={-10.6} r={1.1} fill={primary} />
        </G>
      ) : place === 'makkah' ? (
        <G transform="translate(18 20) scale(0.86)">
          <Rect x={-7} y={-7.5} width={14} height={15} rx={1} fill={primary} />
          <Rect x={-7} y={-3.6} width={14} height={2.2} fill={gold} />
        </G>
      ) : (
        <>
          <Polygon points={STAR_POINTS} fill="none" stroke={primary} strokeWidth={1} strokeLinejoin="round" />
          <Circle cx={18} cy={20} r={2.2} fill={gold} />
        </>
      )}
    </Svg>
  );
});

const styles = StyleSheet.create({
  outer: {
    // The banner is drawn like the printed one: its two sides do not swap in a right-to-left interface.
    ...quranLtr,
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
    fontWeight: '600',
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
  glyph: {
    fontFamily: SURAH_NAME_FONT,
    textAlign: 'center',
    includeFontPadding: false,
  },
  name: {
    fontFamily: 'UthmanicHafs',
    textAlign: 'center',
    textAlignVertical: 'center',
    includeFontPadding: false,
    writingDirection: 'rtl',
  },
});
