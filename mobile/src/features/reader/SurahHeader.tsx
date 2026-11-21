import { router } from 'expo-router';
import { PixelRatio, Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import Svg, { Polygon } from 'react-native-svg';
import type { Chapter } from '../../api/types';
import { useJariya } from '../../theme/theme';
import { Icon } from '../../ui/icons';
import { wordGeometry } from './geometry';
import { arabicFace, mushafFace } from './script';
import type { Script } from './readerSettings';
import { MAX_FONT_SCALE } from '../../theme/type';

const BISMILLAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ';
const SEAL = 16;

/** An eight-point seal: two squares, one turned by 45 degrees. Jariya's own mark, not the reference's. */
function Seal({ color }: { color: string }) {
  const c = SEAL / 2;
  const r = c - 0.5;
  const d = r * Math.SQRT1_2;
  return (
    <Svg width={SEAL} height={SEAL} viewBox={`0 0 ${SEAL} ${SEAL}`} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Polygon points={`${c - d},${c - d} ${c + d},${c - d} ${c + d},${c + d} ${c - d},${c + d}`} fill={color} />
      <Polygon points={`${c},${c - r} ${c + r},${c} ${c},${c + r} ${c - r},${c}`} fill={color} opacity={0.65} />
    </Svg>
  );
}

/** A thin rule, a seal, a thin rule. */
function Rule({ color, ornament = true, compact = false }: { color: string; ornament?: boolean; compact?: boolean }) {
  return (
    <View style={[styles.rule, compact && styles.compactRule]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={[styles.line, { backgroundColor: color }]} />
      {ornament && <Seal color={color} />}
      <View style={[styles.line, { backgroundColor: color }]} />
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

/** The surah's frame: ornament, the Arabic name with an info button, then the basmala. */
export function SurahHeader({ chapter, chapterId, showBismillah, fontScale, script = 'uthmani', textColor, readingMode = false, compact = false, mushaf = false }: Props) {
  const j = useJariya();
  const ink = textColor ?? j.ink;
  const g = wordGeometry(fontScale, PixelRatio.getFontScale(), script, false);
  const face = mushaf ? mushafFace(script) : arabicFace(script);
  const placeLabel = chapter?.revelationPlace === 'madinah' ? 'Madinah' : chapter?.revelationPlace === 'makkah' ? 'Makkah' : null;
  return (
    <View testID={readingMode ? 'mushaf-chapter-header' : undefined} style={[styles.root, readingMode && styles.readingModeRoot, compact && styles.compactRoot]}>
      <View style={[styles.bannerCard, { borderColor: j.goldBadge, backgroundColor: j.goldFaint }]}>
        <Rule color={j.goldBadge} ornament={!readingMode} compact={compact} />
        <View style={[styles.nameRow, compact && styles.compactNameRow]}>
          <View style={styles.titleStack}>
            {chapter ? (
              <Text
                accessibilityRole="header"
                accessibilityLanguage="ar"
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[styles.name, compact && styles.compactName, { color: ink }]}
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
            {chapter && !compact && (
              <Text
                accessibilityElementsHidden
                numberOfLines={1}
                style={[styles.metaSubtitle, { color: j.muted }]}
              >
                {`${chapter.nameSimple} · ${chapter.translatedName}${placeLabel ? ` · ${placeLabel}` : ''} · ${chapter.versesCount} Ayahs`}
              </Text>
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
        <Rule color={j.goldBadge} ornament={!readingMode} compact={compact} />
      </View>
      {showBismillah && (
        // Size and line height already include the system scale from wordGeometry.
        <Text accessibilityLanguage="ar" allowFontScaling={false} style={[styles.bismillah, compact && styles.compactBismillah, { color: ink, fontFamily: face.family, fontSize: g.arabicFont, lineHeight: compact ? Math.round(g.arabicFont * face.lineRatio) : g.arabicLine }]}>{BISMILLAH}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 6 },
  readingModeRoot: { paddingTop: 12, paddingBottom: 8, marginBottom: 12 },
  compactRoot: { paddingTop: 2, paddingBottom: 2, marginBottom: 4 },
  bannerCard: {
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  rule: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  compactRule: { paddingVertical: 3, gap: 8 },
  line: { flex: 1, height: StyleSheet.hairlineWidth * 2 },
  nameRow: { minHeight: 58, alignItems: 'center', justifyContent: 'center' },
  compactNameRow: { minHeight: 36 },
  titleStack: { alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 36 },
  name: { fontFamily: 'UthmanicHafs', fontSize: 30, writingDirection: 'rtl', textAlign: 'center' },
  compactName: { fontSize: 22 },
  metaSubtitle: { fontFamily: 'Inter-Medium', fontSize: 12, textAlign: 'center' },
  nameLatin: { fontFamily: 'Inter-SemiBold', fontSize: 20, textAlign: 'center' },
  info: { position: 'absolute', right: 0, minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  bismillah: { textAlign: 'center', writingDirection: 'rtl', paddingVertical: 12 },
  compactBismillah: { paddingVertical: 4 },
});
