import { memo, useMemo } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { copy } from '../../copy';
import { arabicLineHeight } from '../../theme/arabicLine';
import { retryAmber } from '../../theme/accents';
import { blend, withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { arabicA11y } from '../../ui/a11y';
import { quranLtr } from '../../ui/quranDirection';
import type { ReciteView } from './useReciteSession';

/** The colours the recite words and controls are drawn in. */
export interface ReciteTones {
  card: string;
  outline: string;
  ink: string;
  soft: string;
  gold: string;
  goldText: string;
  tintFill: string;
  tintInk: string;
  buttonFill: string;
  buttonInk: string;
  amber: string;
}

/** The theme's own recite colours, with any of `over` in their place. */
export function useReciteTones(over?: Partial<ReciteTones>): ReciteTones {
  const j = useJariya();
  const amber = retryAmber(j);
  return useMemo(
    () => ({
      card: j.card,
      outline: j.outline,
      ink: j.ink,
      soft: j.soft,
      gold: j.gold,
      goldText: j.goldText,
      tintFill: j.tintFill,
      tintInk: j.tintInk,
      buttonFill: j.buttonFill,
      buttonInk: j.buttonInk,
      amber,
      ...over,
    }),
    // `over` is compared by its values so a fresh object each render costs nothing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [j, amber, over && Object.values(over).join('|')],
  );
}

/** The two lines under the words: where the learner is, then what that means. */
export function reciteStatus(view: ReciteView, ayat: number): { title: string; sub: string; slips: string | null } {
  const help = view.helped > 0 ? copy.reciteHelped(view.helped) : copy.reciteNoHelp;
  // Slips sit beside the helped count, and only when the learner is not mid-recitation.
  const slips = view.slips > 0 ? copy.reciteSlips(view.slips) : null;
  if (view.complete) return { title: copy.reciteAllDone(ayat), sub: help, slips };
  if (view.listening) return { title: copy.reciteListening, sub: copy.reciteProgress(view.said, view.total), slips: null };
  // Listening ended by itself, or never began: say so, and that one tap carries on.
  if (view.stopNote) {
    const title =
      view.stopNote === 'interrupted'
        ? copy.reciteStopInterrupted
        : view.stopNote === 'quiet'
          ? copy.reciteStopQuiet
          : view.stopNote === 'start-failed'
            ? copy.reciteStartFailed
            : copy.reciteStopped;
    return { title, sub: view.said === 0 ? copy.reciteTapMic : help, slips };
  }
  if (view.said === 0) return { title: copy.reciteReady, sub: copy.reciteTapMic, slips };
  return { title: copy.reciteProgress(view.said, view.total), sub: help, slips };
}

/** Why the microphone is not offered, in words, or null when it is. */
export function reciteBlocked(support: ReciteView['support']): string | null {
  if (support === 'unavailable') return copy.reciteUnavailable;
  if (support === 'denied') return copy.reciteDenied;
  return null;
}

export const openPhoneSettings = () => void Linking.openSettings();

const WORD_SIZE = 28;

type ReciteWord = ReciteView['words'][number];

/** The words of one ayah, in the order said, with their index in the whole passage. */
type AyahGroup = { ayah: number; words: { word: ReciteWord; i: number }[]; sig: string };

function groupByAyah(words: ReciteView['words']): AyahGroup[] {
  const ayat: AyahGroup[] = [];
  words.forEach((word, i) => {
    const last = ayat[ayat.length - 1];
    const mark = `${word.key}:${word.state}${word.slipped ? '!' : ''};`;
    if (last && last.ayah === word.ayah) {
      last.words.push({ word, i });
      last.sig += mark;
    } else ayat.push({ ayah: word.ayah, words: [{ word, i }], sig: mark });
  });
  return ayat;
}

const sameTones = (a: ReciteTones, b: ReciteTones) =>
  (Object.keys(a) as (keyof ReciteTones)[]).every((k) => a[k] === b[k]);

/**
 * One ayah's card. Recitation changes one word at a time, so a card whose words have not changed
 * is not drawn again: only the ayah being recited does any work as words light up.
 */
const AyahWords = memo(
  function AyahWords({ group, tones }: { group: AyahGroup; tones: ReciteTones }) {
    const height = arabicLineHeight(WORD_SIZE);
    return (
      <View
        testID={`recite-ayah-${group.ayah}`}
        style={[styles.ayahCard, { backgroundColor: tones.card, borderColor: tones.outline }]}
      >
        <View style={styles.words}>
          {group.words.map(({ word, i }) => {
            // A word to say again stays hidden, in a dashed amber box, and is named as such.
            if (word.state === 'retry') {
              return (
                <View
                  key={word.key}
                  accessible
                  accessibilityLabel={copy.reciteRetryWord(i + 1)}
                  style={[
                    styles.blankBox,
                    {
                      height: height - 16,
                      backgroundColor: blend(withAlpha(tones.amber, 0.18), solidCard(tones.card)),
                      borderWidth: 2,
                      borderStyle: 'dashed',
                      borderColor: tones.amber,
                    },
                  ]}
                />
              );
            }
            if (word.state === 'hidden' || word.state === 'current') {
              const current = word.state === 'current';
              return (
                <View
                  key={word.key}
                  accessible
                  accessibilityLabel={current ? copy.reciteCurrentWord(i + 1) : copy.reciteHiddenWord(i + 1)}
                  style={[
                    styles.blankBox,
                    { height: height - 16, backgroundColor: tones.tintFill },
                    current && { borderWidth: 2, borderColor: tones.gold },
                  ]}
                />
              );
            }
            // A word recited for the learner after three wrong tries: shown in gold, boxed, waiting to be said.
            const correcting = word.state === 'correcting';
            const helped = word.state === 'helped' || correcting;
            return (
              <View
                key={word.key}
                testID={correcting ? 'recite-correcting' : undefined}
                style={[
                  styles.word,
                  helped && { borderBottomWidth: 2, borderStyle: 'dotted', borderBottomColor: tones.goldText },
                  correcting && { borderWidth: 2, borderColor: tones.gold, borderRadius: 8, paddingHorizontal: 4 },
                ]}
              >
                <Text
                  {...arabicA11y}
                  accessibilityLabel={
                    correcting
                      ? `${word.text}, ${copy.reciteCorrectWord(i + 1)}`
                      : helped
                        ? `${word.text}, ${copy.reciteHelpedWord}`
                        : undefined
                  }
                  maxFontSizeMultiplier={MAX_FONT_SCALE}
                  style={[styles.arabic, { color: helped ? tones.goldText : tones.ink, lineHeight: height }]}
                >
                  {word.text}
                </Text>
              </View>
            );
          })}
          <View
            testID={`recite-ayah-number-${group.ayah}`}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[styles.ayahNumber, { borderColor: tones.gold }]}
          >
            <Text maxFontSizeMultiplier={1.3} style={[styles.ayahNumberText, { color: tones.tintInk }]}>
              {group.ayah}
            </Text>
          </View>
        </View>
      </View>
    );
  },
  (a, b) => a.group.ayah === b.group.ayah && a.group.sig === b.group.sig && sameTones(a.tones, b.tones),
);

/** A card colour with any transparency dropped, so tints blended onto it stay opaque. */
const solidCard = (c: string) => (c.length === 9 && c.startsWith('#') ? c.slice(0, 7) : c);

/**
 * The passage as words and blanks, right to left, one card per ayah closed by its number in a
 * gold ring. A word that has not been said is a tinted box with no Arabic behind it; the next one
 * to say also has a gold outline, so the difference is shape as well as colour. Text is shown
 * exactly as the API sent it.
 */
export function ReciteWords({ words, tones: over }: { words: ReciteView['words']; tones?: Partial<ReciteTones> }) {
  const tones = useReciteTones(over);
  const ayat = useMemo(() => groupByAyah(words), [words]);
  return (
    <View style={styles.ayat}>
      {ayat.map((group) => (
        <AyahWords key={group.ayah} group={group} tones={tones} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  ayat: { gap: 12 },
  ayahCard: { borderRadius: 24, borderWidth: 1, paddingTop: 10, paddingBottom: 14, paddingHorizontal: 12 },
  words: { ...quranLtr, flexDirection: 'row-reverse', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, rowGap: 8 },
  word: { paddingHorizontal: 8 },
  arabic: { fontFamily: 'AmiriQuran', fontSize: WORD_SIZE, writingDirection: 'rtl', textAlign: 'center' },
  blankBox: { width: 64, borderRadius: 14 },
  ayahNumber: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  ayahNumberText: { fontFamily: 'Inter-SemiBold', fontSize: 13, lineHeight: 16 },
});
