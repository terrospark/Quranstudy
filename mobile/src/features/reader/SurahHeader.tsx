import { router } from 'expo-router';
import { PixelRatio, Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import Svg, { Circle, Path, Polygon } from 'react-native-svg';
import type { Chapter } from '../../api/types';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { Icon } from '../../ui/icons';
import { wordGeometry } from './geometry';
import { arabicFace, mushafFace } from './script';
import { getMushafStyle } from './mushafStyles';
import { bannerPlace, PlaceMark } from './SurahBanner';
import { useReaderSettings, type Script } from './readerSettings';
import { MAX_FONT_SCALE } from '../../theme/type';

const BISMILLAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ';
const SEAL = 18;

/** An illuminated eight-point Rub el Hizb khatam seal with inner diamond & center jewel. */
function Seal({ color, accent }: { color: string; accent: string }) {
  const c = SEAL / 2;
  const r = c - 1;
  const d = r * Math.SQRT1_2;
  return (
    <Svg width={SEAL} height={SEAL} viewBox={`0 0 ${SEAL} ${SEAL}`} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Polygon points={`${c - d},${c - d} ${c + d},${c - d} ${c + d},${c + d} ${c - d},${c + d}`} stroke={color} strokeWidth={1.1} fill="none" />
      <Polygon points={`${c},${c - r} ${c + r},${c} ${c},${c + r} ${c - r},${c}`} stroke={accent} strokeWidth={1.1} fill="none" />
      <Circle cx={c} cy={c} r={2.2} fill={color} />
    </Svg>
  );
}

/** A double-filigree ornamental rule flanking the central Rub el Hizb seal. */
function Rule({ color, accent, ornament = true, compact = false }: { color: string; accent: string; ornament?: boolean; compact?: boolean }) {
  return (
    <View style={[styles.rule, compact && styles.compactRule]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={[styles.lineDot, { backgroundColor: accent }]} />
      <View style={[styles.line, { backgroundColor: color }]} />
      {ornament && <Seal color={color} accent={accent} />}
      <View style={[styles.line, { backgroundColor: color }]} />
      <View style={[styles.lineDot, { backgroundColor: accent }]} />
    </View>
  );
}

function CornerBracket({ pos, color }: { pos: 'tl' | 'tr' | 'bl' | 'br'; color: string }) {
  const posStyle = pos === 'tl' ? styles.cornerTL : pos === 'tr' ? styles.cornerTR : pos === 'bl' ? styles.cornerBL : styles.cornerBR;
  const rot = pos === 'tl' ? '0deg' : pos === 'tr' ? '90deg' : pos === 'br' ? '180deg' : '270deg';
  return (
    <View pointerEvents="none" style={[styles.cornerWrap, posStyle, { transform: [{ rotate: rot }] }]}>
      <Svg width={14} height={14} viewBox="0 0 14 14">
        <Path d="M1 13 L1 3 Q1 1 3 1 L13 1" stroke={color} strokeWidth={1.4} fill="none" strokeLinecap="round" />
        <Circle cx={3.5} cy={3.5} r={1.3} fill={color} />
      </Svg>
    </View>
  );
}

interface Props {
  /** The page style's text colour; the theme ink when not given. */
  textColor?: string;
  chapter: Chapter | undefined;
  chapterId: number;
  /** The surah does not carry the basmala as its first ayah, so it is shown above. */
  showBismillah: boolean;
  fontScale: number;
  script?: Script;
  readingMode?: boolean;
  /** Tighter frame for a printed page, where the panel must give its lines room. */
  compact?: boolean;
  /** Sets the basmala in the Madinah-mushaf face, matching the page's lines. */
  mushaf?: boolean;
}

/** The surah's illuminated header frame: double-ruled arabesque cartouche, Arabic name, metadata pills, info button, and basmala. */
export function SurahHeader({ chapter, chapterId, showBismillah, fontScale, script = 'uthmani', textColor, readingMode = false, compact = false, mushaf = false }: Props) {
  const j = useJariya();
  const layout = useReaderSettings((s) => s.layout);
  const mushafStyleId = useReaderSettings((s) => s.mushafStyle);
  const mStyle = getMushafStyle(mushafStyleId);
  const ink = textColor ?? j.ink;
  const frameColor = j.goldBadge;
  const accentColor = mStyle.bannerGold ?? j.accent;
  const g = wordGeometry(fontScale, PixelRatio.getFontScale(), script, false);
  const face = mushaf ? mushafFace(script) : arabicFace(script);
  const placeLabel = chapter?.revelationPlace === 'madinah' ? 'Madinah' : chapter?.revelationPlace === 'makkah' ? 'Makkah' : null;

  return (
    <View testID={readingMode ? 'mushaf-chapter-header' : undefined} style={[styles.root, readingMode && styles.readingModeRoot, compact && styles.compactRoot]}>
      <View style={[styles.bannerOuter, { borderColor: frameColor, backgroundColor: j.goldFaint }]}>
        <View style={[styles.bannerInner, { borderColor: `${frameColor}66` }]}>
          <CornerBracket pos="tl" color={frameColor} />
          <CornerBracket pos="tr" color={frameColor} />
          <CornerBracket pos="bl" color={frameColor} />
          <CornerBracket pos="br" color={frameColor} />

          <Rule color={frameColor} accent={accentColor} ornament={!readingMode} compact={compact} />

          <View style={[styles.nameRow, compact && styles.compactNameRow]}>
            <View style={styles.titleStack}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={chapter ? `${chapter.nameSimple}, switch surah` : `Surah ${chapterId}, switch surah`}
                onPress={(event) => {
                  event.stopPropagation();
                  void haptics.select();
                  router.push('/reader/map');
                }}
                style={({ pressed }) => [
                  styles.cartouchePill,
                  {
                    borderColor: `${frameColor}99`,
                    backgroundColor: j.card,
                    shadowColor: frameColor,
                  },
                  pressed && styles.cartouchePressed,
                ]}
              >
                <View style={styles.cartoucheRow}>
                  {chapter ? (
                    <Text
                      accessibilityRole="header"
                      accessibilityLanguage="ar"
                      maxFontSizeMultiplier={MAX_FONT_SCALE}
                      style={[
                        styles.name,
                        compact && styles.compactName,
                        {
                          color: ink,
                          textShadowColor: withAlpha(accentColor, 0.2),
                          textShadowOffset: { width: 0, height: 1 },
                          textShadowRadius: 2,
                        },
                      ]}
                    >
                      {chapter.nameArabic}
                    </Text>
                  ) : (
                    <Text
                      accessibilityRole="header"
                      maxFontSizeMultiplier={MAX_FONT_SCALE}
                      style={[styles.nameLatin, { color: ink }]}
                    >
                      {`Surah ${chapterId}`}
                    </Text>
                  )}
                  <Text accessibilityElementsHidden style={[styles.cartoucheChevron, { color: accentColor }]}>
                    ▾
                  </Text>
                </View>
              </Pressable>
              {chapter && !compact && (
                <>
                  <Text
                    accessibilityElementsHidden
                    numberOfLines={1}
                    style={[styles.englishTitle, { color: ink }]}
                  >
                    {chapter.nameSimple}
                  </Text>
                  <View style={styles.metaRow}>
                    <PlaceMark place={bannerPlace(chapter.revelationPlace)} color={accentColor} band={frameColor} />
                    <Text
                      accessibilityElementsHidden
                      numberOfLines={1}
                      style={[styles.metaSubtitle, { color: j.muted }]}
                    >
                      {`${chapter.translatedName}${placeLabel ? ` · ${placeLabel}` : ''} · ${chapter.versesCount} Ayahs`}
                    </Text>
                  </View>
                </>
              )}
              {!readingMode && !compact && (
                <View style={styles.quickPillRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Switch to Mushaf view"
                    onPress={(event) => {
                      event.stopPropagation();
                      void haptics.select();
                      useReaderSettings.getState().setLayout('mushaf');
                    }}
                    hitSlop={6}
                    style={[styles.modeChip, { borderColor: `${frameColor}77`, backgroundColor: j.card }]}
                  >
                    <Text style={[styles.modeChipText, { color: j.accent }]}>Mushaf view ›</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={layout === 'freeroam' ? 'Switch to Study view' : 'Switch to Freeroam view'}
                    onPress={(event) => {
                      event.stopPropagation();
                      void haptics.select();
                      useReaderSettings.getState().setLayout(layout === 'freeroam' ? 'wordByWord' : 'freeroam');
                    }}
                    hitSlop={6}
                    style={[styles.modeChip, { borderColor: `${frameColor}77`, backgroundColor: j.card }]}
                  >
                    <Text style={[styles.modeChipText, { color: j.accent }]}>
                      {layout === 'freeroam' ? 'Study view ›' : 'Freeroam ›'}
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Browse all surahs"
                    onPress={(event) => {
                      event.stopPropagation();
                      void haptics.select();
                      router.push('/reader/map');
                    }}
                    hitSlop={6}
                    style={[styles.modeChip, { borderColor: `${frameColor}77`, backgroundColor: j.card }]}
                  >
                    <Text style={[styles.modeChipText, { color: j.soft }]}>Surah {chapterId} of 114 ▾</Text>
                  </Pressable>
                </View>
              )}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Surah information"
              accessibilityState={{ disabled: !chapter }}
              disabled={!chapter}
              onPress={(event) => {
                event.stopPropagation();
                router.push(`/reader/info?chapter=${chapterId}`);
              }}
              style={[styles.info, { opacity: chapter ? 1 : 0.4 }]}
            >
              <Icon name="info" color={j.soft} size={20} />
            </Pressable>
          </View>

          <Rule color={frameColor} accent={accentColor} ornament={!readingMode} compact={compact} />
        </View>
      </View>

      {showBismillah && (
        <View style={[styles.bismillahWrap, compact && styles.compactBismillahWrap]}>
          <Text
            accessibilityLanguage="ar"
            allowFontScaling={false}
            style={[
              styles.bismillah,
              compact && styles.compactBismillah,
              {
                color: ink,
                fontFamily: face.family,
                fontSize: g.arabicFont,
                lineHeight: compact ? Math.round(g.arabicFont * face.lineRatio) : g.arabicLine,
              },
            ]}
          >
            {BISMILLAH}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { paddingHorizontal: 12, paddingTop: 6, paddingBottom: 8 },
  readingModeRoot: { paddingTop: 12, paddingBottom: 8, marginBottom: 12 },
  compactRoot: { paddingTop: 2, paddingBottom: 2, marginBottom: 4 },
  bannerOuter: {
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 3,
    overflow: 'hidden',
  },
  bannerInner: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 5,
    position: 'relative',
  },
  cornerWrap: {
    position: 'absolute',
    width: 14,
    height: 14,
    zIndex: 1,
  },
  cornerTL: { top: 3, left: 3 },
  cornerTR: { top: 3, right: 3 },
  cornerBL: { bottom: 3, left: 3 },
  cornerBR: { bottom: 3, right: 3 },
  rule: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4, paddingHorizontal: 8 },
  compactRule: { paddingVertical: 2, gap: 6 },
  line: { flex: 1, height: StyleSheet.hairlineWidth * 2, opacity: 0.75 },
  lineDot: { width: 4, height: 4, borderRadius: 2, opacity: 0.85 },
  nameRow: { minHeight: 64, alignItems: 'center', justifyContent: 'center', paddingVertical: 2 },
  compactNameRow: { minHeight: 38 },
  titleStack: { alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 38 },
  cartouchePill: {
    paddingHorizontal: 20,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 6,
    elevation: 2,
  },
  cartouchePressed: {
    opacity: 0.85,
    transform: [{ scale: 0.985 }],
  },
  cartoucheRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  cartoucheChevron: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 12,
    marginTop: 2,
  },
  name: {
    fontFamily: 'UthmanicHafs',
    fontSize: 33,
    lineHeight: 46,
    writingDirection: 'rtl',
    textAlign: 'center',
    includeFontPadding: false,
  },
  compactName: { fontSize: 23, lineHeight: 33 },
  englishTitle: { fontFamily: 'Fraunces-SemiBold', fontSize: 16, lineHeight: 20, textAlign: 'center', marginTop: 1 },
  metaSubtitle: { fontFamily: 'Inter-Medium', fontSize: 12, letterSpacing: 0.2, textAlign: 'center' },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  quickPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 3,
  },
  modeChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  modeChipText: { fontFamily: 'Inter-SemiBold', fontSize: 11.5 },
  nameLatin: { fontFamily: 'Fraunces-SemiBold', fontSize: 20, lineHeight: 28, textAlign: 'center' },
  info: { position: 'absolute', right: 0, minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  bismillahWrap: { alignItems: 'center', justifyContent: 'center', paddingTop: 6 },
  compactBismillahWrap: { paddingTop: 2 },
  bismillah: { textAlign: 'center', writingDirection: 'rtl', paddingVertical: 8 },
  compactBismillah: { paddingVertical: 4 },
});
