import { Pressable, ScrollView, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useActiveLearnerId } from '../../api/queries';
import { useWordGrammar } from '../../api/roots';
import { useKnownWords, useStartWord, useVocabWord } from '../../api/vocab';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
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
        sheet.button,
        { alignSelf: 'flex-start' },
        inPractice
          ? { borderWidth: 1.5, borderColor: j.outline }
          : { backgroundColor: j.buttonFill },
      ]}
    >
      <Text style={[sheet.buttonText, { color: inPractice ? j.muted : j.buttonInk }]}>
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
        <Text accessibilityLanguage="ar" style={{ fontFamily: face.family, fontSize: 48 * face.sizeFactor, lineHeight: 48 * face.sizeFactor * face.lineRatio, textAlign: 'center', writingDirection: 'rtl', color: j.ink }}>
          {segments
            ? segments.map((segment, i) => (
                <Text key={`${i}-${segment.text}`} accessibilityLanguage="ar" style={segment.rule ? { color: tajweedColour(segment.rule, readerStyle, j.bg) } : undefined}>
                  {segment.text}
                </Text>
              ))
            : wordText(word, script)}
        </Text>
        <View style={{ gap: 4 }}>
          {word.transliteration.text !== '' && (
            <Text style={{ fontFamily: 'Inter-Regular', fontStyle: 'italic', fontSize: 16, color: j.muted }}>
              {word.transliteration.text}
            </Text>
          )}
          <Text style={[sheet.heading, { color: j.ink }]}>{word.translation.text}</Text>
        </View>
        <WordGrammarLine location={loc} />
        {isKnown ? (
          <Text
            accessibilityLabel={copy.knownWord}
            style={{ alignSelf: 'flex-start', color: j.accent, fontFamily: 'Inter-Medium', fontSize: 12 }}
          >
            {copy.knownWord}
          </Text>
        ) : null}
        {word.audioUrl && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Play"
            onPress={() => word.audioUrl && void usePlayer.getState().playWord(word.audioUrl)}
            style={[sheet.button, { backgroundColor: j.buttonFill, alignSelf: 'flex-start' }]}
          >
            <Icon name="sound" color={j.buttonInk} size={20} />
            <Text style={[sheet.buttonText, { color: j.buttonInk }]}>Play</Text>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={wordHighlighted ? copy.removeHighlight : copy.highlightWord}
          onPress={() => toggleWord(loc)}
          style={[sheet.button, { backgroundColor: j.buttonFill, alignSelf: 'flex-start' }]}
        >
          <Icon name="bookmark" color={j.buttonInk} size={20} />
          <Text style={[sheet.buttonText, { color: j.buttonInk }]}>
            {wordHighlighted ? copy.removeHighlight : copy.highlightWord}
          </Text>
        </Pressable>
        <AddToPractice loc={loc} />
        <WordRootSection location={loc} />
        <WordLemmaSection location={loc} />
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
    <ScrollView contentContainerStyle={sheet.body}>
      {word && <Text style={[sheet.label, { color: j.muted }]}>{`Word ${p} · Ayah ${verseKey}`}</Text>}
      {body}
    </ScrollView>
  );
}
