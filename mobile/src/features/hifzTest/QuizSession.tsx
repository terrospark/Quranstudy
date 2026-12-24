import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { QuranText } from '../../ui/QuranText';
import { Icon } from '../../ui/icons';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Card } from '../../ui/primitives/Card';
import { quranLtr } from '../../ui/quranDirection';
import { initialQuizState, isAnswered, isLast, quizReducer } from '../practice/quiz';
import type { RecitePassage } from '../recite/useRecitePassage';
import { MushafAyah, MushafWordText, wordsOnly } from '../teacher/MushafAyah';
import { MushafFaceGroup } from '../reader/MushafFace';
import { mergeTallies, type AyahTally } from './grade';
import { HiddenWords, printed } from './HiddenWords';
import { ReciteRun } from './HifzTestSession';
import { buildQuiz, seededRandom, type FillBlankQuestion, type HifzQuestion, type NextAyahQuestion, type QuizAyah, type Rand } from './hifzQuiz';
import type { TestState } from './hifzTest';

const MAX_QUESTIONS = 5;

export interface QuizSessionProps {
  passage: RecitePassage;
  kind: 'nextAyah' | 'fillBlank';
  /** Every ayah of the passage's surah, as the API sent it (`textUthmani`). */
  surahAyat: QuizAyah[];
  /** For a repeatable quiz; by default each run is drawn fresh. */
  rand?: Rand;
  reciteReady: boolean;
  /** Called once after the last question, with at most one tally per ayah. */
  onDone: (tallies: AyahTally[]) => void;
  /** When the passage makes no question: a way back to choosing. */
  onBack?: () => void;
}

const verseKeyOf = (q: HifzQuestion): string => (q.kind === 'nextAyah' ? q.options[q.answer].verseKey : q.verseKey);

/** The prompt ayah as a TestState with only the blank hidden; once answered the word is shown. */
function blankState(q: FillBlankQuestion, answered: boolean): TestState {
  return {
    words: q.words,
    marks: q.words.map((_, i) => (i === q.blank && !answered ? 'hidden' : 'shown')),
    cursor: q.blank,
    unit: 'word',
    help: q.words.map(() => 0),
    complete: false,
    startedAt: 0,
  };
}

/** Every word is plain text, not a button to mark; the blank too once it is answered and shown. */
const plainWords = (q: FillBlankQuestion, answered: boolean): ReadonlySet<number> =>
  new Set(q.words.map((_, i) => i).filter((i) => answered || i !== q.blank));

/** An ayah of the quiz in its printed words. Its number is left out: it would give the answer away. */
function AyahText({ ayah, size, color }: { ayah: QuizAyah; size: number; color: string }) {
  if (ayah.verse) return <MushafAyah verse={wordsOnly(ayah.verse)} size={size} ink={color} align="start" asOne />;
  return (
    <QuranText maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.ayahText, { fontSize: size, color }]}>
      {ayah.text}
    </QuranText>
  );
}

/** `text` is what a screen reader says; `children` draws it in the given ink. */
function Option({ text, state, onPress, children }: { text: string; state: 'open' | 'right' | 'picked' | 'other'; onPress: () => void; children: (ink: string) => ReactNode }) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={text}
      accessibilityLanguage="ar"
      accessibilityState={{ selected: state === 'picked' || state === 'right', disabled: state !== 'open' }}
      accessibilityHint={state === 'right' ? copy.quizCorrect : undefined}
      onPress={onPress}
      style={[
        styles.option,
        { backgroundColor: j.card, borderColor: state === 'right' ? j.gold : j.outline, borderWidth: state === 'right' ? 2 : 1 },
        state === 'picked' && { backgroundColor: j.tintFill },
      ]}
    >
      <View style={styles.optionText}>{children(state === 'other' ? j.muted : j.ink)}</View>
      {state === 'right' ? <Icon name="check" color={j.goldText} size={20} /> : null}
    </Pressable>
  );
}

/** The one-ayah passage for reciting the answer. buildQuiz only asks for answers inside the passage, so null never happens in practice. */
function answerPassage(passage: RecitePassage, q: NextAyahQuestion): RecitePassage | null {
  const ayah = passage.ayat.find((a) => a.verseKey === q.options[q.answer].verseKey);
  return ayah ? { ...passage, from: ayah.number, to: ayah.number, ayat: [ayah] } : null;
}

/**
 * A short quiz on the passage: for each question one attempt, a gentle line saying whether it was
 * right (and the right choice marked when it was not), and a Next. The result is one tally per ayah
 * the answer belongs to. Texts are shown exactly as the API sent them.
 */
export function QuizSession({ passage, kind, surahAyat, rand, reciteReady, onDone, onBack }: QuizSessionProps) {
  const j = useJariya();
  // Built once per run: the questions must not change under the learner.
  const [questions] = useState(() =>
    buildQuiz(kind, passage, surahAyat, Math.min(MAX_QUESTIONS, passage.ayat.length), rand ?? seededRandom(Math.floor(Math.random() * 2 ** 31))),
  );
  const [state, dispatch] = useReducer(quizReducer, questions.length, initialQuizState);
  // The tally a recited answer earned, by question index (its words may have had help).
  const recited = useRef(new Map<number, AyahTally>());
  const [reciting, setReciting] = useState(false);
  const finished = useRef(false);

  useEffect(() => {
    if (!state.done || finished.current) return;
    finished.current = true;
    void haptics.complete();
    const tallies = questions.map((q, i): AyahTally => {
      const done = recited.current.get(i);
      if (done) return done;
      return { verseKey: verseKeyOf(q), words: 1, missed: state.picked[i] === q.answer ? 0 : 1, hinted: 0 };
    });
    onDone(mergeTallies(tallies));
  }, [state.done, state.picked, questions, onDone]);

  if (questions.length === 0) {
    return (
      <View style={styles.stack}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.ink }]}>
          {copy.hifzQuizTooShort}
        </Text>
        {onBack ? <ActionButton label={copy.hifzQuizBack} variant="filled" onPress={onBack} /> : null}
      </View>
    );
  }

  const q = questions[Math.min(state.index, questions.length - 1)];
  const answered = isAnswered(state);
  const picked = state.picked[state.index];
  const right = answered && picked === q.answer;
  const one = q.kind === 'nextAyah' && reciteReady ? answerPassage(passage, q) : null;

  const pick = (option: number) => {
    if (answered) return;
    void haptics.select();
    dispatch({ type: 'pick', option });
  };
  const optionState = (i: number): 'open' | 'right' | 'picked' | 'other' => {
    if (!answered) return 'open';
    if (i === q.answer) return 'right';
    return i === picked ? 'picked' : 'other';
  };

  return (
    <View style={styles.stack}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.progress, { color: j.soft }]}>
        {copy.hifzQuizProgress(state.index + 1, questions.length)}
      </Text>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.heading, { color: j.ink }]}>
        {q.kind === 'nextAyah' ? copy.hifzQuizNextAyah : copy.hifzQuizFillBlank}
      </Text>
      {q.kind === 'nextAyah' ? (
        <Card style={styles.prompt}>
          <AyahText ayah={q.prompt} size={26} color={j.ink} />
        </Card>
      ) : (
        <HiddenWords state={blankState(q, answered)} untested={plainWords(q, answered)} onPressWord={() => {}} pressHiddenToStart={false} />
      )}
      {reciting && one ? (
        <View key={state.index} style={styles.stack}>
          <ReciteRun
            passage={one}
            onDone={(tallies) => {
              if (tallies[0]) recited.current.set(state.index, tallies[0]);
              setReciting(false);
              dispatch({ type: 'pick', option: q.answer });
            }}
          />
          <ActionButton label={copy.cancel} variant="plain" onPress={() => setReciting(false)} />
        </View>
      ) : (
        <View key={state.index} style={styles.stack}>
          {q.kind === 'nextAyah'
            ? q.options.map((o, i) => (
                <Option key={`${i}:${o.text}`} text={o.text} state={optionState(i)} onPress={() => pick(i)}>
                  {(ink) => <AyahText ayah={o} size={24} color={ink} />}
                </Option>
              ))
            : (
              // Options in two faces would tell them apart by more than the word.
              <MushafFaceGroup words={q.options.map(printed)}>
                {q.options.map((o, i) => (
                  <Option key={`${i}:${o.text}`} text={o.text} state={optionState(i)} onPress={() => pick(i)}>
                    {(ink) => <MushafWordText word={printed(o)} size={24} color={ink} accessibilityLabel={null} />}
                  </Option>
                ))}
              </MushafFaceGroup>
            )}
          {one && !answered ? <ActionButton label={copy.hifzTestRevealRecite} variant="tinted" icon="mic" onPress={() => setReciting(true)} /> : null}
        </View>
      )}
      {answered ? (
        <View style={styles.stack}>
          <View accessibilityLiveRegion="polite">
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.ink }]}>
              {right ? copy.quizCorrect : copy.quizNotQuite}
            </Text>
          </View>
          <ActionButton
            label={isLast(state) ? copy.done : copy.quizNext}
            variant="filled"
            onPress={() => {
              void haptics.tick();
              setReciting(false);
              dispatch({ type: 'next' });
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  progress: { fontFamily: 'Inter-Medium', fontSize: 14, lineHeight: 20 },
  heading: { fontFamily: 'Inter-SemiBold', fontSize: 17, lineHeight: 24 },
  note: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 22 },
  prompt: { padding: 16 },
  ayahText: { ...quranLtr, writingDirection: 'rtl', textAlign: 'right' },
  option: { ...quranLtr, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 12, minHeight: 56, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  optionText: { flexShrink: 1 },
});
