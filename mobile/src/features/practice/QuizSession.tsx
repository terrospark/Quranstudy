import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useActiveLearnerId } from '../../api/queries';
import type { QuizMode } from '../../api/vocab';
import { useAnswerWord, useQuizQuestions } from '../../api/vocab';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { SandButton } from '../../ui/sand/SandButton';
import { Shimmer } from '../../ui/Shimmer';
import { QuizCard } from './QuizCard';
import { QuizSummary } from './QuizSummary';
import { correctCount, initialQuizState, isAnswered, quizReducer, type QuizState } from './quiz';
import { useWordAudioUrl } from './useWordAudioUrl';

interface Props {
  mode: QuizMode;
  count: number;
  chapter?: number;
  from?: number;
  to?: number;
  onClose: () => void;
}

function Frame({ onClose, progress, children }: { onClose: () => void; progress?: string; children: ReactNode }) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={copy.readerClose} onPress={onClose} style={styles.close}>
          <Text style={[styles.closeText, { color: j.accent }]}>{copy.readerClose}</Text>
        </Pressable>
        {progress && (
          <Text maxFontSizeMultiplier={1.3} style={[styles.progress, { color: j.soft }]}>
            {progress}
          </Text>
        )}
        <View style={styles.close} />
      </View>
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>{children}</ScrollView>
    </View>
  );
}

/**
 * One vocabulary quiz: meaning, word, audio or review. Pauses the chapter player (as review
 * does), answers each pick to the server, and ends with the summary.
 */
export function QuizSession({ mode, count, chapter, from, to, onClose }: Props) {
  const j = useJariya();
  const learnerId = useActiveLearnerId();
  const questions = useQuizQuestions(learnerId, { mode, count, chapter, from, to }, !!learnerId);
  const answer = useAnswerWord(learnerId);
  const [state, setState] = useState<QuizState | null>(null);
  const [masteredCount, setMasteredCount] = useState(0);
  /** Lemmas whose answer failed to save, so the question can offer a retry (mirrors ReviewSession). */
  const [failed, setFailed] = useState<Set<string>>(new Set());

  useEffect(() => {
    usePlayer.getState().pause();
  }, []);

  const list = questions.data ?? [];
  if (state === null && questions.data) setState(initialQuizState(questions.data.length));

  const current = state ? list[state.index] : undefined;
  const audioUrl = useWordAudioUrl(mode === 'audio' ? (current?.location ?? null) : null);
  const playedKey = useRef<string | null>(null);
  useEffect(() => {
    if (mode === 'audio' && current && audioUrl && playedKey.current !== current.location) {
      playedKey.current = current.location;
      void usePlayer.getState().playWord(audioUrl);
    }
  }, [mode, current, audioUrl]);

  const restart = () => {
    setState(null);
    setMasteredCount(0);
    playedKey.current = null;
    void questions.refetch();
  };

  /** Sends one answer; a failure warns and leaves the lemma in `failed` for Retry to clear. */
  const sendAnswer = (lemma: string, correct: boolean) => {
    answer.mutate(
      { lemma, correct },
      {
        onSuccess: (res) => {
          setFailed((s) => (s.has(lemma) ? new Set([...s].filter((l) => l !== lemma)) : s));
          if (res.state === 'mastered') setMasteredCount((n) => n + 1);
        },
        onError: () => {
          void haptics.warn();
          setFailed((s) => new Set(s).add(lemma));
        },
      },
    );
  };
  const pick = (option: number) => {
    if (!state || !current) return;
    setState(quizReducer(state, { type: 'pick', option }));
    sendAnswer(current.lemma, option === current.answer);
  };
  const retry = () => {
    if (!state || !current) return;
    const picked = state.picked[state.index];
    if (picked === null) return;
    sendAnswer(current.lemma, picked === current.answer);
  };
  const next = () => state && setState(quizReducer(state, { type: 'next' }));

  if (!learnerId) {
    return (
      <Frame onClose={onClose}>
        <Text style={[styles.nothing, { color: j.soft }]}>{copy.quizNothing}</Text>
      </Frame>
    );
  }
  if (questions.error) {
    return (
      <Frame onClose={onClose}>
        <ErrorCard error={questions.error} onRetry={() => void questions.refetch()} />
      </Frame>
    );
  }
  if (!questions.data || !state) {
    return (
      <Frame onClose={onClose}>
        <View accessible accessibilityLabel="Loading" accessibilityRole="progressbar">
          <Shimmer width="100%" height={260} radius={20} />
        </View>
      </Frame>
    );
  }
  if (list.length === 0) {
    return (
      <Frame onClose={onClose}>
        <Text style={[styles.nothing, { color: j.soft }]}>{copy.quizNothing}</Text>
      </Frame>
    );
  }
  if (state.done) {
    return (
      <Frame onClose={onClose}>
        <QuizSummary
          correct={correctCount(state, list)}
          total={list.length}
          masteredCount={masteredCount}
          onDone={onClose}
          onPracticeAgain={restart}
        />
      </Frame>
    );
  }

  return (
    <Frame onClose={onClose} progress={`${state.index + 1} of ${list.length}`}>
      <QuizCard
        question={current!}
        picked={state.picked[state.index]}
        onPick={pick}
        arabicPrompt={mode !== 'word'}
        audioUrl={mode === 'audio' ? audioUrl : undefined}
        onPlayAudio={() => audioUrl && void usePlayer.getState().playWord(audioUrl)}
      />
      {current && failed.has(current.lemma) && (
        <View style={styles.saveFailed}>
          <Text style={[styles.saveFailedText, { color: j.error }]}>{copy.quizSaveFailed}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={copy.quizRetry} onPress={retry} style={styles.retryButton}>
            <Text style={[styles.retryText, { color: j.accent }]}>{copy.quizRetry}</Text>
          </Pressable>
        </View>
      )}
      {isAnswered(state) && <SandButton label={copy.quizNext} variant="filled" onPress={next} />}
    </Frame>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, minHeight: 52 },
  close: { minHeight: 44, minWidth: 64, justifyContent: 'center', paddingHorizontal: 8 },
  closeText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  progress: { fontFamily: 'Inter-Medium', fontSize: 15 },
  body: { gap: 20, paddingTop: 8, paddingHorizontal: 20 },
  nothing: { fontFamily: 'Inter-Regular', fontSize: 16, textAlign: 'center', marginTop: 40 },
  saveFailed: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  saveFailedText: { fontFamily: 'Inter-Regular', fontSize: 14 },
  retryButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  retryText: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
});
