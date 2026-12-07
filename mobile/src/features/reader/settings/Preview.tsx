import { StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { useJariya } from '../../../theme/theme';
import { type as font } from '../../../theme/type';
import { readingStyleColors } from '../../../theme/readingStyles';
import { quranLtr } from '../../../ui/quranDirection';
import { verseHighlight } from '../highlight';
import { glowInkBox, glowInkPad } from '../glowText';
import { useMushafStyle } from '../mushafStyles';
import { tajweedColour, type TajweedRule } from '../tajweed';
import { arabicFace, mushafFace } from '../script';
import { uthmanicHafsText } from '../MushafLines';
import { useReaderSettings } from '../readerSettings';
import { settingsText } from '../text/settings';

const PREVIEW_WORDS: readonly {
  arabic: string;
  imlaei: string;
  indopak: string;
  tajweedSegments: readonly { text: string; rule?: TajweedRule }[];
}[] = [
  {
    arabic: 'نُورٌ',
    imlaei: 'نُورٌ',
    indopak: 'نُوۡرٌ',
    tajweedSegments: [{ text: 'نُو' }, { text: 'رٌ', rule: 'ghunnah' }],
  },
  {
    arabic: 'عَلَىٰ',
    imlaei: 'عَلَى',
    indopak: 'عَلٰى',
    tajweedSegments: [{ text: 'عَلَ' }, { text: 'ىٰ', rule: 'madda_normal' }],
  },
  {
    arabic: 'نُورٍ',
    imlaei: 'نُورٍ',
    indopak: 'نُوۡرٍ',
    tajweedSegments: [{ text: 'نُ' }, { text: 'و', rule: 'madda_permissible' }, { text: 'رٍ' }],
  },
];

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** A sample ayah drawn with the current settings, so each change shows before the sheet closes. */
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
  } = useReaderSettings();

  const paper = useMushafStyle(mushafStyle);
  const pageColors = readingStyleColors(readerStyle, j);
  const isMushaf = layout === 'mushaf';
  const hl = verseHighlight(j, isMushaf ? 'classic' : readerStyle, highlightStyle, glowColour);
  const face = isMushaf ? mushafFace(script) : arabicFace(script);
  const background = isMushaf ? paper.page : readerStyle === 'classic' ? j.surface : pageColors.background;
  const ink = isMushaf ? paper.ink : readerStyle === 'classic' ? j.ink : pageColors.text;
  const quiet = isMushaf ? paper.muted : readerStyle === 'classic' ? j.soft : pageColors.text;
  const showTajweed = tajweed && (script === 'uthmani' || script === 'naskh');
  const fontSize = Math.round(24 * face.sizeFactor * clamp(fontScale, 0.75, 1.45));
  const meaningScale = clamp(translationScale, 0.85, 1.45);

  return (
    <View
      testID="reader-settings-preview"
      style={[styles.card, { backgroundColor: background, borderColor: isMushaf ? paper.bannerFrame : j.outline }]}
    >
      <Text style={[styles.caption, { color: quiet }]}>
        {`${settingsText.preview} · ${settingsText.previewRef}`}
      </Text>

      <View style={styles.words}>
        {PREVIEW_WORDS.map((w, idx) => {
          const lit = idx === 0;
          const word =
            script === 'indopak'
              ? w.indopak
              : script === 'imlaei'
                ? w.imlaei
                : face.family === 'UthmanicHafs'
                  ? uthmanicHafsText(w.arabic)
                  : w.arabic;
          return (
            <View
              key={idx}
              style={[styles.wordCell, { backgroundColor: lit && highlightStyle === 'box' ? hl.word : 'transparent' }]}
            >
              <Text
                style={[
                  styles.arabic,
                  {
                    fontFamily: face.family,
                    fontSize,
                    lineHeight: Math.round(fontSize * clamp(face.lineRatio, 1.55, 2.2)),
                    color: lit && highlightStyle === 'glow' ? hl.glow.color : ink,
                  },
                  // Room for the halo on every glow word, so the lit one shows a soft edge, not a cut.
                  highlightStyle === 'glow' ? glowInkBox(glowInkPad(hl.glow)) : undefined,
                  lit && highlightStyle === 'glow' ? hl.glow : undefined,
                ]}
              >
                {showTajweed
                  ? w.tajweedSegments.map((seg, segIdx) => {
                      const colour = seg.rule
                        ? tajweedColour(
                            seg.rule,
                            isMushaf ? 'classic' : readerStyle,
                            background,
                            hl.glow.color,
                            lit ? 0.36 : 0.22,
                          )
                        : undefined;
                      return (
                        <Text key={segIdx} style={colour ? { color: colour } : undefined}>
                          {face.family === 'UthmanicHafs' ? uthmanicHafsText(seg.text) : seg.text}
                        </Text>
                      );
                    })
                  : word}
              </Text>
              {!isMushaf && showWordMeanings && (
                <Text style={[styles.gloss, { color: quiet, fontSize: Math.round(11.5 * Math.min(1.35, meaningScale)) }]}>
                  {settingsText.previewGlosses[idx]}
                </Text>
              )}
            </View>
          );
        })}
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
          style={[
            styles.translation,
            { color: quiet, fontSize: Math.round(13.5 * meaningScale), lineHeight: Math.round(19 * meaningScale) },
          ]}
        >
          {settingsText.previewTranslation}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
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
    gap: 10,
    paddingVertical: 2,
  },
  wordCell: { alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10 },
  arabic: { writingDirection: 'rtl', textAlign: 'center' },
  gloss: { fontFamily: font.ui, marginTop: 2 },
  medallion: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  translation: { fontFamily: font.ui, textAlign: 'center' },
});
