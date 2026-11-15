import { Pressable, ScrollView, Text, View } from 'react-native';
import { usePlayer } from '../../audio/player';
import { useJariya } from '../../theme/theme';
import { useReaderSettings } from './readerSettings';
import { arabicFace, wordText } from './script';
import { ErrorCard } from '../../ui/ErrorCard';
import { Shimmer } from '../../ui/Shimmer';
import { Icon } from '../../ui/icons';
import { WordRootSection } from '../roots/WordRootSection';
import { WordGrammarLine, WordLemmaSection } from '../roots/WordGrammarSection';
import { sheet } from './sheetStyles';
import { useVerse } from './useVerse';

/** Word study for the word at `loc` ("chapter:verse:position"). */
export function WordSheet({ loc }: { loc: string }) {
  const j = useJariya();
  const [c = '', v = '', p = ''] = loc.split(':');
  const verseKey = `${c}:${v}`;
  const { verse, settled, error, refetch } = useVerse(verseKey);
  const word = verse?.words.find((w) => w.location === loc);
  const script = useReaderSettings((s) => s.script);
  const face = arabicFace(script);

  let body;
  if (word) {
    body = (
      <>
        <Text style={{ fontFamily: face.family, fontSize: 48 * face.sizeFactor, lineHeight: 48 * face.sizeFactor * face.lineRatio, textAlign: 'center', writingDirection: 'rtl', color: j.ink }}>
          {wordText(word, script)}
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
        <WordRootSection location={loc} />
        <WordLemmaSection location={loc} />
      </>
    );
  } else if (error) {
    body = <ErrorCard error={error} onRetry={refetch} />;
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
