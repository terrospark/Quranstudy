import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { MAX_FONT_SCALE } from '../../theme/type';
import { getMushafStyle, type MushafStyle } from './mushafStyles';

/**
 * The printed Madinah surah banner: a layered double-ruled frame with mirrored arabesque
 * end-panels, corner rosette accents, and a lobed cartouche holding the surah name.
 * Colours come from the chosen Mushaf style so the banner looks authentic across Madinah Green,
 * Cyan & Rose, Warm Parchment, and Madinah Night.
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
  const nameSize = name.length > 15 ? Math.round(height * 0.48) : Math.round(height * 0.56);
  const cartoucheRadius = Math.round(height * 0.38);
  return (
    <View
      accessibilityLabel={`Surah ${name}`}
      style={[styles.outer, { height, borderColor: s.bannerFrame, backgroundColor: s.bannerBand }]}
    >
      <View style={[styles.inner, { borderColor: s.bannerFrame }]}>
        <Floral style={s} mirrored={false} />
        <View style={styles.cartoucheWrap}>
          <View
            style={[
              styles.cartouche,
              {
                borderColor: s.bannerFrame,
                backgroundColor: s.bannerCartouche,
                borderRadius: cartoucheRadius,
              },
            ]}
          >
            <Text
              accessibilityLanguage="ar"
              allowFontScaling={false}
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.78}
              style={[
                styles.name,
                {
                  color: s.bannerNameInk,
                  fontSize: nameSize,
                  lineHeight: Math.round(height * 0.7),
                },
              ]}
            >
              {name}
            </Text>
          </View>
        </View>
        <Floral style={s} mirrored />
      </View>
    </View>
  );
});

function styleFromLegacyColor(color: string | undefined): MushafStyle {
  const base = getMushafStyle('green');
  if (!color) return base;
  return { ...base, bannerFrame: color, bannerAccent: color, rule: color };
}

/** An arabesque end-panel: scrolling vines, delicate leaf curls, and a medallion flower, mirrored on the right. */
const Floral = memo(function Floral({ style, mirrored }: { style: MushafStyle; mirrored: boolean }) {
  const vine = style.id === 'cyan' ? '#175C78' : style.bannerAccent;
  const flower = style.bannerAccent;
  const petal = style.id === 'cyan' ? '#FFFFFF' : style.bannerCartouche;
  return (
    <Svg
      viewBox="0 0 120 40"
      preserveAspectRatio="none"
      style={[styles.floral, mirrored && styles.mirrored]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {/* decorative side rosette ring */}
      <Circle cx={16} cy={20} r={11} stroke={vine} strokeWidth={1.3} fill="none" opacity={0.85} />
      <Circle cx={16} cy={20} r={6.5} stroke={vine} strokeWidth={1} fill="none" opacity={0.7} />
      <Flower cx={16} cy={20} r={3.6} fill={flower} petal={petal} />
      {/* scrolling arabesque vines */}
      <Path
        d="M28 28 C42 28 42 9 58 9 C74 9 74 31 90 31 C104 31 110 15 118 20"
        stroke={vine}
        strokeWidth={1.8}
        fill="none"
        strokeLinecap="round"
      />
      <Path
        d="M28 12 C42 12 46 30 62 30 C78 30 82 11 98 11 C108 11 113 17 118 20"
        stroke={vine}
        strokeWidth={1.2}
        fill="none"
        strokeLinecap="round"
        opacity={0.78}
      />
      <Path
        d="M44 26 q6 -10 14 -5 M78 26 q6 -10 14 -5"
        stroke={vine}
        strokeWidth={1.1}
        fill="none"
        strokeLinecap="round"
      />
      {/* accent blossoms */}
      <Flower cx={58} cy={19} r={3.8} fill={flower} petal={petal} />
      <Flower cx={96} cy={21} r={3.4} fill={flower} petal={petal} />
      <Circle cx={38} cy={20} r={2} fill={flower} />
      <Circle cx={77} cy={19} r={2} fill={flower} />
    </Svg>
  );
});

function Flower({ cx, cy, r, fill, petal }: { cx: number; cy: number; r: number; fill: string; petal: string }) {
  return (
    <G>
      <Circle cx={cx} cy={cy - r} r={r * 0.6} fill={fill} />
      <Circle cx={cx} cy={cy + r} r={r * 0.6} fill={fill} />
      <Circle cx={cx - r} cy={cy} r={r * 0.6} fill={fill} />
      <Circle cx={cx + r} cy={cy} r={r * 0.6} fill={fill} />
      <Circle cx={cx} cy={cy} r={r * 0.48} fill={petal} />
    </G>
  );
}

const styles = StyleSheet.create({
  outer: {
    borderWidth: 1.4,
    borderRadius: 4,
    marginHorizontal: 6,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  inner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 0.9,
    borderRadius: 2,
    margin: 2.5,
    overflow: 'hidden',
  },
  floral: { flex: 1, minWidth: 20, height: '100%' },
  mirrored: { transform: [{ scaleX: -1 }] },
  cartoucheWrap: {
    minWidth: '42%',
    maxWidth: '72%',
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartouche: {
    borderWidth: 1.3,
    paddingHorizontal: 14,
    paddingVertical: 1,
    minWidth: 100,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  name: {
    fontFamily: 'NotoKufiArabic-SemiBold',
    textAlign: 'center',
    writingDirection: 'rtl',
  },
});
