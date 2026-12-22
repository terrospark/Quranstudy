import { useState } from 'react';
import { router } from '../../navigation/router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { readerWords } from './text/readerWords';
import { haptics } from '../../haptics';
import { quranLtr } from '../../ui/quranDirection';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import {
  readingStyleColors,
  readingStyleSwatchBackground,
  readingStyleSwatchText,
  TAFSIR_READING_STYLES,
} from '../../theme/readingStyles';
import { useActiveLearnerId, useReciters } from '../../api/queries';
import { usePlayback } from '../../state/playback';
import { useTafsirReading } from '../../state/tafsirReading';
import { SegmentedControl } from '../../ui/native/SegmentedControl';
import { READING_STYLE_COPY } from '../tafsir/TafsirText';
import { glowColourFor, readableOn, verseHighlight, GLOW_HEX } from './highlight';
import { useMushafHighlights } from './mushafHighlights';
import {
  getMushafStyle,
  MATCH_APP_PAPER,
  matchAppStyle,
  MUSHAF_PAPER_IDS,
  useMushafStyle,
} from './mushafStyles';
import { useOfflineMushaf } from './qcfFont';
import { arabicFace, SCRIPTS } from './script';
import type { Script } from './readerSettings';
import { useSampleAyat } from './useSampleAyat';
import {
  FONT_SCALE_MAX,
  FONT_SCALE_MIN,
  FONT_SCALE_STEP,
  GLOW_COLOURS,
  hasCustomReaderVisualSettings,
  TRANSLATION_SCALE_MAX,
  TRANSLATION_SCALE_MIN,
  TRANSLATION_SCALE_STEP,
  useReaderSettings,
} from './readerSettings';
import { changeMushafMotion, changeReadingMode } from './ReadingModeSwitch';
import { READER_TRANSLATIONS } from './translations';
import { sheet } from './sheetStyles';
import { Divider, Group, NavRow, parts, RowLabel, ScaleStepper, SettingsTabs, ToggleRow } from './settings/parts';
import { SettingsPreview } from './settings/Preview';
import { SampleWord } from './settings/SampleWord';
import { settingsText, type SettingsTab } from './text/settings';
import { columnWidth, Tile, TileGroup } from './settings/tiles';
import { glowInkBox, glowInkPad } from './glowText';

/** Heights kept for the sample words in the tiles, so nothing moves when the ayah arrives. */
const TILE_LINE = 32;
const HIGHLIGHT_LINE = 40;

const HIGHLIGHTS = [
  { value: 'box', get label() { return copy.readerHighlightBox; } },
  { value: 'glow', get label() { return copy.readerHighlightGlow; } },
] as const;

const LAYOUTS = [
  { value: 'wordByWord', get label() { return copy.readerModeStudy; } },
  { value: 'mushaf', get label() { return copy.readerLayoutMushaf; } },
] as const;

const MOTIONS = [
  {
    value: 'pages',
    get label() {
      return settingsText.turnPages;
    },
  },
  {
    value: 'scroll',
    get label() {
      return settingsText.scrollFreely;
    },
  },
] as const;

/** The first two words of Al-Fatihah in one script, as Quran Foundation spells them; empty until they arrive. */
function ScriptSample({ script }: { script: Script }) {
  const j = useJariya();
  const { verse } = useSampleAyat();
  const face = arabicFace(script);
  const size = 22 * face.sizeFactor;
  const line = Math.max(1.6, face.lineRatio);
  const words = verse(1)?.words.slice(0, 2) ?? [];
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.scriptSample, { minHeight: size * line }]}>
      {words.map((w) => (
        <SampleWord key={w.position} word={w} script={script} size={size} line={line} color={j.ink} />
      ))}
    </View>
  );
}

/**
 * Reader settings: a live preview, then four groups (Page, Meaning, Sound, Reading aids). The preview and the
 * tabs stay put while the chosen group scrolls under them.
 */
export function ReaderSettingsSheet() {
  const j = useJariya();
  const [tab, setTab] = useState<SettingsTab>('page');
  const [bismi, second] = useSampleAyat().verse(1)?.words ?? [];
  const settings = useReaderSettings();
  const {
    fontScale,
    translationScale,
    script,
    showTranslation,
    showWordMeanings,
    showTransliteration,
    dimWhilePlaying,
    tajweed,
    readerStyle,
    translationId,
    keepScreenOn,
    followRecitation,
    layout,
    mushafMotion,
    highlightStyle,
    glowColour,
    mushafStyle,
    recallHide,
    showKnownWords,
    comprehensionLens,
    pronounceOnTap,
    reciterId,
    reciterKind,
    reciterSource,
    setGlowColour,
    setFontScale,
    setTranslationScale,
    setScript,
    setShowTranslation,
    setRecallHide,
    setShowKnownWords,
    setComprehensionLens,
    setPronounceOnTap,
    setDimWhilePlaying,
    setTajweed,
    mushafGlyphs,
    setMushafGlyphs,
    setReaderStyle,
    setTranslation,
    setKeepScreenOn,
    setFollowRecitation,
    setHighlightStyle,
    setMushafStyle,
    resetVisualSettings,
  } = settings;

  const learnerId = useActiveLearnerId();
  const carryOn = usePlayback((s) => s.prefsFor(learnerId).autoAdvance === true);
  const reciterName =
    useReciters().data?.find((r) => r.id === reciterId && r.kind === reciterKind && r.source === reciterSource)
      ?.name ?? '';
  const offline = useOfflineMushaf().stats;

  const isCustomized = hasCustomReaderVisualSettings(settings);
  const isMushaf = layout === 'mushaf';
  const paper = useMushafStyle(mushafStyle);
  const tajweedBlocked = script === 'imlaei' || script === 'indopak';

  const pageTab = (
    <>
      <Group>
        {isMushaf && (
          <View style={parts.block}>
            <RowLabel
              label={settingsText.paper}
              note={(mushafStyle as string) === MATCH_APP_PAPER ? settingsText.paperNoteMatch : settingsText.paperNoteMushaf}
            />
            <View accessibilityRole="radiogroup" accessibilityLabel={settingsText.paper} style={styles.swatches}>
              {MUSHAF_PAPER_IDS.map((id) => {
                // "Match app" follows the live theme, so it is drawn from `j`, not the saved theme.
                const choice = id === MATCH_APP_PAPER ? matchAppStyle(j) : getMushafStyle(id);
                const selected = id === mushafStyle;
                return (
                  <Pressable
                    key={id}
                    testID={`paper-${id}`}
                    accessibilityRole="radio"
                    accessibilityLabel={choice.name}
                    accessibilityState={{ selected }}
                    onPress={() => {
                      void haptics.select();
                      setMushafStyle(id);
                    }}
                    style={[styles.swatchCell, { borderColor: selected ? j.ink : 'transparent' }]}
                  >
                    <View style={[styles.swatch, { backgroundColor: choice.page, borderColor: choice.bannerFrame }]}>
                      <View style={[styles.swatchDot, { backgroundColor: choice.medallion }]} />
                    </View>
                  </Pressable>
                );
              })}
            </View>
            <Text style={[parts.rowNote, { color: j.soft, fontFamily: font.uiMedium }]}>{paper.name}</Text>
          </View>
        )}
        {isMushaf && <Divider />}
        {isMushaf && (
          <NavRow
            label={copy.readerMushafStyle}
            value={settingsText.morePaper}
            onPress={() => router.push('/mushaf-style')}
          />
        )}
        {!isMushaf && (
          <View style={parts.block}>
            <RowLabel label={copy.readerPageStyle} note={settingsText.paperNoteStudy} />
            <TileGroup label={copy.readerPageStyle}>
              {TAFSIR_READING_STYLES.map((style) => (
                <Tile
                  key={style}
                  testID={`page-style-${style}`}
                  selected={readerStyle === style}
                  label={style === 'highContrast' ? readerWords('contrast') : READING_STYLE_COPY[style]}
                  accessibilityLabel={READING_STYLE_COPY[style]}
                  face={readingStyleSwatchBackground(style)}
                  onPress={() => setReaderStyle(style)}
                >
                  <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.tileArabic}>
                    {bismi ? <SampleWord word={bismi} script={script} size={18} line={TILE_LINE / 18} color={readingStyleSwatchText(style)} /> : null}
                  </View>
                </Tile>
              ))}
            </TileGroup>
          </View>
        )}
      </Group>

      <Group>
        <View style={parts.block}>
          <SegmentedControl
            label={copy.readerLayout}
            options={LAYOUTS}
            value={layout}
            onChange={(next) => {
              void haptics.select();
              changeReadingMode(next);
            }}
          />
        </View>
        <Divider />
        <View style={parts.block}>
          <SegmentedControl
            label={settingsText.movesBy}
            options={MOTIONS}
            value={mushafMotion}
            onChange={(next) => {
              void haptics.select();
              changeMushafMotion(next);
            }}
          />
        </View>
        <Divider />
        <ScaleStepper
          title={copy.readerTextSize}
          value={fontScale}
          min={FONT_SCALE_MIN}
          max={FONT_SCALE_MAX}
          step={FONT_SCALE_STEP}
          onChange={setFontScale}
          smallerLabel={copy.readerSmallerText}
          largerLabel={copy.readerLargerText}
        />
      </Group>

      <Group>
        <View style={parts.block}>
          <RowLabel
            label={settingsText.wordScript}
            note={isMushaf ? copy.readerMushafScriptNote : SCRIPTS.find((c) => c.value === script)?.description}
          />
          <TileGroup label={settingsText.wordScript} columns={2}>
            {SCRIPTS.map((choice) => {
              return (
                <Tile
                  key={choice.value}
                  testID={`script-option-${choice.value}`}
                  selected={script === choice.value}
                  label={choice.label}
                  accessibilityLabel={`${choice.label}. ${choice.description}`}
                  face={j.bg}
                  onPress={() => setScript(choice.value)}
                  style={[columnWidth(2), styles.scriptTile]}
                >
                  <ScriptSample script={choice.value} />
                </Tile>
              );
            })}
          </TileGroup>
        </View>
      </Group>
    </>
  );

  const meaningTab = (
    <>
      <Group>
        <ToggleRow label={copy.showTranslation} value={showTranslation} onChange={setShowTranslation} />
        <Divider />
        <ScaleStepper
          title={copy.readerTranslationSize}
          value={translationScale}
          min={TRANSLATION_SCALE_MIN}
          max={TRANSLATION_SCALE_MAX}
          step={TRANSLATION_SCALE_STEP}
          onChange={(next) => {
            setTranslationScale(next);
            useTafsirReading.getState().setSize(next);
          }}
          smallerLabel={copy.readerSmallerTranslation}
          largerLabel={copy.readerLargerTranslation}
        />
        <Divider />
        <ToggleRow
          testID="word-meanings-switch"
          label={copy.readerWordMeanings}
          value={showWordMeanings}
          onChange={useReaderSettings.getState().setShowWordMeanings}
        />
        <ToggleRow
          testID="word-translit-switch"
          label={copy.wordLineTranslit}
          value={showTransliteration}
          onChange={useReaderSettings.getState().setShowTransliteration}
        />
      </Group>

      <Group>
        <View accessibilityRole="radiogroup" accessibilityLabel={copy.readerTranslation} style={styles.translations}>
          <Text accessibilityRole="header" style={[parts.rowTitle, { color: j.ink }]}>
            {copy.readerTranslation}
          </Text>
          {(['en', 'ha'] as const).map((language) => (
            <View key={language}>
              <Text style={[sheet.translationGroup, { color: j.muted }]}>
                {language === 'en' ? copy.readerEnglishTranslations : copy.readerHausaTranslations}
              </Text>
              {READER_TRANSLATIONS.filter((translation) => translation.language === language).map((translation) => (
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
          ))}
        </View>
      </Group>
    </>
  );

  const soundTab = (
    <>
      <Group>
        <NavRow
          label={copy.reciter}
          value={reciterName || settingsText.reciterNone}
          onPress={() => router.push('/reader/reciter')}
        />
      </Group>

      <Group>
        <View style={parts.block}>
          <Text style={[parts.rowTitle, { color: j.ink }]}>{copy.readerWordHighlight}</Text>
          <TileGroup label={copy.readerWordHighlight}>
            {HIGHLIGHTS.map((choice) => {
              const lit = verseHighlight(j, isMushaf ? 'classic' : readerStyle, choice.value, glowColour);
              const page = isMushaf ? paper.page : readingStyleColors(readerStyle, j).background;
              const ink = isMushaf ? paper.ink : readingStyleColors(readerStyle, j).text;
              return (
                <Tile
                  key={choice.value}
                  testID={`highlight-${choice.value}`}
                  selected={highlightStyle === choice.value}
                  label={choice.label}
                  face={page}
                  onPress={() => setHighlightStyle(choice.value)}
                  style={styles.highlightTile}
                >
                  <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.highlightSample}>
                    {bismi && second ? (
                      <>
                        <SampleWord word={bismi} script={script} size={22} line={HIGHLIGHT_LINE / 22} color={ink} />
                        <View style={[styles.highlightLit, { backgroundColor: choice.value === 'box' ? lit.word : 'transparent' }]}>
                          <SampleWord
                            word={second}
                            script={script}
                            size={22}
                            line={HIGHLIGHT_LINE / 22}
                            color={ink}
                            style={choice.value === 'glow' ? [glowInkBox(glowInkPad(lit.glow)), lit.glow] : null}
                          />
                        </View>
                      </>
                    ) : null}
                  </View>
                </Tile>
              );
            })}
          </TileGroup>
          <Text style={[parts.rowNote, { color: j.muted }]}>
            {`${settingsText.highlightNote}. ${copy.readerGlowHint}`}
          </Text>
        </View>
        <Divider />
        <View style={parts.block}>
          <Text style={[parts.rowTitle, { color: j.ink }]}>{copy.readerGlowColour}</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel={copy.readerGlowColour} style={styles.swatches}>
            {GLOW_COLOURS.map((choice) => {
              const selected = glowColour === choice;
              const swatchBg = isMushaf
                ? paper.page
                : readingStyleColors(readerStyle, j).background;
              const colour = isMushaf
                ? (choice === 'accent' ? paper.medallion : readableOn(GLOW_HEX[choice], swatchBg))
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
      </Group>

      <Group>
        {isMushaf && (
          <ToggleRow
            label={copy.followRecitation}
            note={copy.followRecitationHint}
            value={followRecitation}
            onChange={setFollowRecitation}
          />
        )}
        {isMushaf && <Divider />}
        <ToggleRow label={copy.dimWhilePlaying} value={dimWhilePlaying} onChange={setDimWhilePlaying} />
        {learnerId !== null && <Divider />}
        {learnerId !== null && (
          <ToggleRow
            label={settingsText.carryOn}
            note={settingsText.carryOnNote}
            value={carryOn}
            onChange={(next) => usePlayback.getState().setPrefs(learnerId, { autoAdvance: next })}
          />
        )}
      </Group>
    </>
  );

  const aidsTab = (
    <>
      <Group>
        <ToggleRow
          testID="tajweed-switch"
          label={copy.readerTajweed}
          note={tajweedBlocked ? copy.readerTajweedScriptNote : settingsText.tajweedNote}
          value={tajweed}
          onChange={setTajweed}
          disabled={tajweedBlocked}
        />
        <Divider />
        <ToggleRow
          testID="mushaf-letters-switch"
          label={settingsText.mushafLetters}
          note={settingsText.mushafLettersNote}
          value={mushafGlyphs && script === 'uthmani' && !tajweed}
          onChange={setMushafGlyphs}
          disabled={script !== 'uthmani' || tajweed}
        />
        <Divider />
        <NavRow
          role="link"
          label={settingsText.tajweedGuide}
          onPress={() => router.push('/reader/tajweed' as never)}
        />
      </Group>

      <Group>
        <NavRow
          label={settingsText.offlineMushaf}
          value={settingsText.offlinePages(offline.downloadedCount, offline.totalPages)}
          onPress={() => router.push('/offline-mushaf')}
        />
        <Divider />
        <ToggleRow
          label={copy.readerKeepScreenOn}
          note={settingsText.keepScreenOnNote}
          value={keepScreenOn}
          onChange={setKeepScreenOn}
        />
      </Group>

      <Group>
        <ToggleRow testID="known-words-switch" label={copy.readerChipKnownWords} value={showKnownWords} onChange={setShowKnownWords} />
        <Divider />
        <ToggleRow
          testID="comprehension-lens-switch"
          label={copy.teacherComprehensionLens}
          note={copy.teacherComprehensionLensHint}
          value={comprehensionLens}
          onChange={setComprehensionLens}
        />
        <Divider />
        <ToggleRow testID="tap-to-hear-switch" label={copy.readerChipTapToHear} value={pronounceOnTap} onChange={setPronounceOnTap} />
        <Divider />
        <View style={parts.block}>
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
      </Group>
    </>
  );

  const panel = tab === 'page' ? pageTab : tab === 'meaning' ? meaningTab : tab === 'sound' ? soundTab : aidsTab;

  // One scroll view holds everything. A fixed block above a scroll view is cut off in an iOS form
  // sheet, so the preview and tabs are a sticky header inside the scroll view instead.
  return (
    <ScrollView
      style={styles.fill}
      testID="reader-settings-scroll"
      stickyHeaderIndices={[1]}
      contentContainerStyle={styles.body}
    >
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
          {copy.readerSettings}
        </Text>
        <Pressable
          testID="reader-settings-reset"
          accessibilityRole="button"
          accessibilityLabel={settingsText.resetLabel}
          accessibilityState={{ disabled: !isCustomized }}
          disabled={!isCustomized}
          onPress={() => {
            void haptics.select();
            resetVisualSettings();
          }}
          style={[
            styles.resetPill,
            { borderColor: j.outline, backgroundColor: j.surface, opacity: isCustomized ? 1 : 0.45 },
          ]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.resetPillText, { color: j.soft }]}>
            {settingsText.reset}
          </Text>
        </Pressable>
      </View>
      <View style={[styles.pinned, { backgroundColor: j.card }]}>
        <SettingsPreview />
        <SettingsTabs tab={tab} onChange={setTab} />
      </View>
      <View key={tab} testID={`settings-panel-${tab}`} style={styles.panel}>
        {panel}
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
  scriptSample: { ...quranLtr, flexDirection: 'row-reverse', justifyContent: 'center', columnGap: 6 },
  fill: { flex: 1 },
  body: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 40 },
  pinned: { gap: 10, paddingTop: 12, paddingBottom: 12, marginHorizontal: -20, paddingHorizontal: 20 },
  panel: { gap: 12 },
  tileArabic: { minHeight: TILE_LINE },
  scriptTile: { flex: 0 },
  highlightTile: { flex: 1 },
  highlightSample: { ...quranLtr, flexDirection: 'row-reverse', alignItems: 'center', gap: 6, paddingVertical: 8, minHeight: HIGHLIGHT_LINE + 16 },
  highlightLit: { borderRadius: 8, paddingHorizontal: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { fontFamily: font.display, fontSize: 22, flex: 1 },
  resetPill: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetPillText: { fontFamily: font.uiMedium, fontSize: 14 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatchCell: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatch: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchDot: { width: 12, height: 12, borderRadius: 6 },
  translations: { paddingVertical: 10 },
  translationItem: { paddingHorizontal: 10, borderRadius: 10 },
});
