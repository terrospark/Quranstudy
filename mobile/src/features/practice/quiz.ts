import type { QuizQuestion } from '../../api/vocab';

export interface QuizState {
  index: number;
  /** The option index picked for each question; null until answered. */
  picked: (number | null)[];
  done: boolean;
}

export type QuizAction = { type: 'pick'; option: number } | { type: 'next' };

export function initialQuizState(count: number): QuizState {
  return { index: 0, picked: Array<number | null>(count).fill(null), done: false };
}

/** One pick per question (locked once answered); Next on the last question ends the quiz. */
export function quizReducer(state: QuizState, action: QuizAction): QuizState {
  if (state.done) return state;
  switch (action.type) {
    case 'pick':
      if (state.picked[state.index] !== null) return state;
      return { ...state, picked: state.picked.map((p, i) => (i === state.index ? action.option : p)) };
    case 'next':
      if (state.picked[state.index] === null) return state;
      if (state.index === state.picked.length - 1) return { ...state, done: true };
      return { ...state, index: state.index + 1 };
  }
}

export const isAnswered = (state: QuizState): boolean => state.picked[state.index] !== null;
export const isLast = (state: QuizState): boolean => state.index === state.picked.length - 1;
export const answeredCount = (state: QuizState): number => state.picked.filter((p) => p !== null).length;
export const correctCount = (state: QuizState, questions: readonly QuizQuestion[]): number =>
  state.picked.filter((p, i) => p !== null && p === questions[i]?.answer).length;
