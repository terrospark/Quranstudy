import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useActiveLearnerId } from '../../api/queries';
import { useWordGrammar } from '../../api/roots';
import { useKnownWords, useStartWord, useVocabWord } from '../../api/vocab';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { type as fontType } from '../../theme/type';
import { useReaderSettings } from './readerSettings';
import { arabicFace, wordText } from './script';
import { parseTajweed, tajweedColour } from './tajweed';
import { ErrorCard } from '../../ui/ErrorCard';
import { Shimmer } from '../../ui/Shimmer';
import { Icon } from '../../ui/icons';
import { WordRootSection } from '../roots/WordRootSection';
import { WordGrammarLine, WordLemmaSection } from '../roots/WordGrammarSection';
import { sheet } from './sheetStyles';
import { useVerse } from './useVerse';
import { useUserHighlights } from './userHighlights';

/** Adds the tapped word to practice (never resets a word already being learned). */
function AddToPractice({ loc }: { loc: string }) {
  const j = useJariya();
  const lemma = useWordGrammar(loc).data?.lemma ?? '';
  const learnerId = useActiveLearnerId();
  const saved = useVocabWord(learnerId, lemma);
  const start = useStartWord(learnerId);
  if (!lemma || !learnerId || !saved.data) return null;
  const inPractice = saved.data.state !== 'new' || start.isSuccess;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={inPractice ? copy.inPractice : copy.addToPractice}
      accessibilityState={{ disabled: inPractice || start.isPending }}
      disabled={inPractice || start.isPending}
      onPress={() => start.mutate({ lemma, example: loc })}
      style={[
        sheet.primaryButton,
        { width: '100%', marginTop: 8 },
        inPractice
          ? { borderWidth: 1.5, borderColor: j.hairline, backgroundColor: 'transparent' }
          : { backgroundColor: j.madinah },
      ]}
    >
      <Text style={[sheet.primaryButtonText, { color: inPractice ? j.quiet : j.buttonInk }]}>
        {inPractice ? copy.inPractice : copy.addToPractice}
      </Text>
    </Pressable>
  );
}

/** Word study for the word at `loc` ("chapter:verse:position"). */
export function WordSheet({ loc }: { loc: string }) {
  const j = useJariya();
  const wordHighlighted = useUserHighlights((s) => s.words.includes(loc));
  const toggleWord = useUserHighlights((s) => s.toggleWord);
  const [c = '', v = '', p = ''] = loc.split(':');
  const verseKey = `${c}:${v}`;
  const { verse, settled, error, refetch } = useVerse(verseKey);
  const learnerId = useActiveLearnerId();
  const knownWords = useKnownWords(learnerId, Number(c));
  const grammar = useWordGrammar(loc);
  const word = verse?.words.find((w) => w.location === loc);
  const isKnown = !!grammar.data?.lemma && !!knownWords.data?.lemmas.includes(grammar.data.lemma);
  const script = useReaderSettings((s) => s.script);
  const tajweed = useReaderSettings((s) => s.tajweed);
  const readerStyle = useReaderSettings((s) => s.readerStyle);
  const face = arabicFace(script);
  const segments = tajweed && (script === 'uthmani' || script === 'naskh') && word?.textTajweed
    ? parseTajweed(word.textTajweed)
    : null;

  let body;
  if (word) {
    body = (
      <>
        {/* Unified Sheet Header: Reem Kufi / Crimson title */}
        <View style={[styles.header, { borderBottomColor: j.hairline }]}>
          <Text accessibilityRole="header" style={[styles.headerTitle, { color: j.ink }]}>
            {`Word ${p} · Ayah ${verseKey}`}
          </Text>
        </View>

        <View testID="word-sheet-hero" style={[styles.hero, { backgroundColor: j.page, borderColor: j.hairline }]}>
          <Text
            accessibilityRole="header"
            accessibilityLanguage="ar"
            style={[
              styles.word,
              {
                fontFamily: face.family,
                fontSize: 56 * face.sizeFactor,
                lineHeight: 56 * face.sizeFactor * face.lineRatio,
                color: j.ink,
              },
            ]}
          >
            {segments
              ? segments.map((segment, i) => (
                  <Text
                    key={`${i}-${segment.text}`}
                    accessibilityLanguage="ar"
                    style={segment.rule ? { color: tajweedColour(segment.rule, readerStyle, j.bg) } : undefined}
                  >
                    {segment.text}
                  </Text>
                ))
              : wordText(word, script)}
          </Text>
          {word.transliteration.text !== '' && (
            <Text style={[styles.transliteration, { color: j.quiet }]}>
              {word.transliteration.text}
            </Text>
          )}
          <View style={[styles.meaning, { backgroundColor: j.goldFaint }]}>
            <Text style={[styles.translation, { color: j.ink }]}>{word.translation.text}</Text>
          </View>
          {isKnown ? (
            <Text
              accessibilityLabel={copy.knownWord}
              style={{ alignSelf: 'center', color: j.madinah, fontFamily: fontType.uiMedium, fontSize: 13 }}
            >
              {copy.knownWord}
            </Text>
          ) : null}
        </View>
        <WordGrammarLine location={loc} variant="panel" />
        <View testID="word-actions-card" style={[styles.actions, { backgroundColor: j.page, borderColor: j.hairline }]}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: j.ink }]}>
            {copy.wordActionsTitle}
          </Text>
          <View style={styles.actionButtonsRow}>
            {word.audioUrl && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Play"
                onPress={() => word.audioUrl && void usePlayer.getState().playWord(word.audioUrl)}
                style={[sheet.button, styles.actionButton, { backgroundColor: j.buttonFill }]}
              >
                <Icon name="sound" color={j.buttonInk} size={18} />
                <Text style={[sheet.buttonText, { color: j.buttonInk }]}>Play</Text>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={wordHighlighted ? copy.removeHighlight : copy.highlightWord}
              onPress={() => toggleWord(loc)}
              style={[sheet.button, styles.actionButton, { backgroundColor: 'transparent', borderWidth: 1, borderColor: j.hairline }]}
            >
              <Icon name="bookmark" color={j.ink} size={18} />
              <Text style={[sheet.buttonText, { color: j.ink }]}>
                {wordHighlighted ? copy.removeHighlight : copy.highlightWord}
              </Text>
            </Pressable>
          </View>
          {/* Primary Action at Bottom */}
          <AddToPractice loc={loc} />
        </View>
        <WordRootSection location={loc} />
        <WordLemmaSection location={loc} variant="cards" />
      </>
    );
  } else if (error) {
    body = <ErrorCard error={error} message={copy.errorWord} onRetry={refetch} />;
  } else if (settled) {
    body = <Text style={[sheet.rowText, { color: j.soft }]}>This word couldn’t be found</Text>;
  } else {
    body = <Shimmer width="100%" height={120} radius={16} />;
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {body}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32, gap: 16 },
  header: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  headerTitle: { fontFamily: fontType.display, fontSize: 20, textAlign: 'center' },
  hero: { padding: 20, gap: 14, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center' },
  word: { textAlign: 'center', writingDirection: 'rtl' },
  transliteration: { fontFamily: fontType.reading, fontStyle: 'italic', fontSize: 16, textAlign: 'center' },
  meaning: { alignSelf: 'center', borderRadius: 16, paddingHorizontal: 16, paddingVertical: 8 },
  translation: { fontFamily: fontType.uiMedium, fontSize: 17, textAlign: 'center' },
  actions: { padding: 18, gap: 12, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth },
  actionButtonsRow: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  sectionTitle: { fontFamily: fontType.uiSemiBold, fontSize: 16 },
  actionButton: { minHeight: 44, paddingHorizontal: 16 },
});

