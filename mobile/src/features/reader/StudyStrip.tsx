import { PixelRatio, Pressable, StyleSheet, View } from 'react-native';
import { router } from '../../navigation/router';
import type { Chapter } from '../../api/types';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { radius, size, space, text as textScale } from '../../theme/scale';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { useContentDimensions } from '../../ui/primitives/contentWidth';
import { wordGeometry } from './geometry';
import { getMushafStyle } from './mushafStyles';
import { useReaderSettings, type Script } from './readerSettings';
import { mushafFace } from './script';
import { bannerPlace, PlaceMark } from './SurahBanner';
import { surahChooserText } from './surahChooserText';
import { CornerBracket, Seal } from './SurahHeader';
import { SURAH_NAME_FONT, surahNameGlyph } from './surahNameGlyph';
import { useStudyShow, useTajweedKey } from './studyShow';
import { useMushafBasmala } from './useMushafBasmala';

/** Below this width the name gives up its exact centre, so the pill's word is never squeezed. */
const CENTRED_FROM = 360;
/** Above this text size the pill takes a row of its own. */
const PILL_ROW_FROM = 1.3;

interface Props {
  chapter: Chapter | undefined;
  chapterId: number;
  /** The surah does not carry the basmala as its first ayah, so it is shown above. */
  showBismillah: boolean;
  fontScale: number;
  script?: Script;
  /** The page style's text colour; the theme ink when not given. */
  textColor?: string;
  /** A window too short for the strip: its actions are in the header's ••• menu, and only the basmala stays. */
  stowed?: boolean;
}

/** Steps through what shows with the Arabic. The pill drawn is 32 pt high inside a 44 pt target. */
function ShowPill({ ink, edge }: { ink: string; edge: string }) {
  const j = useJariya();
  const { text, next } = useStudyShow();
  return (
    <Pressable
      testID="study-show"
      accessibilityRole="button"
      accessibilityLabel={text.a11y}
      onPress={() => {
        void haptics.select();
        next();
      }}
      style={({ pressed }) => [styles.target, pressed && styles.pressed]}
    >
      <View style={[styles.pill, { borderColor: edge, backgroundColor: j.card }]}>
        <Icon name="list" color={ink} size={14} mirror={false} />
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.pillText, { color: ink }]}>{text.label}</Text>
      </View>
    </Pressable>
  );
}

/**
 * The top of a surah in Study: the banner's gold frame and calligraphy in one slim strip, with what shows under
 * the Arabic at its start and the surah's information at its end, then the basmala. The surah map and the
 * Mushaf are in the header right above, so the strip does not repeat them.
 */
export function StudyStrip({ chapter, chapterId, showBismillah, fontScale, script = 'uthmani', textColor, stowed = false }: Props) {
  const j = useJariya();
  const { width } = useContentDimensions();
  const systemScale = PixelRatio.getFontScale();
  const tajweedKey = useTajweedKey();
  const mushafStyle = useReaderSettings((s) => s.mushafStyle);
  const gold = j.goldBadge;
  const accent = getMushafStyle(mushafStyle).bannerGold ?? j.accent;
  const g = wordGeometry(fontScale, systemScale, script, false);
  const basmala = useMushafBasmala(script, mushafFace(script).family, showBismillah);
  const pillRow = systemScale > PILL_ROW_FROM;
  const side = width >= CENTRED_FROM || pillRow ? styles.sideEqual : styles.sideOwn;
  // On the gold panel the text takes the theme's ink; on the page (the basmala) the page style's.
  const ink = j.ink;

  return (
    <View style={styles.root}>
      {!stowed && (
        <>
          <View testID="study-strip" style={[styles.outer, { borderColor: gold, backgroundColor: j.goldFaint }]}>
            <View style={[styles.inner, { borderColor: `${gold}66` }]}>
              <CornerBracket pos="tl" color={gold} />
              <CornerBracket pos="tr" color={gold} />
              <CornerBracket pos="bl" color={gold} />
              <CornerBracket pos="br" color={gold} />
              <View style={styles.row}>
                <View style={[side, styles.start]}>{pillRow ? null : <ShowPill ink={ink} edge={`${gold}99`} />}</View>
                {chapter ? (
                  <Text
                    testID="study-strip-name"
                    accessibilityRole="header"
                    accessibilityLanguage="ar"
                    accessibilityLabel={chapter.nameArabic}
                    // The calligraphy is drawn, like the surah map's names, so it keeps its size.
                    allowFontScaling={false}
                    numberOfLines={1}
                    style={[styles.name, { color: ink }]}
                  >
                    {surahNameGlyph(chapterId) || chapter.nameArabic}
                  </Text>
                ) : (
                  <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.nameLatin, { color: ink }]}>
                    {copy.surahNumber(chapterId)}
                  </Text>
                )}
                <View style={[side, styles.end]}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={surahChooserText.about}
                    accessibilityState={{ disabled: !chapter }}
                    disabled={!chapter}
                    onPress={() => router.push(`/reader/info?chapter=${chapterId}` as never)}
                    style={[styles.info, { opacity: chapter ? 1 : 0.4 }]}
                  >
                    <Icon name="info" color={j.soft} size={20} />
                  </Pressable>
                </View>
              </View>
              {pillRow && (
                <View style={styles.centred}>
                  <ShowPill ink={ink} edge={`${gold}99`} />
                </View>
              )}
              {chapter && (
                <View style={styles.facts}>
                  <Seal color={gold} accent={accent} />
                  <PlaceMark place={bannerPlace(chapter.revelationPlace)} color={accent} band={gold} />
                  <Text testID="study-strip-facts" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.factsText, { color: j.soft }]}>
                    {copy.studyStripFacts(chapterId, chapter.versesCount, bannerPlace(chapter.revelationPlace) ?? '')}
                  </Text>
                  <Seal color={gold} accent={accent} />
                </View>
              )}
            </View>
          </View>
          {tajweedKey && (
            <View style={styles.centred}>
              <Pressable
                testID="study-tajweed-key"
                accessibilityRole="button"
                accessibilityLabel={copy.tajweedLegendTitle}
                onPress={() => {
                  void haptics.select();
                  router.push(`/reader/tajweed?chapter=${chapterId}` as never);
                }}
                style={({ pressed }) => [styles.target, pressed && styles.pressed]}
              >
                <View style={[styles.pill, { borderColor: `${gold}99` }]}>
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.pillText, { color: textColor ?? j.ink }]}>{copy.tajweedLegendTitle}</Text>
                </View>
              </Pressable>
            </View>
          )}
        </>
      )}
      {showBismillah && (
        <Text
          testID="study-strip-basmala"
          accessibilityLanguage="ar"
          accessible={basmala.label !== ''}
          accessibilityLabel={basmala.label}
          allowFontScaling={false}
          style={[
            styles.bismillah,
            { color: textColor ?? j.ink, fontFamily: basmala.fontFamily, fontSize: g.arabicFont, lineHeight: g.arabicLine },
          ]}
        >
          {basmala.text}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { paddingHorizontal: space.md },
  outer: { borderRadius: radius.control, borderWidth: 1.5, padding: space.hair },
  inner: { borderRadius: radius.control - 3, borderWidth: StyleSheet.hairlineWidth, paddingBottom: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: space.sm },
  sideEqual: { flexGrow: 1, flexShrink: 0, flexBasis: 0 },
  sideOwn: { flexGrow: 0, flexShrink: 0 },
  start: { alignItems: 'flex-start' },
  end: { alignItems: 'flex-end' },
  centred: { alignItems: 'center' },
  target: { minHeight: 44, justifyContent: 'center' },
  pill: {
    minHeight: 32,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  pillText: { fontFamily: font.uiSemiBold, fontSize: size.footnote },
  pressed: { opacity: 0.7 },
  // The SurahNames glyphs sit centred in a line box just over 1em tall (ascent 0.951, descent 0.072).
  name: { flexGrow: 1, flexShrink: 1, fontFamily: SURAH_NAME_FONT, fontSize: 32, lineHeight: 36, textAlign: 'center', includeFontPadding: false },
  nameLatin: { flexGrow: 1, flexShrink: 1, fontFamily: font.display, ...textScale.heading, textAlign: 'center' },
  info: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  facts: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, paddingHorizontal: space.lg },
  factsText: { flexShrink: 1, fontFamily: font.uiMedium, ...textScale.caption, textAlign: 'center' },
  bismillah: { textAlign: 'center', writingDirection: 'rtl', paddingTop: space.xs },
});
