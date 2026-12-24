import { StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { useVerseByKey } from '../../../api/queries';
import { useJariya } from '../../../theme/theme';
import { type as font } from '../../../theme/type';
import { readingStyleColors } from '../../../theme/readingStyles';
import { quranLtr } from '../../../ui/quranDirection';
import { MushafFaceGroup, ROW_HOLD_MS } from '../MushafFace';
import { MushafWordText } from '../../teacher/MushafAyah';
import { verseHighlight } from '../highlight';
import { glowInkBox, glowInkPad } from '../glowText';
import { useMushafStyle } from '../mushafStyles';
import { parseTajweed, tajweedColour } from '../tajweed';
import { arabicFace, mushafFace, wordText } from '../script';
import { formatScriptText } from '../MushafLines';
import { useReaderSettings } from '../readerSettings';
import { translationForDisplay } from '../VerseTile';
import { settingsText } from '../text/settings';

/** Where "light upon light" stands in the ayah the preview names. */
const PREVIEW_POSITIONS: readonly number[] = [33, 34, 35];

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/**
 * A few words of an ayah drawn with the current settings, so each change shows before the sheet
 * closes. The words, their meanings and the translation (its first lines) are the ayah as fetched;
 * until it arrives their lines stay empty.
 */
export function SettingsPreview() {
  const j = useJariya();
  const {
    fontScale,
    translationScale,
    script,
    showTranslation,
    showWordMeanings,
    tajweed,
    readerStyle,
    layout,
    highlightStyle,
    glowColour,
    mushafStyle,
    mushafGlyphs,
    translationId,
  } = useReaderSettings();
  const verse = useVerseByKey(settingsText.previewRef, translationId);
  const words = verse.data?.words.filter((w) => PREVIEW_POSITIONS.includes(w.position)) ?? [];

  const paper = useMushafStyle(mushafStyle);
  const pageColors = readingStyleColors(readerStyle, j);
  const isMushaf = layout === 'mushaf';
  const hl = verseHighlight(j, isMushaf ? 'classic' : readerStyle, highlightStyle, glowColour);
  const face = isMushaf ? mushafFace(script) : arabicFace(script);
  const background = isMushaf ? paper.page : readerStyle === 'classic' ? j.surface : pageColors.background;
  const ink = isMushaf ? paper.ink : readerStyle === 'classic' ? j.ink : pageColors.text;
  const quiet = isMushaf ? paper.muted : readerStyle === 'classic' ? j.soft : pageColors.text;
  const showTajweed = tajweed && (script === 'uthmani' || script === 'naskh');
  const fontSize = Math.round(21 * face.sizeFactor * clamp(fontScale, 0.75, 1.45));
  const line = clamp(face.lineRatio, 1.55, 2.2);
  // The printed glyph has one colour, so Tajweed colours keep the text face, as in the reader.
  const printed = script === 'uthmani' && !showTajweed && (isMushaf || mushafGlyphs);
  const meaningScale = clamp(translationScale, 0.85, 1.45);

  return (
    <View
      testID="reader-settings-preview"
      style={[styles.card, { backgroundColor: background, borderColor: isMushaf ? paper.bannerFrame : j.outline }]}
    >
      <Text style={[styles.caption, { color: quiet }]}>
        {`${settingsText.preview} · ${settingsText.previewRef}`}
      </Text>

      <View style={[styles.words, { minHeight: Math.round(fontSize * line) }]}>
        <MushafFaceGroup words={words} enabled={printed} wait={ROW_HOLD_MS}>
        {words.map((w, idx) => {
          const lit = idx === 0;
          const color = lit && highlightStyle === 'glow' ? hl.glow.color : ink;
          const halo = [
            // Room for the halo on every glow word, so the lit one shows a soft edge, not a cut.
            highlightStyle === 'glow' ? glowInkBox(glowInkPad(hl.glow)) : undefined,
            lit && highlightStyle === 'glow' ? hl.glow : undefined,
          ];
          const segments = showTajweed && w.textTajweed ? parseTajweed(w.textTajweed) : null;
          return (
            <View
              key={w.position}
              style={[styles.wordCell, { backgroundColor: lit && highlightStyle === 'box' ? hl.word : 'transparent' }]}
            >
              {printed ? (
                <MushafWordText word={w} size={fontSize} line={line} color={color} style={halo} />
              ) : (
                <Text
                  accessibilityLanguage="ar"
                  style={[styles.arabic, { fontFamily: face.family, fontSize, lineHeight: Math.round(fontSize * line), color }, halo]}
                >
                  {segments
                    ? segments.map((seg, segIdx) => {
                        const colour = seg.rule
                          ? tajweedColour(seg.rule, isMushaf ? 'classic' : readerStyle, background, hl.glow.color, lit ? 0.36 : 0.22)
                          : undefined;
                        return (
                          <Text key={segIdx} style={colour ? { color: colour } : undefined}>
                            {formatScriptText(seg.text, face.family)}
                          </Text>
                        );
                      })
                    : formatScriptText(wordText(w, script), face.family)}
                </Text>
              )}
              {!isMushaf && showWordMeanings && (
                <Text style={[styles.gloss, { color: quiet, fontSize: Math.round(11.5 * Math.min(1.35, meaningScale)) }]}>
                  {w.translation?.text}
                </Text>
              )}
            </View>
          );
        })}
        </MushafFaceGroup>
        <View style={[styles.medallion, { borderColor: isMushaf ? paper.medallion : hl.accent }]}>
          <Text
            style={{
              fontFamily: 'NotoKufiArabic-Regular',
              fontSize: 11,
              color: isMushaf ? paper.medallionInk : hl.accent,
            }}
          >
            ٣٥
          </Text>
        </View>
      </View>

      {showTranslation && (
        <Text
          testID="reader-settings-preview-translation"
          numberOfLines={2}
          style={[
            styles.translation,
            {
              color: quiet,
              fontSize: Math.round(13 * meaningScale),
              lineHeight: Math.round(17 * meaningScale),
              minHeight: 2 * Math.round(17 * meaningScale),
            },
          ]}
        >
          {translationForDisplay(verse.data?.translations?.[0]?.text ?? '')}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8, gap: 4 },
  caption: {
    fontFamily: font.uiSemiBold,
    fontSize: 11,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  words: {
    ...quranLtr,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 6,
    paddingVertical: 0,
  },
  wordCell: { alignItems: 'center', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 10 },
  arabic: { writingDirection: 'rtl', textAlign: 'center' },
  gloss: { fontFamily: font.ui, marginTop: 2 },
  medallion: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  translation: { fontFamily: font.ui, textAlign: 'center' },
});
