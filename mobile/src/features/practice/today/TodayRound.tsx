import { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { createReviewRequestId } from '../../../api/vocab';
import type { Verse, Word } from '../../../api/types';
import { usePlayer } from '../../../audio/player';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../../theme/type';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { ErrorCard } from '../../../ui/ErrorCard';
import { SfSymbol } from '../../../ui/native/Symbol';
import { ActionButton } from '../../../ui/primitives/ActionButton';
import { Shimmer } from '../../../ui/Shimmer';
import { MushafFaceGroup } from '../../reader/MushafFace';
import { MushafWordText } from '../../teacher/MushafAyah';
import { useCatchIt } from './CatchIt';
import { useFindIt } from './FindIt';
import { GameFrame, play, useLaterTap } from './GameParts';
import { usePairs } from './Pairs';
import { catchOptions, meaningOf, sameMeaning, stepsOf, type RoundWord } from './round';
import { useTodayStore, type SavedRound } from './todayStore';
import { useRoundVerses, useSendAnswers, useTodayRound, type RoundVerses } from './useTodayRound';

const isWord = (w: Word | undefined): w is Word => !!w && !!meaningOf(w);

/** Today's words: a few words of the Quran in three games. Keyed by Learner, so a round never changes hands. */
export function TodayRound({ learnerId, onClose }: { learnerId: string; onClose: () => void }) {
  const j = useJariya();
  const today = useTodayRound(learnerId);
  const { left } = useSendAnswers(learnerId);
  const verses = useRoundVerses(today.round?.words);
  useEffect(() => {
    usePlayer.getState().pause();
  }, []);

  if (today.phase === 'loading') {
    return <Loading onClose={onClose} />;
  }
  if (today.phase === 'error' && today.error) {
    return (
      <GameFrame onClose={onClose}>
        <ErrorCard error={today.error} message={copy.errorPractice} onRetry={today.retry} />
      </GameFrame>
    );
  }
  if (!today.round) {
    return (
      <GameFrame onClose={onClose}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.soft }]}>{copy.todayNone}</Text>
      </GameFrame>
    );
  }
  if (today.round.finished) return <RoundEnd round={today.round} verses={verses} unsent={left > 0} more={today.more} onMore={today.dealAgain} onClose={onClose} />;
  return <RoundStepScreen learnerId={learnerId} round={today.round} verses={verses} onClose={onClose} />;
}

function RoundStepScreen({ learnerId, round, verses, onClose }: { learnerId: string; round: SavedRound; verses: RoundVerses; onClose: () => void }) {
  const store = useTodayStore.getState();
  const steps = stepsOf(round.words, round.answers);
  const index = Math.min(round.step, steps.length - 1);
  const step = steps[index];
  const next = () => (index + 1 >= steps.length ? store.finish(learnerId) : store.goTo(learnerId, index + 1));
  const found = round.words.map(verses.wordOf).filter(isWord);
  const answered = step.game === 'find' && !step.again && !!round.answers[step.lemma];
  // An answer counts as this step done, so a missed word added at the end never moves the line back.
  const done = (index + (answered ? 1 : 0)) / steps.length;

  const all = round.words.every((w) => verses.verseOf(w) || verses.failed(w));
  if (step.game === 'pairs') {
    // Until every ayah is here or has failed, the pairs would change under the finger.
    if (!all) return <Loading onClose={onClose} done={done} />;
    if (found.length < 2) return <Missing key={index} onClose={onClose} done={done} onNext={next} />;
    return <PairsStep onClose={onClose} done={done} words={found} onNext={next} />;
  }

  const target = round.words.find((w) => w.lemma === step.lemma) as RoundWord;
  const verse = verses.verseOf(target);
  const word = verses.wordOf(target);
  if (!verse) {
    const error = verses.failed(target);
    return error ? <Missing key={index} onClose={onClose} done={done} error={error} onRetry={() => verses.retry(target)} onNext={next} /> : <Loading onClose={onClose} done={done} />;
  }
  if (!isWord(word)) return <Missing key={index} onClose={onClose} done={done} onNext={next} />;
  // Still to be asked and marked: by place, or by another word that reads or means the same.
  const secret = (w: Word) =>
    round.words.some((r) => {
      const own = verses.wordOf(r);
      return r.lemma !== step.lemma && !round.answers[r.lemma] && (r.location === w.location || (!!own && (own.textUthmani === w.textUthmani || sameMeaning(meaningOf(own), meaningOf(w)))));
    });
  const common = { onClose, done, verse, word, secret, onNext: next };
  // The second try at a missed word is practice; the first answer is the one that counts.
  const onAnswer = (correct: boolean) => {
    if (step.game === 'find' && !step.again) store.answer(learnerId, step.lemma, correct, createReviewRequestId());
  };
  // An ayah of one word has nothing to choose from without the round's other ayat, and a tap on it would show nothing.
  const alone = catchOptions(word, verse.words).length < 2;
  if (alone && catchOptions(word, found).length < 2) {
    if (!all) return <Loading onClose={onClose} done={done} />;
    const late = round.words.find((w) => verses.failed(w));
    if (late) return <Missing key={index} onClose={onClose} done={done} error={verses.failed(late) ?? undefined} onRetry={() => verses.retry(late)} onNext={next} />;
    if (step.game === 'find') return <Missing key={index} onClose={onClose} done={done} onNext={next} />;
  }
  if (step.game === 'catch') return <CatchStep key={index} {...common} others={found} />;
  if (alone) return <CatchStep key={index} {...common} others={found} find={{ again: step.again, answered, onAnswer }} />;
  return (
    <FindStep
      key={index}
      {...common}
      again={step.again}
      answered={answered}
      onAnswer={onAnswer}
    />
  );
}

interface StepProps {
  onClose: () => void;
  done: number;
  onNext: () => void;
}
type WordStep = StepProps & { verse: Verse; word: Word; secret: (word: Word) => boolean };

function FindStep({ onClose, done, ...game }: WordStep & { again?: boolean; answered: boolean; onAnswer: (correct: boolean) => void }) {
  const { body, footer } = useFindIt(game);
  return <GameFrame onClose={onClose} done={done} footer={footer}>{body}</GameFrame>;
}

function CatchStep({ onClose, done, others, ...game }: WordStep & Pick<Parameters<typeof useCatchIt>[0], 'others' | 'find'>) {
  // The choices are fixed when the card opens; an ayah that lands later must not change them.
  const fixed = useMemo(() => others, []); // eslint-disable-line react-hooks/exhaustive-deps
  const { body, footer } = useCatchIt({ ...game, others: fixed });
  return <GameFrame onClose={onClose} done={done} footer={footer}>{body}</GameFrame>;
}

function PairsStep({ onClose, done, words, onNext }: StepProps & { words: readonly Word[] }) {
  const fixed = useMemo(() => words, []); // eslint-disable-line react-hooks/exhaustive-deps
  const { body, footer } = usePairs({ words: fixed, onNext: useLaterTap(onNext) });
  return <GameFrame onClose={onClose} done={done} footer={footer}>{body}</GameFrame>;
}

export function Loading({ onClose, done }: { onClose: () => void; done?: number }) {
  return (
    <GameFrame onClose={onClose} done={done}>
      <View accessible accessibilityRole="progressbar" accessibilityLabel={copy.grammarLoading}>
        <Shimmer width="100%" height={360} radius={24} />
      </View>
    </GameFrame>
  );
}

/** A word that did not come: try again, or go on without it. It is not marked. */
function Missing({ onClose, done, error, onRetry, onNext }: StepProps & { error?: Error; onRetry?: () => void }) {
  const j = useJariya();
  const go = useLaterTap(onNext);
  return (
    <GameFrame onClose={onClose} done={done} footer={<ActionButton label={copy.quizNext} variant={error ? 'tinted' : 'filled'} onPress={go} />}>
      {error && onRetry ? (
        <ErrorCard error={error} message={copy.todayNoWord} onRetry={onRetry} />
      ) : (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.soft }]}>{copy.todayNoWord}</Text>
      )}
    </GameFrame>
  );
}

/** The end: the words met, what they mean here, and which come back soon. No score. */
function RoundEnd({ round, verses, unsent, more, onMore, onClose }: { round: SavedRound; verses: RoundVerses; unsent: boolean; more: boolean; onMore: () => void; onClose: () => void }) {
  const j = useJariya();
  const close = useLaterTap(onClose);
  const again = useLaterTap(onMore);
  const met = round.words.flatMap((w) => {
    const word = verses.wordOf(w);
    return isWord(word) ? [{ word, soon: round.answers[w.lemma]?.correct === false }] : [];
  });
  return (
    <GameFrame
      onClose={onClose}
      footer={
        <View style={styles.endButtons}>
          <ActionButton label={copy.done} variant="filled" onPress={close} />
          {more ? <ActionButton label={copy.todayMore} variant="plain" onPress={again} /> : null}
        </View>
      }
    >
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.endTitle, { color: j.ink }]}>{copy.todayEnd}</Text>
      {unsent ? <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.soft }]}>{copy.todayWaiting}</Text> : null}
      <MushafFaceGroup words={met.map((m) => m.word)} showing="end">
        <View style={[styles.list, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
          {met.map(({ word, soon }, i) => (
            <View key={word.location} style={[styles.item, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: j.cardBorder }]}>
              <View style={styles.itemText}>
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.itemMeaning, { color: j.ink }]}>{meaningOf(word)}</Text>
                {soon ? <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.soon, { color: j.soft }]}>{copy.todaySoon}</Text> : null}
              </View>
              <MushafWordText word={word} size={32} color={j.ink} />
              {word.audioUrl ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`${copy.listen}, ${meaningOf(word)}`} onPress={() => play(word)} style={[styles.hear, { backgroundColor: j.tintFill }]}>
                  <SfSymbol name="sound" color={j.tintInk} size={20} />
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      </MushafFaceGroup>
    </GameFrame>
  );
}

const styles = StyleSheet.create({
  note: { fontFamily: 'Inter-Regular', fontSize: 16, lineHeight: 23, textAlign: 'center' },
  endTitle: { fontFamily: 'Fraunces-SemiBold', fontSize: 26, lineHeight: 34, textAlign: 'center' },
  endButtons: { gap: 4, width: '100%', maxWidth: 600, alignSelf: 'center' },
  list: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, paddingVertical: 8 },
  hear: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  itemText: { flex: 1, gap: 2 },
  itemMeaning: { fontFamily: font.uiMedium, fontSize: 16, lineHeight: 22 },
  soon: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
});
