import { useEffect, useRef, useState } from 'react';
import { useActiveLearnerId } from '../../api/queries';
import type { QuizMode, QuizQuestion } from '../../api/vocab';
import { useAnswerWord, useQuizQuestions } from '../../api/vocab';
import { usePlayer } from '../../audio/player';
import { haptics } from '../../haptics';
import { correctCount, initialQuizState, isAnswered, quizReducer, type QuizState } from './quiz';
import { useWordAudioUrl } from './useWordAudioUrl';

export interface QuizParams {
  mode: QuizMode;
  count: number;
  chapter?: number;
  from?: number;
  to?: number;
}

/** What the quiz screen draws, one phase at a time; both the React Native and SwiftUI screens render this. */
export type QuizView =
  | { phase: 'nolearner' }
  | { phase: 'loading' }
  | { phase: 'empty' }
  | { phase: 'error'; error: Error; retry: () => void }
  | { phase: 'summary'; correct: number; total: number; masteredCount: number; practiceAgain: () => void }
  | {
      phase: 'question';
      index: number;
      total: number;
      question: QuizQuestion;
      /** The option chosen for this question, or null until answered. */
      picked: number | null;
      answered: boolean;
      /** The prompt is the Arabic lemma (meaning, audio, review); otherwise the gloss. */
      arabicPrompt: boolean;
      /** Audio mode only: the word's recording, null when it has none; undefined in other modes. */
      audioUrl: string | null | undefined;
      pick: (option: number) => void;
      next: () => void;
      /** This answer did not reach the server; `retrySave` sends it again. */
      saveFailed: boolean;
      retrySave: () => void;
      playAudio: () => void;
    };

/**
 * One vocabulary quiz: the questions, the reducer state, each answer sent to the server (a failure
 * is kept so it can be retried), the mastered count and the audio of an audio question. Pauses the
 * chapter player, as review does.
 */
export function useQuizSession({ mode, count, chapter, from, to }: QuizParams): QuizView {
  const learnerId = useActiveLearnerId();
  const questions = useQuizQuestions(learnerId, { mode, count, chapter, from, to }, !!learnerId);
  const answer = useAnswerWord(learnerId);
  const [state, setState] = useState<QuizState | null>(null);
  const [masteredCount, setMasteredCount] = useState(0);
  const [failed, setFailed] = useState<Set<string>>(new Set());
  // The question already answered, so two taps in one tick send one answer.
  const answeredAt = useRef(-1);
  // Lemmas whose save is in flight, so Retry cannot send the same answer twice.
  const saving = useRef(new Set<string>());
  // "Practice again" is fetching a new set; the old questions must not show meanwhile.
  const [restarting, setRestarting] = useState(false);

  useEffect(() => {
    usePlayer.getState().pause();
  }, []);

  const list = questions.data ?? [];
  if (state === null && questions.data && !restarting) setState(initialQuizState(questions.data.length));

  const current = state ? list[state.index] : undefined;
  const audioUrl = useWordAudioUrl(mode === 'audio' ? (current?.location ?? null) : null);
  const playedKey = useRef<string | null>(null);
  useEffect(() => {
    if (mode === 'audio' && current && audioUrl && playedKey.current !== current.location) {
      playedKey.current = current.location;
      void usePlayer.getState().playWord(audioUrl);
    }
  }, [mode, current, audioUrl]);

  // Each call settles on its own promise, so an answer still saving when the next is sent is not lost.
  const sendAnswer = (lemma: string, correct: boolean) => {
    if (saving.current.has(lemma)) return;
    saving.current.add(lemma);
    answer.mutateAsync({ lemma, correct }).then(
      (res) => {
        saving.current.delete(lemma);
        setFailed((s) => (s.has(lemma) ? new Set([...s].filter((l) => l !== lemma)) : s));
        if (res.state === 'mastered') setMasteredCount((n) => n + 1);
      },
      () => {
        saving.current.delete(lemma);
        void haptics.warn();
        setFailed((s) => new Set(s).add(lemma));
      },
    );
  };

  if (!learnerId) return { phase: 'nolearner' };
  if (questions.error) return { phase: 'error', error: questions.error, retry: () => void questions.refetch() };
  if (!questions.data || !state || restarting) return { phase: 'loading' };
  if (list.length === 0) return { phase: 'empty' };
  if (state.done) {
    return {
      phase: 'summary',
      correct: correctCount(state, list),
      total: list.length,
      masteredCount,
      practiceAgain: () => {
        setState(null);
        setMasteredCount(0);
        setFailed(new Set());
        playedKey.current = null;
        answeredAt.current = -1;
        saving.current.clear();
        setRestarting(true);
        void Promise.resolve(questions.refetch()).finally(() => setRestarting(false));
      },
    };
  }

  const question = current!;
  const picked = state.picked[state.index];
  return {
    phase: 'question',
    index: state.index,
    total: list.length,
    question,
    picked,
    answered: isAnswered(state),
    arabicPrompt: mode !== 'word',
    audioUrl: mode === 'audio' ? audioUrl : undefined,
    pick: (option) => {
      if (answeredAt.current === state.index || picked !== null) return;
      answeredAt.current = state.index;
      setState(quizReducer(state, { type: 'pick', option }));
      sendAnswer(question.lemma, option === question.answer);
    },
    next: () => setState(quizReducer(state, { type: 'next' })),
    saveFailed: failed.has(question.lemma),
    retrySave: () => {
      if (picked !== null) sendAnswer(question.lemma, picked === question.answer);
    },
    playAudio: () => {
      if (audioUrl) void usePlayer.getState().playWord(audioUrl);
    },
  };
}
