import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Word } from '../../../api/types';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { withAlpha } from '../../../theme/contrast';
import { useJariya } from '../../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../../theme/type';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { Icon } from '../../../ui/icons';
import { MushafFaceGroup } from '../../reader/MushafFace';
import { MushafWordText, WordButton } from '../../teacher/MushafAyah';
import { Ask, GameFooter, play } from './GameParts';
import { meaningOf, pairWords, spread } from './round';

/** Matched: said by a mark as well as the colour, and the word stays as clear as before. */
const Done = ({ color }: { color: string }) => (
  <View style={styles.tick}>
    <Icon name="check" color={color} size={14} />
  </View>
);

/** The round's words beside their meanings: tap one of each. Not marked, and last, since it shows every meaning. */
export function usePairs({ words, onNext }: { words: readonly Word[]; onNext: () => void }) {
  const j = useJariya();
  const pairs = useMemo(() => pairWords(words), [words]);
  const meanings = useMemo(() => [...pairs].sort((a, b) => spread(`m${a.location}`) - spread(`m${b.location}`)), [pairs]);
  const [word, setWord] = useState<string | null>(null);
  const [meaning, setMeaning] = useState<string | null>(null);
  const [matched, setMatched] = useState<readonly string[]>([]);
  const [said, setSaid] = useState<string | null>(null);

  const settle = (w: string | null, m: string | null) => {
    if (!w || !m) {
      setWord(w);
      setMeaning(m);
      setSaid(null);
      void haptics.select();
      return;
    }
    setWord(null);
    setMeaning(null);
    if (w === m) {
      void haptics.success();
      setMatched((was) => (was.includes(w) ? was : [...was, w]));
      setSaid(null);
    } else {
      void haptics.warn();
      const tapped = pairs.find((p) => p.location === w);
      setSaid(tapped ? copy.todayPairOther(meaningOf(tapped)) : null);
    }
  };

  const cell = (id: string, on: boolean) => {
    const done = matched.includes(id);
    return [styles.cell, { backgroundColor: done ? withAlpha(j.accent, 0.1) : on ? withAlpha(j.accent, 0.16) : j.card, borderColor: on ? j.accent : done ? 'transparent' : j.cardBorder }];
  };

  return {
    body: (
      <>
        <Ask>{copy.todayPairsAsk}</Ask>
        <MushafFaceGroup words={pairs} showing="pairs">
          <View style={styles.rows}>
            {pairs.map((p, i) => {
              const m = meanings[i];
              const [wordDone, meaningDone] = [matched.includes(p.location), matched.includes(m.location)];
              return (
                <View key={p.location} style={styles.row}>
                  <Pressable
                    testID={`pair-meaning-${m.location}`}
                    accessibilityRole="button"
                    accessibilityLabel={[meaningOf(m), meaningDone && copy.todayPairDone].filter(Boolean).join(', ')}
                    accessibilityState={{ selected: meaning === m.location, disabled: meaningDone }}
                    disabled={meaningDone}
                    onPress={() => settle(word, m.location)}
                    style={cell(m.location, meaning === m.location)}
                  >
                    <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.meaning, { color: j.ink }]}>{meaningOf(m)}</Text>
                    {meaningDone ? <Done color={j.accent} /> : null}
                  </Pressable>
                  <WordButton
                    word={p}
                    testID={`pair-word-${p.location}`}
                    accessibilityRole="button"
                    accessibilityLabel={[p.textUthmani, wordDone && copy.todayPairDone].filter(Boolean).join(', ')}
                    accessibilityLanguage={wordDone ? undefined : 'ar'}
                    accessibilityState={{ selected: word === p.location, disabled: wordDone }}
                    disabled={wordDone}
                    onPress={() => {
                      play(p);
                      settle(p.location, meaning);
                    }}
                    style={cell(p.location, word === p.location)}
                  >
                    <MushafWordText word={p} size={32} color={j.ink} accessibilityLabel={null} />
                    {wordDone ? <Done color={j.accent} /> : null}
                  </WordButton>
                </View>
              );
            })}
          </View>
        </MushafFaceGroup>
      </>
    ),
    // Next is there from the start: Pairs is only practice.
    footer: <GameFooter said={said} ready onNext={onNext} />,
  };
}

const styles = StyleSheet.create({
  rows: { flexGrow: 1, justifyContent: 'center', gap: 10 },
  row: { flexGrow: 1, maxHeight: 108, flexDirection: 'row', gap: 10 },
  tick: { position: 'absolute', top: 7, end: 9 },
  cell: { flex: 1, minHeight: 68, borderRadius: 18, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, paddingVertical: 6 },
  meaning: { fontFamily: font.uiMedium, fontSize: 16, lineHeight: 22, textAlign: 'center' },
});
