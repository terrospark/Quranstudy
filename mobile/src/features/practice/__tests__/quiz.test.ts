import { answeredCount, correctCount, initialQuizState, isAnswered, isLast, quizReducer } from '../quiz';
import type { QuizQuestion } from '../../../api/vocab';

const q = (answer: number): QuizQuestion => ({
  lemma: 'l',
  location: '1:1:1',
  pos: 'N',
  gloss: 'g',
  prompt: 'p',
  options: ['a', 'b', 'c', 'd'],
  answer,
  state: 'new',
});
const questions = [q(0), q(2)];

describe('initialQuizState', () => {
  it('starts at the first question with every answer unpicked', () => {
    expect(initialQuizState(2)).toEqual({ index: 0, picked: [null, null], done: false });
  });
});

describe('quizReducer', () => {
  it('picking an option records it and locks further picks', () => {
    let state = initialQuizState(2);
    state = quizReducer(state, { type: 'pick', option: 1 });
    expect(state.picked).toEqual([1, null]);
    state = quizReducer(state, { type: 'pick', option: 3 });
    expect(state.picked).toEqual([1, null]);
  });

  it('next does nothing until the current question is answered', () => {
    let state = initialQuizState(2);
    state = quizReducer(state, { type: 'next' });
    expect(state.index).toBe(0);
  });

  it('next advances once answered', () => {
    let state = initialQuizState(2);
    state = quizReducer(state, { type: 'pick', option: 0 });
    state = quizReducer(state, { type: 'next' });
    expect(state.index).toBe(1);
    expect(state.done).toBe(false);
  });

  it('next on the last question ends the quiz instead of advancing', () => {
    let state = initialQuizState(1);
    state = quizReducer(state, { type: 'pick', option: 0 });
    state = quizReducer(state, { type: 'next' });
    expect(state.done).toBe(true);
    expect(state.index).toBe(0);
  });
});

describe('helpers', () => {
  it('isAnswered and isLast reflect the current position', () => {
    let state = initialQuizState(2);
    expect(isAnswered(state)).toBe(false);
    expect(isLast(state)).toBe(false);
    state = quizReducer(state, { type: 'pick', option: 0 });
    expect(isAnswered(state)).toBe(true);
    state = quizReducer(state, { type: 'next' });
    expect(isLast(state)).toBe(true);
  });

  it('correctCount and answeredCount count against the real questions', () => {
    let state = initialQuizState(2);
    state = quizReducer(state, { type: 'pick', option: 0 }); // question 0's answer is 0: correct
    state = quizReducer(state, { type: 'next' });
    state = quizReducer(state, { type: 'pick', option: 1 }); // question 1's answer is 2: wrong
    expect(correctCount(state, questions)).toBe(1);
    expect(answeredCount(state)).toBe(2);
  });
});
