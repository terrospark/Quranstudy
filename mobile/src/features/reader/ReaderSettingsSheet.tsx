import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import {
  readingStyleColors,
  readingStyleSwatchBackground,
  readingStyleSwatchText,
  TAFSIR_READING_STYLES,
} from '../../theme/readingStyles';
import { glowColourFor, readableOn, GLOW_HEX, verseHighlight } from './highlight';
import { glowInkBox, glowInkPad } from './glowText';
import { useMushafHighlights } from './mushafHighlights';
import { getMushafStyle } from './mushafStyles';
import { tajweedColour, type TajweedRule } from './tajweed';
import { READING_STYLE_COPY } from '../tafsir/TafsirText';
import { useTafsirReading } from '../../state/tafsirReading';
import { arabicFace, mushafFace, SCRIPTS } from './script';
import { uthmanicHafsText } from './MushafLines';
import {
  FONT_SCALE_MAX,
  FONT_SCALE_MIN,
  FONT_SCALE_STEP,
  TRANSLATION_SCALE_MAX,
  TRANSLATION_SCALE_MIN,
  TRANSLATION_SCALE_STEP,
  GLOW_COLOURS,
  hasCustomReaderVisualSettings,
  useReaderSettings,
  wordLineOf,
} from './readerSettings';
import { READER_TRANSLATIONS } from './translations';
import { sheet } from './sheetStyles';
import { SegmentedControl } from '../../ui/native/SegmentedControl';
import { hitSlopFor } from '../../ui/a11y';
import { Icon } from '../../ui/icons';
import { quranLtr } from '../../ui/quranDirection';

const HIGHLIGHTS = [
  { value: 'box', get label() { return copy.readerHighlightBox; } },
  { value: 'glow', get label() { return copy.readerHighlightGlow; } },
] as const;

const LAYOUTS = [
  { value: 'wordByWord', get label() { return copy.readerLayoutWordByWord; } },
  { value: 'mushaf', get label() { return copy.readerLayoutMushaf; } },
  { value: 'freeroam', get label() { return copy.readerLayoutFreeroam; } },
] as const;

const PREVIEW_WORDS: readonly {
  arabic: string;
  imlaei: string;
  indopak: string;
  gloss: string;
  tajweedSegments: readonly { text: string; rule?: TajweedRule }[];
}[] = [
  {
    arabic: 'نُورٌ',
    imlaei: 'نُورٌ',
    indopak: 'نُوۡرٌ',
    gloss: 'Light',
    tajweedSegments: [{ text: 'نُو' }, { text: 'رٌ', rule: 'ghunnah' }],
  },
  {
    arabic: 'عَلَىٰ',
    imlaei: 'عَلَى',
    indopak: 'عَلٰى',
    gloss: 'upon',
    tajweedSegments: [{ text: 'عَلَ' }, { text: 'ىٰ', rule: 'madda_normal' }],
  },
  {
    arabic: 'نُورٍ',
    imlaei: 'نُورٍ',
    indopak: 'نُوۡرٍ',
    gloss: 'light',
    tajweedSegments: [{ text: 'نُ' }, { text: 'و', rule: 'madda_permissible' }, { text: 'رٍ' }],
  },
];

export function ReaderSettingsSheet() {
  const j = useJariya();
  const settings = useReaderSettings();
  const {
    fontScale,
    translationScale,
    script,
    showTranslation,
    showWordMeanings,
    showTransliteration,
    dimWhilePlaying,
    setDimWhilePlaying,
    tajweed,
    readerStyle,
    translationId,
    keepScreenOn,
    followRecitation,
    layout,
    highlightStyle,
    glowColour,
    mushafStyle,
    setGlowColour,
    setFontScale,
    setTranslationScale,
    setScript,
    setShowTranslation,
    setWordLine,
    recallHide,
    setRecallHide,
    setTajweed,
    setReaderStyle,
    setTranslation,
    setKeepScreenOn,
    setFollowRecitation,
    setLayout,
    setHighlightStyle,
    resetVisualSettings,
  } = settings;

  const isCustomized = hasCustomReaderVisualSettings(settings);
  const activeMushafStyle = getMushafStyle(mushafStyle);
  const pageColors = readingStyleColors(readerStyle, j);
  // Freeroam is the same printed page, scrolled: it shares the Mushaf style, face and offline pack.
  const isMushafLayout = layout === 'mushaf' || layout === 'freeroam';
  const previewHl = verseHighlight(j, isMushafLayout ? 'classic' : readerStyle, highlightStyle, glowColour);
  const previewFace = isMushafLayout ? mushafFace(script) : arabicFace(script);
  const activeScriptLabel = SCRIPTS.find((s) => s.value === script)?.label ?? 'Uthmani';

  const stepper = (
    title: string,
    value: number,
    min: number,
    max: number,
    step: number,
    setter: (scale: number) => void,
    smallerLabel: string,
    largerLabel: string,
  ) => {
    const stepButton = (label: string, glyph: string, next: number, disabled: boolean) => (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => {
          void haptics.select();
          setter(next);
        }}
        style={[
          styles.stepButton,
          {
            borderColor: j.outline,
            backgroundColor: j.bg,
            opacity: disabled ? 0.38 : 1,
          },
        ]}
      >
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[sheet.buttonText, { color: j.ink }]}>
          {glyph}
        </Text>
      </Pressable>
    );
    const percent = Math.round(value * 100);
    const isDefault = percent === 100;
    return (
      <View style={styles.stepperBlock}>
        <View style={styles.stepperHeader}>
          <Text style={[styles.subLabel, { color: j.muted }]}>{title}</Text>
          {!isDefault && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Reset ${title.toLowerCase()} to 100%`}
              onPress={() => {
                void haptics.select();
                setter(1);
              }}
              hitSlop={8}
            >
              <Text style={[styles.resetInline, { color: j.goldText }]}>100%</Text>
            </Pressable>
          )}
        </View>
        <View style={styles.stepperRow}>
          {stepButton(smallerLabel, 'A−', Math.max(min, Math.round((value - step) * 100) / 100), value <= min)}
          <View style={[styles.percentPill, { backgroundColor: j.bg, borderColor: j.outline }]}>
            <Text style={[sheet.rowText, styles.percentText, { color: j.ink }]}>{`${percent}%`}</Text>
          </View>
          {stepButton(largerLabel, 'A+', Math.min(max, Math.round((value + step) * 100) / 100), value >= max)}
        </View>
      </View>
    );
  };

  const switchRow = (
    label: string,
    value: boolean,
    onValueChange: (next: boolean) => void,
    last = false,
  ) => (
    <View style={[sheet.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: j.glassEdge }]}>
      <Text style={[sheet.rowText, { color: j.ink }]}>{label}</Text>
      <Switch
        accessibilityRole="switch"
        accessibilityLabel={label}
        value={value}
        onValueChange={(next) => {
          void haptics.select();
          onValueChange(next);
        }}
        trackColor={{ true: j.accent, false: j.ringTrack }}
      />
    </View>
  );

  return (
    <ScrollView contentContainerStyle={sheet.body}>
      {/* Sheet Title & Quick Reset */}
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={[sheet.heading, { color: j.ink }]}>
          {copy.readerSettings}
        </Text>
        {isCustomized && (
          <Pressable
            testID="reader-settings-reset"
            accessibilityRole="button"
            accessibilityLabel="Reset reader settings"
            onPress={() => {
              void haptics.select();
              resetVisualSettings?.();
            }}
            hitSlop={8}
            style={[styles.resetPill, { borderColor: j.outline, backgroundColor: j.surface }]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.resetPillText, { color: j.soft }]}>
              Reset
            </Text>
          </Pressable>
        )}
      </View>

      {/* Live Interactive Preview Banner */}
      <View
        testID="reader-settings-preview"
        style={[
          styles.previewCard,
          isMushafLayout
            ? { backgroundColor: activeMushafStyle.page, borderColor: activeMushafStyle.bannerFrame }
            : { backgroundColor: readerStyle === 'classic' ? j.surface : pageColors.background, borderColor: j.outline },
        ]}
      >
        <View style={styles.previewBadgeRow}>
          <View
            style={[
              styles.previewModePill,
              {
                backgroundColor: isMushafLayout ? activeMushafStyle.bannerBand : j.goldFaint,
                borderColor: isMushafLayout ? activeMushafStyle.bannerFrame : 'transparent',
              },
            ]}
          >
            <Text
              style={[
                styles.previewModeText,
                { color: isMushafLayout ? activeMushafStyle.bannerNameInk : j.goldText },
              ]}
            >
              {isMushafLayout
                ? `${layout === 'freeroam' ? copy.readerLayoutFreeroam : copy.readerLayoutMushaf} · ${activeMushafStyle.name} · ${activeScriptLabel} · ${Math.round(fontScale * 100)}%`
                : `${copy.readerLayoutWordByWord} · ${READING_STYLE_COPY[readerStyle]} · ${activeScriptLabel} · ${Math.round(fontScale * 100)}%`}
            </Text>
          </View>
        </View>

        <View style={styles.previewWordsRow}>
          {PREVIEW_WORDS.map((w, idx) => {
            const isHighlighted = idx === 0;
            const inkColor = isMushafLayout
              ? activeMushafStyle.ink
              : readerStyle === 'classic'
                ? j.ink
                : pageColors.text;
            const wordBg = isHighlighted && highlightStyle === 'box' ? previewHl.word : 'transparent';
            const wordColor = isHighlighted && highlightStyle === 'glow' ? previewHl.glow.color : inkColor;
            const fontSize = Math.round(24 * previewFace.sizeFactor * Math.min(1.45, Math.max(0.75, fontScale)));
            const previewWord = script === 'indopak'
              ? w.indopak
              : script === 'imlaei'
                ? w.imlaei
                : previewFace.family === 'UthmanicHafs'
                  ? uthmanicHafsText(w.arabic)
                  : w.arabic;
            const showPreviewTajweed = tajweed && (script === 'uthmani' || script === 'naskh');
            const previewBg = isMushafLayout
              ? activeMushafStyle.page
              : readerStyle === 'classic'
                ? j.surface
                : pageColors.background;
            return (
              <View
                key={idx}
                style={[
                  styles.previewWordCell,
                  { backgroundColor: wordBg },
                ]}
              >
                <Text
                  style={[
                    styles.previewArabic,
                    {
                      fontFamily: previewFace.family,
                      fontSize,
                      lineHeight: Math.round(fontSize * Math.min(2.2, Math.max(1.55, previewFace.lineRatio))),
                      color: wordColor,
                    },
                    // Room for the halo on every glow word, so the lit one shows a soft edge, not a cut.
                    highlightStyle === 'glow' ? glowInkBox(glowInkPad(previewHl.glow)) : undefined,
                    isHighlighted && highlightStyle === 'glow' ? previewHl.glow : undefined,
                  ]}
                >
                  {showPreviewTajweed
                    ? w.tajweedSegments.map((seg, segIdx) => {
                        const segText = previewFace.family === 'UthmanicHafs'
                          ? uthmanicHafsText(seg.text)
                          : seg.text;
                        const segColor = seg.rule
                          ? tajweedColour(
                              seg.rule,
                              isMushafLayout ? 'classic' : readerStyle,
                              previewBg,
                              previewHl.glow.color,
                              isHighlighted ? 0.36 : 0.22,
                            )
                          : undefined;
                        return (
                          <Text key={segIdx} style={segColor ? { color: segColor } : undefined}>
                            {segText}
                          </Text>
                        );
                      })
                    : previewWord}
                </Text>
                {layout !== 'mushaf' && showWordMeanings && (
                  <Text
                    style={[
                      styles.previewGloss,
                      {
                        color: readerStyle === 'classic' ? j.soft : pageColors.text,
                        fontSize: Math.round(11.5 * Math.min(1.35, Math.max(0.85, translationScale))),
                      },
                    ]}
                  >
                    {w.gloss}
                  </Text>
                )}
              </View>
            );
          })}
          <View
            style={[
              styles.previewMedallion,
              {
                borderColor: isMushafLayout ? activeMushafStyle.medallion : previewHl.accent,
              },
            ]}
          >
            <Text
              style={{
                fontFamily: 'NotoKufiArabic-Regular',
                fontSize: 11,
                color: isMushafLayout ? activeMushafStyle.medallionInk : previewHl.accent,
              }}
            >
              ٣٥
            </Text>
          </View>
        </View>

        {showTranslation && (
          <Text
            style={[
              styles.previewTranslation,
              {
                color: isMushafLayout
                  ? activeMushafStyle.muted
                  : readerStyle === 'classic'
                    ? j.soft
                    : pageColors.text,
                fontSize: Math.round(13.5 * Math.min(1.45, Math.max(0.85, translationScale))),
                lineHeight: Math.round(19 * Math.min(1.45, Math.max(0.85, translationScale))),
              },
            ]}
          >
            Light upon light. Allah guides to His light whom He wills.
          </Text>
        )}
      </View>

      {/* Section 1: Reading Layout & Mushaf Options */}
      <Text style={[sheet.label, { color: j.muted }]}>{copy.readerSettingsReading}</Text>
      <View style={[styles.sectionCard, { backgroundColor: j.surface, borderColor: j.outline }]}>
        <SegmentedControl
          label={copy.readerLayout}
          options={LAYOUTS}
          value={layout}
          onChange={(next) => {
            void haptics.select();
            setLayout(next);
          }}
        />
        {isMushafLayout && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.readerMushafStyle}
            onPress={() => {
              void haptics.select();
              router.push('/mushaf-style');
            }}
            style={[
              sheet.row,
              styles.navRow,
              { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: j.glassEdge },
            ]}
          >
            <View
              accessibilityElementsHidden
              style={[
                styles.mushafSwatch,
                { backgroundColor: activeMushafStyle.page, borderColor: activeMushafStyle.bannerFrame },
              ]}
            >
              <View style={[styles.mushafSwatchDot, { backgroundColor: activeMushafStyle.medallion }]} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[sheet.buttonText, { color: j.ink }]}>
                {copy.readerMushafStyle}
              </Text>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: j.muted, fontFamily: font.ui, fontSize: 12 }}>
                {activeMushafStyle.name} · {copy.readerMushafStyleHint}
              </Text>
            </View>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: j.muted, fontSize: 22 }}>
              ›
            </Text>
          </Pressable>
        )}
        {isMushafLayout && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Offline Mushaf Pack"
            onPress={() => {
              void haptics.select();
              router.push('/offline-mushaf');
            }}
            style={[
              sheet.row,
              styles.navRow,
              { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: j.glassEdge },
            ]}
          >
            <View
              accessibilityElementsHidden
              style={[styles.iconBadge, { backgroundColor: j.goldFaint, borderColor: j.outline }]}
            >
              <Icon name="book" color={j.goldText} size={17} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[sheet.buttonText, { color: j.ink }]}>
                Offline Mushaf Pack
              </Text>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: j.muted, fontFamily: font.ui, fontSize: 12 }}>
                Download full Quran or by Juz for offline reading
              </Text>
            </View>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: j.muted, fontSize: 22 }}>
              ›
            </Text>
          </Pressable>
        )}
      </View>

      {/* Section 2: Appearance (Highlight & Page Style) */}
      <Text style={[sheet.label, { color: j.muted }]}>{copy.readerSettingsAppearance}</Text>
      <View style={[styles.sectionCard, { backgroundColor: j.surface, borderColor: j.outline }]}>
        <View>
          <SegmentedControl
            label={copy.readerWordHighlight}
            options={HIGHLIGHTS}
            value={highlightStyle}
            onChange={(next) => {
              void haptics.select();
              setHighlightStyle(next);
            }}
          />
          <Text style={{ color: j.muted, fontFamily: font.ui, fontSize: 13, marginTop: 6 }}>
            {copy.readerGlowHint}
          </Text>
        </View>
        <View style={{ paddingTop: 4 }}>
          <Text style={[styles.subLabel, { color: j.muted }]}>{copy.readerGlowColour}</Text>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={copy.readerGlowColour}
            style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 8 }}
          >
            {GLOW_COLOURS.map((choice) => {
              const selected = glowColour === choice;
              const swatchBg = isMushafLayout
                ? activeMushafStyle.page
                : readingStyleColors(readerStyle, j).background;
              const colour = isMushafLayout
                ? (choice === 'accent' ? activeMushafStyle.medallion : readableOn(GLOW_HEX[choice], swatchBg))
                : glowColourFor(j, readerStyle, choice);
              return (
                <Pressable
                  key={choice}
                  testID={`glow-colour-${choice}`}
                  accessibilityRole="radio"
                  accessibilityLabel={copy.readerGlowColours[choice]}
                  accessibilityState={{ selected }}
                  onPress={() => {
                    void haptics.select();
                    setGlowColour(choice);
                    if (choice !== 'accent') {
                      useMushafHighlights.getState().setColour(choice);
                    }
                  }}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: 2,
                    borderColor: selected ? j.ink : 'transparent',
                  }}
                >
                  <View
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 16,
                      backgroundColor: swatchBg,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderWidth: 1,
                      borderColor: j.outline,
                    }}
                  >
                    <Text
                      style={{
                        color: colour,
                        fontSize: 18,
                        lineHeight: 24,
                        textShadowColor: colour,
                        textShadowRadius: 6,
                      }}
                      accessibilityElementsHidden
                      importantForAccessibility="no"
                    >
                      ع
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
        <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: j.glassEdge, paddingTop: 12, gap: 10 }}>
          <Text style={[styles.subLabel, { color: j.muted }]}>{copy.readerPageStyle}</Text>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={copy.readerPageStyle}
            style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}
          >
            {TAFSIR_READING_STYLES.map((style) => {
              const selected = readerStyle === style;
              return (
                <Pressable
                  key={style}
                  accessibilityRole="radio"
                  accessibilityLabel={READING_STYLE_COPY[style]}
                  accessibilityState={{ selected }}
                  onPress={() => {
                    void haptics.select();
                    setReaderStyle(style);
                  }}
                  style={styles.pageStyleCol}
                >
                  <View
                    style={{
                      minWidth: 48,
                      width: '100%',
                      minHeight: 44,
                      borderRadius: 12,
                      borderWidth: selected ? 2 : 1,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: readingStyleSwatchBackground(style),
                      borderColor: selected ? j.goldText : j.outline,
                    }}
                  >
                    <Text
                      style={{
                        color: readingStyleSwatchText(style),
                        fontFamily:
                          style === 'easy' || style === 'highContrast' || style === 'night'
                            ? font.uiMedium
                            : font.reading,
                      }}
                    >
                      Aa
                    </Text>
                  </View>
                  <Text
                    accessibilityElementsHidden
                    numberOfLines={1}
                    style={[
                      styles.pageStyleCaption,
                      { color: selected ? j.ink : j.muted, fontFamily: selected ? font.uiSemiBold : font.ui },
                    ]}
                  >
                    {style === 'highContrast' ? 'Contrast' : READING_STYLE_COPY[style]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      {/* Section 3: Text & Script */}
      <Text style={[sheet.label, { color: j.muted }]}>{copy.readerSettingsText}</Text>
      <View style={[styles.sectionCard, { backgroundColor: j.surface, borderColor: j.outline }]}>
        {stepper(
          copy.readerTextSize,
          fontScale,
          FONT_SCALE_MIN,
          FONT_SCALE_MAX,
          FONT_SCALE_STEP,
          setFontScale,
          copy.readerSmallerText,
          copy.readerLargerText,
        )}
        <View style={[styles.divider, { backgroundColor: j.glassEdge }]} />
        {stepper(
          copy.readerTranslationSize,
          translationScale,
          TRANSLATION_SCALE_MIN,
          TRANSLATION_SCALE_MAX,
          TRANSLATION_SCALE_STEP,
          (next) => {
            setTranslationScale(next);
            useTafsirReading.getState().setSize(next);
          },
          copy.readerSmallerTranslation,
          copy.readerLargerTranslation,
        )}
        <View style={[styles.divider, { backgroundColor: j.glassEdge }]} />
        {switchRow(copy.showTranslation, showTranslation, setShowTranslation)}
        <View style={[sheet.row, styles.wordLineRow, { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: j.glassEdge }]}>
          <SegmentedControl
            label={copy.wordLine}
            options={[
              { value: 'meaning', label: copy.wordLineMeaning },
              { value: 'translit', label: copy.wordLineTranslit },
              { value: 'arabic', label: copy.wordLineArabic },
            ]}
            value={wordLineOf({ showWordMeanings, showTransliteration })}
            onChange={setWordLine}
          />
        </View>
        <View style={[sheet.row, styles.wordLineRow, { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: j.glassEdge }]}>
          <SegmentedControl
            label={copy.recallHides}
            options={[
              { value: 'meaning', label: copy.wordLineMeaning },
              { value: 'arabic', label: copy.recallHideArabic },
            ]}
            value={recallHide}
            onChange={setRecallHide}
          />
        </View>
        {switchRow(copy.dimWhilePlaying, dimWhilePlaying, setDimWhilePlaying, true)}
      </View>

      {/* Script Selection */}
      <Text style={[sheet.label, { color: j.muted }]}>{copy.readerScript}</Text>
      {isMushafLayout && (
        <Text style={{ color: j.muted, fontFamily: font.ui, fontSize: 13, marginTop: -8, marginBottom: 4 }}>
          {copy.readerMushafScriptNote}
        </Text>
      )}
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={copy.readerScript}
        style={{ gap: 8 }}
      >
        {SCRIPTS.map((choice) => {
          const selected = script === choice.value;
          const face = arabicFace(choice.value);
          return (
            <Pressable
              key={choice.value}
              testID={`script-option-${choice.value}`}
              accessibilityRole="radio"
              accessibilityLabel={`${choice.label}. ${choice.description}`}
              accessibilityState={{ selected }}
              onPress={() => {
                void haptics.select();
                setScript(choice.value);
              }}
              style={[
                sheet.translationRow,
                {
                  minHeight: 72,
                  borderRadius: 14,
                  borderWidth: selected ? 1.5 : 1,
                  borderColor: selected ? j.goldText : j.outline,
                  backgroundColor: selected ? j.goldFaint : j.surface,
                  paddingHorizontal: 14,
                },
              ]}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[sheet.rowText, { color: j.ink, fontFamily: selected ? font.uiSemiBold : font.ui }]}>
                  {choice.label}
                </Text>
                <Text style={{ color: j.muted, fontFamily: font.ui, fontSize: 12 }}>{choice.description}</Text>
              </View>
              <Text
                accessibilityElementsHidden
                style={{
                  color: j.ink,
                  fontFamily: face.family,
                  fontSize: 21 * face.sizeFactor,
                  lineHeight: (32 * face.lineRatio) / 2.1,
                }}
              >
                {choice.preview}
              </Text>
              <Text accessibilityElementsHidden style={[sheet.translationCheck, { color: j.goldText }]}>
                {selected ? '✓' : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Section 4: Recitation, Tajweed & Translation */}
      <Text style={[sheet.label, { color: j.muted }]}>{copy.readerSettingsRecitation}</Text>
      <View style={[styles.sectionCard, { backgroundColor: j.surface, borderColor: j.outline }]}>
        <View style={sheet.row}>
          <Text style={[sheet.rowText, { color: j.ink }]}>{copy.readerTajweed}</Text>
          <Switch
            testID="tajweed-switch"
            accessibilityRole="switch"
            accessibilityLabel={copy.readerTajweed}
            accessibilityState={{ disabled: script === 'imlaei' || script === 'indopak' }}
            disabled={script === 'imlaei' || script === 'indopak'}
            value={tajweed}
            onValueChange={(next) => {
              void haptics.select();
              setTajweed(next);
            }}
            trackColor={{ true: j.accent, false: j.ringTrack }}
          />
        </View>
        {(script === 'imlaei' || script === 'indopak') && (
          <Text style={{ color: j.muted, fontFamily: font.ui, fontSize: 13 }}>{copy.readerTajweedScriptNote}</Text>
        )}
        <Pressable
          accessibilityRole="link"
          onPress={() => {
            void haptics.select();
            router.push('/reader/tajweed' as never);
          }}
          hitSlop={hitSlopFor({ width: 44, height: 18 })}
          style={styles.legendLink}
        >
          <Text style={{ color: j.goldText, fontFamily: font.uiMedium, fontSize: 14 }}>
            {copy.readerTajweedLegendLink}
          </Text>
          <Text accessibilityElementsHidden style={{ color: j.goldText, fontSize: 16 }}>
            ›
          </Text>
        </Pressable>
        <View style={[styles.divider, { backgroundColor: j.glassEdge }]} />
        {isMushafLayout && (
          <>
            {switchRow(copy.followRecitation, followRecitation, setFollowRecitation)}
            <Text style={[styles.switchHint, { color: j.soft }]}>{copy.followRecitationHint}</Text>
          </>
        )}
        {switchRow(copy.readerKeepScreenOn, keepScreenOn, setKeepScreenOn, true)}
      </View>

      {/* Translation Language Choice */}
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={copy.readerTranslation}
        style={[styles.sectionCard, { backgroundColor: j.surface, borderColor: j.outline }]}
      >
        <Text style={[sheet.label, { color: j.muted }]}>{copy.readerTranslation}</Text>
        <Text style={[sheet.translationGroup, { color: j.muted }]}>{copy.readerEnglishTranslations}</Text>
        {READER_TRANSLATIONS.filter((translation) => translation.language === 'en').map((translation) => (
          <TranslationRow
            key={translation.id}
            id={translation.id}
            name={translation.name}
            selected={translationId === translation.id}
            onSelect={(id) => {
              void haptics.select();
              setTranslation(id);
            }}
          />
        ))}
        <View style={[styles.divider, { backgroundColor: j.glassEdge, marginVertical: 4 }]} />
        <Text style={[sheet.translationGroup, { color: j.muted }]}>{copy.readerHausaTranslations}</Text>
        {READER_TRANSLATIONS.filter((translation) => translation.language === 'ha').map((translation) => (
          <TranslationRow
            key={translation.id}
            id={translation.id}
            name={translation.name}
            selected={translationId === translation.id}
            onSelect={(id) => {
              void haptics.select();
              setTranslation(id);
            }}
          />
        ))}
      </View>
    </ScrollView>
  );
}

function TranslationRow({
  id,
  name,
  selected,
  onSelect,
}: {
  id: number;
  name: string;
  selected: boolean;
  onSelect: (id: number) => void;
}) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={name}
      accessibilityState={{ selected }}
      onPress={() => onSelect(id)}
      style={[
        sheet.translationRow,
        styles.translationItem,
        selected && { backgroundColor: j.goldFaint },
      ]}
    >
      <Text style={[sheet.rowText, { color: j.ink, fontFamily: selected ? font.uiMedium : font.ui }]}>
        {name}
      </Text>
      <Text accessibilityElementsHidden style={[sheet.translationCheck, { color: j.goldText }]}>
        {selected ? '✓' : ''}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wordLineRow: { flexDirection: 'column', alignItems: 'stretch', paddingVertical: 10 },
  switchHint: { fontFamily: font.ui, fontSize: 13, lineHeight: 18, marginTop: -4, marginBottom: 8 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  resetPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  resetPillText: {
    fontFamily: font.uiMedium,
    fontSize: 13,
  },
  previewCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  previewBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  previewModePill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  previewModeText: {
    fontFamily: font.uiMedium,
    fontSize: 11.5,
  },
  previewWordsRow: {
    ...quranLtr,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 10,
    paddingVertical: 4,
  },
  previewWordCell: {
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  previewArabic: {
    writingDirection: 'rtl',
    textAlign: 'center',
  },
  previewGloss: {
    fontFamily: font.ui,
    fontSize: 11,
    marginTop: 2,
  },
  previewMedallion: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewTranslation: {
    fontFamily: font.ui,
    textAlign: 'center',
    lineHeight: 20,
  },
  sectionCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  subLabel: {
    fontFamily: font.uiMedium,
    fontSize: 12,
    letterSpacing: 0.4,
  },
  stepperBlock: {
    gap: 6,
  },
  stepperHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  resetInline: {
    fontFamily: font.uiMedium,
    fontSize: 12,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepButton: {
    minWidth: 48,
    minHeight: 48,
    paddingHorizontal: 4,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  percentPill: {
    flex: 1,
    minHeight: 44,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  percentText: {
    textAlign: 'center',
    flex: 0,
    fontFamily: font.uiSemiBold,
  },
  navRow: {
    justifyContent: 'space-between',
    minHeight: 54,
    paddingTop: 10,
  },
  mushafSwatch: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mushafSwatchDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  iconBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageStyleCol: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  pageStyleCaption: {
    fontSize: 11,
    textAlign: 'center',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  legendLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
  },
  translationItem: {
    paddingHorizontal: 10,
    borderRadius: 10,
  },
});
