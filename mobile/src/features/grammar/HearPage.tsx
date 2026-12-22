import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useVerseByKey } from '../../api/queries';
import type { Verse, Word } from '../../api/types';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useAnnounce } from '../../ui/a11y';
import { Icon } from '../../ui/icons';
import { quranLtr } from '../../ui/quranDirection';
import { MushafAyah } from '../teacher/MushafAyah';
import { AR, arLine } from './arabicFace';
import { verseKeyOf } from './quranWords';
import type { HearRound } from './soundPairs';

const say = (word: Word | undefined) => {
  if (word?.audioUrl) void usePlayer.getState().playWord(word.audioUrl);
};

/**
 * Two Quran words that differ in one letter, and one of them is heard: which? (ADR 0029). The
 * other pick says its own word, so the two sounds are heard against each other, which is the
 * exercise. Nothing is scored, and the way on is always open.
 */
export function HearPage({ rounds, onNext }: { rounds: readonly HearRound[]; onNext: () => void }) {
  const j = useJariya();
  const [r, setR] = useState(0);
  const round = rounds[r];
  if (!round) return null;
  const last = r === rounds.length - 1;
  return (
    <View testID="chapter-hear" style={styles.gap}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
        {copy.listenOf(r + 1, rounds.length)}
      </Text>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
        {copy.listenTitle}
      </Text>
      <Round key={r} round={round} onNext={() => (last ? onNext() : setR(r + 1))} />
    </View>
  );
}

function Round({ round, onNext }: { round: HearRound; onNext: () => void }) {
  const j = useJariya();
  const [one, two] = round.options;
  const queries = [useVerseByKey(verseKeyOf(one)), useVerseByKey(verseKeyOf(two))];
  const words = round.options.map((l, i) => queries[i].data?.words.find((w) => w.location === l && w.charType === 'word' && w.audioUrl));
  const [other, setOther] = useState(false);
  const [right, setRight] = useState(false);
  const ready = words.every((w) => w !== undefined);
  const heard = ready ? words[round.answer] : undefined;
  const url = heard?.audioUrl ?? null;
  const feedback = right ? `${copy.listenRight} ${copy.hearBoth}` : other ? copy.hearOther : ' ';
  useAnnounce(feedback);
  // The word is said once as soon as both can be seen; the speaker says it again.
  useEffect(() => {
    if (url) void usePlayer.getState().playWord(url);
  }, [url]);

  if (!ready) {
    const failed = queries.some((q, i) => q.isError || (q.data !== undefined && words[i] === undefined));
    return failed ? (
      <>
        <Text testID="hear-failed" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.soft }]}>
          {copy.hearFailed}
        </Text>
        <Pressable
          testID="hear-retry"
          accessibilityRole="button"
          onPress={() => queries.forEach((q, i) => words[i] === undefined && void q.refetch())}
          style={({ pressed }) => [styles.outline, { borderColor: j.gold }, pressed && styles.pressed]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: j.ink }]}>
            {copy.retry}
          </Text>
        </Pressable>
      </>
    ) : (
      <ActivityIndicator testID="hear-loading" color={j.gold} />
    );
  }

  const pick = (i: number) => {
    // Once it is known, either word can be tapped to hear the two side by side.
    if (right) return say(words[i]);
    if (i === round.answer) {
      void haptics.success();
      setRight(true);
      return;
    }
    void haptics.select();
    setOther(true);
    say(words[i]);
  };

  return (
    <>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.soft }]}>
        {copy.hearLetters}
      </Text>
      <View style={styles.letters}>
        {round.letters.map((l) => (
          <Text key={l} maxFontSizeMultiplier={1.4} style={[styles.letter, { color: j.goldText }]}>
            {l}
          </Text>
        ))}
      </View>
      <Pressable
        testID="hear-play"
        accessibilityRole="button"
        accessibilityLabel={copy.listenPlay}
        onPress={() => {
          void haptics.select();
          say(heard);
        }}
        style={({ pressed }) => [styles.big, { borderColor: j.gold, backgroundColor: pressed ? withAlpha(j.gold, 0.18) : j.bg }]}
      >
        <Icon name="sound" size={36} color={j.goldText} />
      </Pressable>
      <View style={styles.tiles}>
        {round.options.map((l, i) => {
          const verse = queries[i].data as Verse;
          const word = words[i] as Word;
          const mine = right && i === round.answer;
          return (
            // The word inside is the button a screen reader meets; the tile only widens where a finger may land.
            <Pressable
              key={l}
              testID={`hear-option-${i}`}
              accessible={false}
              onPress={() => pick(i)}
              style={[styles.tile, { borderColor: mine ? j.gold : j.cardBorder, backgroundColor: j.bg }]}
            >
              {mine ? (
                <View testID="hear-tick" style={[styles.tick, { backgroundColor: j.gold }]}>
                  <Icon name="check" size={14} color={j.bg} />
                </View>
              ) : null}
              <MushafAyah verse={{ ...verse, words: [word] }} size={36} speakGloss={right} onWordPress={() => pick(i)} />
              {right ? (
                <Text testID={`hear-meaning-${i}`} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, styles.centre, { color: j.ink }]}>
                  {word.translation?.text?.trim() ?? ''}
                </Text>
              ) : null}
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, styles.centre, { color: j.soft }]}>
                {copy.rungAyahKey(verseKeyOf(l))}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text
        testID="hear-feedback"
        accessibilityLiveRegion="polite"
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={[styles.body, styles.centre, { color: right ? j.goldText : j.soft }]}
      >
        {feedback}
      </Text>
      {right ? (
        <Pressable
          testID="hear-next"
          accessibilityRole="button"
          onPress={onNext}
          style={({ pressed }) => [styles.filled, { backgroundColor: j.buttonFill }, pressed && styles.pressed]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: j.buttonInk }]}>
            {copy.routePracticeNext}
          </Text>
        </Pressable>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 14 },
  title: { fontFamily: font.display, fontSize: 20, lineHeight: 26 },
  body: { fontFamily: font.ui, fontSize: 16, lineHeight: 23 },
  small: { fontFamily: font.ui, fontSize: 13, lineHeight: 19 },
  centre: { textAlign: 'center' },
  letters: { ...quranLtr, flexDirection: 'row-reverse', justifyContent: 'center', gap: 28 },
  letter: { fontFamily: AR, fontSize: 31, lineHeight: arLine(31), writingDirection: 'rtl' },
  big: { alignSelf: 'center', width: 84, height: 84, borderRadius: 42, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tick: { position: 'absolute', top: 8, right: 8, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    flexGrow: 1,
    flexBasis: 130,
    minHeight: 120,
    borderWidth: 1.5,
    borderRadius: 18,
    paddingHorizontal: 10,
    paddingVertical: 12,
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filled: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  outline: { minHeight: 48, borderRadius: 24, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  buttonText: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 22 },
  pressed: { opacity: 0.85 },
});
