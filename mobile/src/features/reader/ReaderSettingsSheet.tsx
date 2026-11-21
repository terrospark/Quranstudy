import { router } from 'expo-router';
import { Pressable, ScrollView, Switch, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { readingStyleColors, readingStyleSwatchBackground, readingStyleSwatchText, TAFSIR_READING_STYLES } from '../../theme/readingStyles';
import { glowColourFor } from './highlight';
import { getMushafStyle } from './mushafStyles';
import { READING_STYLE_COPY } from '../tafsir/TafsirText';
import { arabicFace, SCRIPTS } from './script';
import {
  FONT_SCALE_MAX,
  FONT_SCALE_MIN,
  FONT_SCALE_STEP,
  TRANSLATION_SCALE_MAX,
  TRANSLATION_SCALE_MIN,
  TRANSLATION_SCALE_STEP,
  GLOW_COLOURS,
  useReaderSettings,
} from './readerSettings';
import { READER_TRANSLATIONS } from './translations';
import { sheet } from './sheetStyles';
import { SegmentedControl } from '../../ui/native/SegmentedControl';
import { hitSlopFor } from '../../ui/a11y';

const HIGHLIGHTS = [
  { value: 'box', label: copy.readerHighlightBox },
  { value: 'glow', label: copy.readerHighlightGlow },
] as const;

const LAYOUTS = [
  { value: 'wordByWord', label: copy.readerLayoutWordByWord },
  { value: 'mushaf', label: copy.readerLayoutMushaf },
] as const;

export function ReaderSettingsSheet() {
  const j = useJariya();
  const {
    fontScale,
    translationScale,
    script,
    showTranslation,
    showWordMeanings,
    tajweed,
    readerStyle,
    translationId,
    keepScreenOn,
    layout,
    highlightStyle,
    glowColour,
    mushafStyle,
    setGlowColour,
    setFontScale,
    setTranslationScale,
    setScript,
    setShowTranslation,
    setShowWordMeanings,
    setTajweed,
    setReaderStyle,
    setTranslation,
    setKeepScreenOn,
    setLayout,
    setHighlightStyle,
  } = useReaderSettings();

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
        onPress={() => setter(next)}
        style={{ minWidth: 48, minHeight: 48, paddingHorizontal: 4, borderRadius: 24, borderWidth: 1, borderColor: j.outline, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1 }}
      >
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[sheet.buttonText, { color: j.ink }]}>{glyph}</Text>
      </Pressable>
    );
    return (
      <>
        <Text style={[sheet.label, { color: j.muted }]}>{title}</Text>
        <View style={sheet.row}>
          {stepButton(smallerLabel, 'A−', Math.max(min, Math.round((value - step) * 100) / 100), value <= min)}
          <Text style={[sheet.rowText, { color: j.ink, textAlign: 'center' }]}>{`${Math.round(value * 100)}%`}</Text>
          {stepButton(largerLabel, 'A+', Math.min(max, Math.round((value + step) * 100) / 100), value >= max)}
        </View>
      </>
    );
  };

  const switchRow = (label: string, value: boolean, onValueChange: (next: boolean) => void) => (
    <View style={sheet.row}>
      <Text style={[sheet.rowText, { color: j.ink }]}>{label}</Text>
      <Switch
        accessibilityRole="switch"
        accessibilityLabel={label}
        value={value}
        onValueChange={onValueChange}
        trackColor={{ true: j.accent, false: j.ringTrack }}
      />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: j.page }}>
      <ScrollView contentContainerStyle={sheet.body}>
        <View style={sheet.sheetHeader}>
          <Text accessibilityRole="header" style={[sheet.sheetTitle, { color: j.ink }]}>
            Reader Settings
          </Text>
        </View>
      <Text style={[sheet.label, { color: j.muted }]}>{copy.readerSettingsReading}</Text>
      <SegmentedControl label={copy.readerLayout} options={LAYOUTS} value={layout} onChange={setLayout} />
      {layout === 'mushaf' && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.readerMushafStyle}
          onPress={() => router.push('/mushaf-style')}
          style={[sheet.row, { justifyContent: 'space-between', minHeight: 48 }]}
        >
          <View>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[sheet.buttonText, { color: j.ink }]}>{copy.readerMushafStyle}</Text>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: j.muted, fontFamily: font.ui, fontSize: 12 }}>
              {getMushafStyle(mushafStyle).name} · {copy.readerMushafStyleHint}
            </Text>
          </View>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: j.muted, fontSize: 22 }}>›</Text>
        </Pressable>
      )}
      {layout === 'mushaf' && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Offline Mushaf Pack"
          onPress={() => router.push('/offline-mushaf')}
          style={[sheet.row, { justifyContent: 'space-between', minHeight: 48 }]}
        >
          <View>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[sheet.buttonText, { color: j.ink }]}>Offline Mushaf Pack</Text>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: j.muted, fontFamily: font.ui, fontSize: 12 }}>
              Download full Quran or by Juz for offline reading
            </Text>
          </View>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: j.muted, fontSize: 22 }}>›</Text>
        </Pressable>
      )}
      <Text style={[sheet.label, { color: j.muted }]}>{copy.readerSettingsAppearance}</Text>
      <View>
        <SegmentedControl label={copy.readerWordHighlight} options={HIGHLIGHTS} value={highlightStyle} onChange={setHighlightStyle} />
        <Text style={{ color: j.muted, fontFamily: font.ui, fontSize: 13, marginTop: 6 }}>{copy.readerGlowHint}</Text>
      </View>
      {highlightStyle === 'glow' && (
        <View>
          <Text style={[sheet.label, { color: j.muted }]}>{copy.readerGlowColour}</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel={copy.readerGlowColour} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 8 }}>
            {GLOW_COLOURS.map((choice) => {
              const selected = glowColour === choice;
              const colour = glowColourFor(j, readerStyle, choice);
              return (
                <Pressable
                  key={choice}
                  testID={`glow-colour-${choice}`}
                  accessibilityRole="radio"
                  accessibilityLabel={copy.readerGlowColours[choice]}
                  accessibilityState={{ selected }}
                  onPress={() => setGlowColour(choice)}
                  style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: selected ? j.ink : 'transparent' }}
                >
                  <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: readingStyleColors(readerStyle, j).background, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: j.outline }}>
                    <Text style={{ color: colour, fontSize: 18, lineHeight: 24, textShadowColor: colour, textShadowRadius: 6 }} accessibilityElementsHidden importantForAccessibility="no">ع</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
      <Text style={[sheet.label, { color: j.muted }]}>{copy.readerSettingsText}</Text>
      {stepper(copy.readerTextSize, fontScale, FONT_SCALE_MIN, FONT_SCALE_MAX, FONT_SCALE_STEP, setFontScale, copy.readerSmallerText, copy.readerLargerText)}
      {stepper(copy.readerTranslationSize, translationScale, TRANSLATION_SCALE_MIN, TRANSLATION_SCALE_MAX, TRANSLATION_SCALE_STEP, setTranslationScale, copy.readerSmallerTranslation, copy.readerLargerTranslation)}
      <Text style={[sheet.label, { color: j.muted }]}>{copy.readerScript}</Text>
      {layout === 'mushaf' && (
        <Text style={{ color: j.muted, fontFamily: font.ui, fontSize: 13, marginTop: -8, marginBottom: 4 }}>{copy.readerMushafScriptNote}</Text>
      )}
      <View accessibilityRole="radiogroup" accessibilityLabel={copy.readerScript}>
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
              onPress={() => setScript(choice.value)}
              style={[
                sheet.translationRow,
                { minHeight: 72, borderRadius: 12, borderWidth: 1, borderColor: selected ? j.goldText : j.outline, paddingHorizontal: 12 },
              ]}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[sheet.rowText, { color: j.ink }]}>{choice.label}</Text>
                <Text style={{ color: j.muted, fontFamily: font.ui, fontSize: 12 }}>{choice.description}</Text>
              </View>
              <Text
                accessibilityElementsHidden
                style={{ color: j.ink, fontFamily: face.family, fontSize: 21 * face.sizeFactor, lineHeight: 32 * face.lineRatio / 2.1 }}
              >
                {choice.preview}
              </Text>
              <Text accessibilityElementsHidden style={[sheet.translationCheck, { color: j.goldText }]}>{selected ? '✓' : ''}</Text>
            </Pressable>
          );
        })}
      </View>
      <View>
        <Text style={[sheet.label, { color: j.muted }]}>{copy.readerPageStyle}</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel={copy.readerPageStyle} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          {TAFSIR_READING_STYLES.map((style) => (
            <Pressable
              key={style}
              accessibilityRole="radio"
              accessibilityLabel={READING_STYLE_COPY[style]}
              accessibilityState={{ selected: readerStyle === style }}
              onPress={() => setReaderStyle(style)}
              style={{
                minWidth: 48,
                minHeight: 44,
                borderRadius: 12,
                borderWidth: 2,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: readingStyleSwatchBackground(style),
                borderColor: readerStyle === style ? j.goldText : j.outline,
              }}
            >
              <Text style={{ color: readingStyleSwatchText(style), fontFamily: style === 'easy' || style === 'highContrast' || style === 'night' ? font.uiMedium : font.reading }}>Aa</Text>
            </Pressable>
          ))}
        </View>
      </View>
      {switchRow(copy.showTranslation, showTranslation, setShowTranslation)}
      {switchRow(copy.readerWordMeanings, showWordMeanings, setShowWordMeanings)}
      <Text style={[sheet.label, { color: j.muted }]}>{copy.readerSettingsRecitation}</Text>
      <View>
        <View style={sheet.row}>
          <Text style={[sheet.rowText, { color: j.ink }]}>{copy.readerTajweed}</Text>
          <Switch
            testID="tajweed-switch"
            accessibilityRole="switch"
            accessibilityLabel={copy.readerTajweed}
            accessibilityState={{ disabled: script === 'imlaei' || script === 'indopak' }}
            disabled={script === 'imlaei' || script === 'indopak'}
            value={tajweed}
            onValueChange={setTajweed}
            trackColor={{ true: j.accent, false: j.ringTrack }}
          />
        </View>
        {(script === 'imlaei' || script === 'indopak') && (
          <Text style={{ color: j.muted, fontFamily: font.ui, fontSize: 13 }}>{copy.readerTajweedScriptNote}</Text>
        )}
        <Pressable accessibilityRole="link" onPress={() => router.push('/reader/tajweed' as never)} hitSlop={hitSlopFor({ width: 44, height: 18 })}>
          <Text style={{ color: j.goldText, fontFamily: font.ui, fontSize: 14 }}>{copy.readerTajweedLegendLink}</Text>
        </Pressable>
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel={copy.readerTranslation}>
        <Text style={[sheet.label, { color: j.muted }]}>{copy.readerTranslation}</Text>
        <Text style={[sheet.translationGroup, { color: j.muted }]}>{copy.readerEnglishTranslations}</Text>
        {READER_TRANSLATIONS.filter((translation) => translation.language === 'en').map((translation) => (
          <TranslationRow key={translation.id} id={translation.id} name={translation.name} selected={translationId === translation.id} onSelect={setTranslation} />
        ))}
        <Text style={[sheet.translationGroup, { color: j.muted }]}>{copy.readerHausaTranslations}</Text>
        {READER_TRANSLATIONS.filter((translation) => translation.language === 'ha').map((translation) => (
          <TranslationRow key={translation.id} id={translation.id} name={translation.name} selected={translationId === translation.id} onSelect={setTranslation} />
        ))}
      </View>
      {switchRow(copy.readerKeepScreenOn, keepScreenOn, setKeepScreenOn)}
      </ScrollView>

      <View style={[sheet.primaryActionContainer, { borderTopColor: j.hairline }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Done"
          onPress={() => router.back()}
          style={[sheet.primaryButton, { backgroundColor: j.madinah }]}
        >
          <Text style={[sheet.primaryButtonText, { color: j.buttonInk }]}>
            Done
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function TranslationRow({ id, name, selected, onSelect }: { id: number; name: string; selected: boolean; onSelect: (id: number) => void }) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={name}
      accessibilityState={{ selected }}
      onPress={() => onSelect(id)}
      style={sheet.translationRow}
    >
      <Text style={[sheet.rowText, { color: j.ink }]}>{name}</Text>
      <Text accessibilityElementsHidden style={[sheet.translationCheck, { color: j.goldText }]}>{selected ? '✓' : ''}</Text>
    </Pressable>
  );
}
