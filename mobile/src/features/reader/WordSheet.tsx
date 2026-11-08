import { Pressable, ScrollView, Text, View } from 'react-native';
import { usePlayer } from '../../audio/player';
import { useJariya } from '../../theme/theme';
import { Shimmer } from '../../ui/Shimmer';
import { Icon } from './icons';
import { sheet } from './sheetStyles';
import { useVerse } from './useVerse';

/** Word study for the word at `loc` ("chapter:verse:position"). */
export function WordSheet({ loc }: { loc: string }) {
  const j = useJariya();
  const [c, v, p] = loc.split(':');
  const verseKey = `${c}:${v}`;
  const word = useVerse(verseKey)?.words.find((w) => w.location === loc);

  return (
    <ScrollView contentContainerStyle={sheet.body}>
      <Text style={[sheet.label, { color: j.muted }]}>{`Word ${p} · Ayah ${verseKey}`}</Text>
      {!word ? (
        <Shimmer width="100%" height={120} radius={16} />
      ) : (
        <>
          <Text style={{ fontFamily: 'AmiriQuran', fontSize: 48, lineHeight: 100, textAlign: 'center', writingDirection: 'rtl', color: j.ink }}>
            {word.textUthmani}
          </Text>
          <View style={{ gap: 4 }}>
            {word.transliteration.text !== '' && (
              <Text style={{ fontFamily: 'Inter-Regular', fontStyle: 'italic', fontSize: 16, color: j.muted }}>
                {word.transliteration.text}
              </Text>
            )}
            <Text style={[sheet.heading, { color: j.ink }]}>{word.translation.text}</Text>
          </View>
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
        </>
      )}
    </ScrollView>
  );
}
