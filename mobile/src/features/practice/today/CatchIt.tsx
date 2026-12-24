import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Word } from '../../../api/types';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { withAlpha } from '../../../theme/contrast';
import { useJariya } from '../../../theme/theme';
import { SfSymbol } from '../../../ui/native/Symbol';
import { ActionButton } from '../../../ui/primitives/ActionButton';
import { MushafFaceGroup } from '../../reader/MushafFace';
import { MushafWordText, WordButton } from '../../teacher/MushafAyah';
import { Ask, GameFooter, play, useScreenReader, type GameProps } from './GameParts';
import { catchOptions, meaningOf } from './round';

/**
 * Hear a word, tap it. Not marked: matching a sound to its letters does not show the meaning is
 * known. Without sound, or with a screen reader (which would speak the answer), the meaning asks.
 * `find` makes it Find it on cards, marked, for an ayah that has no other word to choose from.
 */
export function useCatchIt({ verse, word, others, onNext, secret, find }: GameProps & { others: readonly Word[]; secret: (word: Word) => boolean; find?: { again?: boolean; answered: boolean; onAnswer: (correct: boolean) => void } }) {
  const j = useJariya();
  const reader = useScreenReader();
  const [picked, setPicked] = useState<Word | null>(null);
  const [silent, setSilent] = useState(false);
  // Words of the same ayah come first: they share its page font, so nothing more is waited for.
  const options = useMemo(() => catchOptions(word, [...verse.words, ...others]), [verse, word, others]);
  const byMeaning = !!find || silent || reader === true || !word.audioUrl;
  const listens = !find && reader === false && !!word.audioUrl;
  useEffect(() => {
    if (listens) play(word);
    // Once, when the card opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listens]);

  const shown = !!picked || !!find?.answered;
  const press = (w: Word) => {
    if (shown) {
      play(w);
      return;
    }
    void haptics.select();
    setPicked(w);
    find?.onAnswer(w.location === word.location);
  };
  const missed = !!picked && picked.location !== word.location;
  const said = !shown ? null : !picked ? copy.todayLit(meaningOf(word)) : missed ? (secret(picked) ? copy.todayLit(meaningOf(word)) : copy.todayWrong(meaningOf(picked), meaningOf(word))) : copy.todayRight(meaningOf(word));

  return {
    body: (
      <>
        {/* Keeps its height with sound or without, so the words below never move. */}
        <View style={styles.prompt}>
          <Ask meaning={byMeaning ? meaningOf(word) : undefined} again={find?.again}>{byMeaning ? copy.todayFindAsk : copy.todayCatchAsk}</Ask>
          {find || !word.audioUrl || reader === true ? null : (
            <Pressable accessibilityRole="button" accessibilityLabel={copy.listenPlay} onPress={() => play(word)} style={({ pressed }) => [styles.sound, { backgroundColor: j.buttonFill }, pressed && styles.pressed]}>
              <SfSymbol name="sound" color={j.buttonInk} size={42} />
            </Pressable>
          )}
        </View>
        <MushafFaceGroup words={options} showing={word.location}>
          <View style={styles.grid}>
            {options.map((w) => {
              const lit = shown && w.location === word.location;
              const wrong = missed && w.location === picked?.location;
              return (
                <WordButton
                  word={w}
                  key={w.location}
                  testID={`catch-${w.location}`}
                  accessibilityRole="button"
                  accessibilityLabel={[w.textUthmani, lit ? copy.wordFrameMarked : wrong ? copy.wordFrameMissed : ''].filter(Boolean).join(', ')}
                  accessibilityLanguage={lit || wrong ? undefined : 'ar'}
                  onPress={() => press(w)}
                  style={[styles.option, { backgroundColor: lit ? withAlpha(j.accent, 0.16) : j.card, borderColor: lit ? j.accent : wrong ? j.soft : j.cardBorder }, wrong && styles.wrong]}
                >
                  <MushafWordText word={w} size={36} color={j.ink} accessibilityLabel={null} />
                </WordButton>
              );
            })}
          </View>
        </MushafFaceGroup>
      </>
    ),
    footer: <GameFooter said={said} word={word} ready={shown} onNext={onNext} before={byMeaning ? null : <ActionButton label={copy.todayCantListen} variant="plain" onPress={() => setSilent(true)} />} />,
  };
}

const styles = StyleSheet.create({
  prompt: { flexGrow: 1, minHeight: 200, justifyContent: 'center', alignItems: 'center', gap: 20 },
  sound: { width: 104, height: 104, borderRadius: 52, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  option: { flexBasis: '45%', flexGrow: 1, minHeight: 116, borderRadius: 20, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  wrong: { borderStyle: 'dashed' },
});
