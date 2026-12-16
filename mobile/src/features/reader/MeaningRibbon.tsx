import { Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { router } from '../../navigation/router';
import { useChapters } from '../../api/queries';
import { haptics } from '../../haptics';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { quranLtr } from '../../ui/quranDirection';
import { openAyah } from './ayahActions';
import { neighbourAyah, useAyahSelection, useAyahTapSelection } from './ayahSelection';
import { useCardTranslation } from './freeroam/TranslationCard';
import { useMushafStyle } from './mushafStyles';
import { useReaderSettings } from './readerSettings';
import { arabicFace, wordText } from './script';
import { pageText } from './text/page';
import { useJariya } from '../../theme/theme';

export interface MeaningRibbonProps {
  /** Where the screen puts it: `{ bottom: dockTop + 12 }`, or `{ top: headerBottom + 12 }` when the ayah is low on the page. */
  style?: StyleProp<ViewStyle>;
  /** "From here": start the recitation at this ayah. The button is left out when not given. */
  onFromHere?: (verseKey: string) => void;
  /** Opens the tafsir for the ayah. Default: the tafsir screen. */
  onTafsir?: (verseKey: string) => void;
  /** "More for this ayah". Default: the ayah's action sheet. */
  onMore?: (verseKey: string) => void;
  /** Opens the translation chooser. The "Change translation" line is left out when not given. */
  onChangeTranslation?: () => void;
}

/**
 * The ribbon for the ayah the reader tapped: its meaning, transliteration or Arabic, its words one
 * by one, and the ways on from it. It reads the selection for itself and draws nothing until an
 * ayah is selected; while it is mounted, a tap on the page selects an ayah.
 */
export function MeaningRibbon(props: MeaningRibbonProps) {
  useAyahTapSelection();
  const verseKey = useAyahSelection((s) => s.verseKey);
  if (!verseKey) return null;
  return <Ribbon verseKey={verseKey} {...props} />;
}

function Ribbon({ verseKey, style, onFromHere, onTafsir, onMore, onChangeTranslation }: MeaningRibbonProps & { verseKey: string }) {
  const paper = useMushafStyle(useReaderSettings((s) => s.mushafStyle));
  const script = useReaderSettings((s) => s.script);
  const show = useAyahSelection((s) => s.show);
  const wordsOpen = useAyahSelection((s) => s.words);
  const { select, clear, cycleShow, toggleWords } = useAyahSelection.getState();
  const { verse, loading, text, source } = useCardTranslation(verseKey);
  const chapters = useChapters().data;
  const chapterId = Number(verseKey.split(':')[0]);
  const chapter = chapters?.find((c) => c.id === chapterId);
  const previous = neighbourAyah(verseKey, -1, chapter?.versesCount);
  const next = neighbourAyah(verseKey, 1, chapter?.versesCount);
  const words = (verse?.words ?? []).filter((w) => w.charType !== 'end');
  const face = arabicFace(script);
  const arabic = { fontFamily: face.family, color: paper.ink };
  const edge = { borderColor: paper.pillBorder };
  const j = useJariya();
  const step = (key: string | null) => {
    if (!key) return;
    void haptics.select();
    select(key);
  };

  return (
    <View
      testID="meaning-ribbon"
      accessibilityLabel={pageText.ribbon}
      style={[styles.ribbon, { backgroundColor: paper.pill, borderColor: paper.pillBorder }, style]}
    >
      <View style={styles.row}>
        <Text accessibilityRole="header" numberOfLines={1} style={[styles.key, { color: paper.rule }]}>
          {chapter ? `${chapter.nameSimple} ${verseKey}` : verseKey}
        </Text>
        <Pressable
          testID="meaning-ribbon-show"
          accessibilityRole="button"
          accessibilityLabel={pageText.changeShown(pageText.showLabel[show])}
          onPress={() => {
            void haptics.select();
            cycleShow();
          }}
          style={[styles.act, edge]}
        >
          <Text style={[styles.actText, { color: paper.ink }]}>{pageText.show[show]}</Text>
        </Pressable>
        <IconButton testID="meaning-ribbon-previous" label={pageText.previousAyah} disabled={!previous} onPress={() => step(previous)}>
          <Icon name="back" color={paper.ink} size={18} />
        </IconButton>
        <IconButton testID="meaning-ribbon-next" label={pageText.nextAyah} disabled={!next} onPress={() => step(next)}>
          <Icon name="chevron" color={paper.ink} size={18} />
        </IconButton>
        <IconButton testID="meaning-ribbon-close" label={pageText.close} onPress={clear}>
          <Icon name="close" color={paper.ink} size={18} />
        </IconButton>
      </View>

      {show === 'arabic' && (
        <ScrollView style={styles.arabicBox}>
          <Text testID="meaning-ribbon-arabic" accessibilityLanguage="ar" style={[styles.arabic, arabic]}>
            {words.map((w) => wordText(w, script)).join(' ')}
          </Text>
        </ScrollView>
      )}
      {show === 'translit' && (
        <ScrollView style={styles.translitBox} contentContainerStyle={styles.wordWrap}>
          {words.map((w) => (
            <View key={w.position} style={styles.word}>
              <Text accessibilityLanguage="ar" style={[styles.wordGlyph, arabic]}>{wordText(w, script)}</Text>
              <Text style={[styles.translit, { color: paper.muted }]}>{w.transliteration?.text ?? ''}</Text>
            </View>
          ))}
        </ScrollView>
      )}
      {show === 'meaning' && (
        <>
          <ScrollView style={styles.meaningBox}>
            <Text testID="meaning-ribbon-text" style={[styles.meaning, { color: text ? paper.ink : paper.muted }]}>
              {text ?? (loading ? pageText.loading : pageText.noTranslation)}
            </Text>
          </ScrollView>
          {onChangeTranslation && (
            <Pressable
              testID="meaning-ribbon-translation"
              accessibilityRole="button"
              accessibilityLabel={pageText.changeTranslation}
              onPress={onChangeTranslation}
              style={styles.source}
            >
              <Text numberOfLines={1} style={[styles.sourceText, { color: paper.muted }]}>{source || pageText.changeTranslation}</Text>
            </Pressable>
          )}
        </>
      )}

      {wordsOpen && (
        <ScrollView testID="meaning-ribbon-words" style={styles.wordsBox} contentContainerStyle={styles.wordWrap}>
          {words.map((w) => (
            <View
              key={w.position}
              accessible
              accessibilityLabel={pageText.wordLabel(w.translation?.text ?? '', w.transliteration?.text ?? '')}
              style={styles.word}
            >
              <Text accessibilityLanguage="ar" style={[styles.wordGlyph, arabic]}>{wordText(w, script)}</Text>
              <Text numberOfLines={2} style={[styles.wordMeaning, { color: paper.ink }]}>{w.translation?.text ?? ''}</Text>
            </View>
          ))}
        </ScrollView>
      )}

      <View style={styles.row}>
        <Pressable
          testID="meaning-ribbon-wbw"
          accessibilityRole="button"
          accessibilityState={{ selected: wordsOpen }}
          onPress={() => {
            void haptics.select();
            toggleWords();
          }}
          style={[styles.act, edge, wordsOpen && { backgroundColor: j.buttonFill, borderColor: j.buttonFill }]}
        >
          <Text style={[styles.actText, { color: wordsOpen ? j.buttonInk : paper.ink }]}>{pageText.wordByWord}</Text>
        </Pressable>
        <Pressable
          testID="meaning-ribbon-tafsir"
          accessibilityRole="button"
          onPress={() => (onTafsir ? onTafsir(verseKey) : router.push(`/reader/tafsir?key=${verseKey}` as never))}
          style={[styles.act, edge]}
        >
          <Text style={[styles.actText, { color: paper.ink }]}>{pageText.tafsir}</Text>
        </Pressable>
        {onFromHere && (
          <Pressable
            testID="meaning-ribbon-from-here"
            accessibilityRole="button"
            accessibilityLabel={pageText.fromHereLabel}
            onPress={() => onFromHere(verseKey)}
            style={[styles.act, edge]}
          >
            <Text style={[styles.actText, { color: paper.ink }]}>{pageText.fromHere}</Text>
          </Pressable>
        )}
        <View style={styles.spacer} />
        <IconButton testID="meaning-ribbon-more" label={pageText.more} onPress={() => (onMore ? onMore(verseKey) : openAyah(verseKey))}>
          <Icon name="more" color={paper.ink} size={18} />
        </IconButton>
      </View>
    </View>
  );
}

function IconButton({
  testID,
  label,
  disabled = false,
  onPress,
  children,
}: {
  testID: string;
  label: string;
  disabled?: boolean;
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.icon, disabled && styles.dim]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // English chrome: left to right whatever the app's direction. The Arabic inside pins its own.
  ribbon: {
    direction: 'ltr',
    position: 'absolute',
    left: 12,
    right: 12,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    paddingRight: 8,
    paddingBottom: 10,
    paddingLeft: 14,
    gap: 6,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  key: { flex: 1, minWidth: 0, fontFamily: 'Inter-SemiBold', fontWeight: '700', fontSize: 13 },
  spacer: { flex: 1 },
  act: {
    minHeight: 44,
    paddingHorizontal: 13,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actText: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: 0.35 },
  arabicBox: { maxHeight: 132 },
  arabic: { fontSize: 25, lineHeight: 44, textAlign: 'right', writingDirection: 'rtl' },
  translitBox: { maxHeight: 200 },
  wordsBox: { maxHeight: 168 },
  // Quran words run right to left in every app language.
  wordWrap: { ...quranLtr, flexDirection: 'row-reverse', flexWrap: 'wrap', columnGap: 12, rowGap: 4 },
  word: { alignItems: 'center', maxWidth: 96 },
  wordGlyph: { fontSize: 24, lineHeight: 42, textAlign: 'center', writingDirection: 'rtl' },
  translit: { fontFamily: 'Inter-Regular', fontStyle: 'italic', fontSize: 12, textAlign: 'center' },
  wordMeaning: { fontFamily: 'Inter-SemiBold', fontSize: 12, textAlign: 'center' },
  meaningBox: { maxHeight: 112 },
  meaning: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 22 },
  source: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  sourceText: { fontFamily: 'Inter-Regular', fontSize: 12 },
});
