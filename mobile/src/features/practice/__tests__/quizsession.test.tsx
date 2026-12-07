import type { ReactElement } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useActiveLearnerId, useVerses } from '../../../api/queries';
import { useAnswerWord, useQuizQuestions, type QuizQuestion } from '../../../api/vocab';
import { usePlayer } from '../../../audio/player';
import { copy } from '../../../copy';
import { contrastRatio } from '../../prayer/colours';
import { palette } from '../../../theme/palettes';
import { QuizSession } from '../QuizSession';

jest.mock('../../../api/queries', () => ({ useActiveLearnerId: jest.fn(), useVerses: jest.fn() }));
jest.mock('../../../api/vocab', () => ({
  ...jest.requireActual('../../../api/vocab'),
  useQuizQuestions: jest.fn(),
  useAnswerWord: jest.fn(),
}));
jest.mock('../../../audio/player', () => ({ usePlayer: { getState: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), warn: jest.fn() } }));
jest.mock('../../../ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: true, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const wrap = (el: ReactElement) => <SafeAreaProvider initialMetrics={{ frame, insets }}>{el}</SafeAreaProvider>;

const pause = jest.fn();
const playWord = jest.fn();
const q = (lemma: string, answer: number, options: string[]): QuizQuestion => ({
  lemma,
  location: `2:${answer + 1}:1`,
  pos: 'N',
  gloss: options[answer]!,
  prompt: lemma,
  options,
  answer,
  state: 'new',
});
const questions = [q('كِتَاب', 0, ['book', 'light', 'mercy', 'guidance']), q('نُور', 1, ['book', 'light', 'mercy', 'guidance'])];

const queryResult = <T,>(over: Partial<{ data: T; error: Error | null; refetch: jest.Mock }> = {}) => ({
  data: undefined,
  error: null,
  refetch: jest.fn(),
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  (usePlayer.getState as jest.Mock).mockReturnValue({ pause, playWord });
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  (useVerses as jest.Mock).mockReturnValue(queryResult({ data: [] }));
  (useQuizQuestions as jest.Mock).mockReturnValue(queryResult({ data: questions }));
  (useAnswerWord as jest.Mock).mockReturnValue({ mutateAsync: jest.fn().mockResolvedValue({ lemma: 'x', state: 'learning', streak: 1, dueOn: null }) });
});

describe('QuizSession', () => {
  it('pauses the player on mount and shows question 1 of 2', async () => {
    await render(wrap(<QuizSession mode="meaning" count={2} onClose={jest.fn()} />));
    expect(pause).toHaveBeenCalled();
    expect(screen.getByText('1 of 2', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(5); // Close + 4 options
  });

  it('a correct tap answers the word and shows Next', async () => {
    const mutate = jest.fn().mockResolvedValue({ lemma: 'x', state: 'learning', streak: 1, dueOn: null });
    (useAnswerWord as jest.Mock).mockReturnValue({ mutateAsync: mutate });
    await render(wrap(<QuizSession mode="meaning" count={2} onClose={jest.fn()} />));
    await fireEvent.press(screen.getByRole('button', { name: 'book' }));
    expect(mutate).toHaveBeenCalledWith({ lemma: 'كِتَاب', correct: true });
    expect(screen.getByRole('button', { name: 'Next' })).toBeTruthy();
  });

  it('a failed save warns, offers a retry, and the retry re-sends the same answer', async () => {
    const haptics = jest.requireMock('../../../haptics').haptics;
    const mutate = jest
      .fn()
      .mockImplementationOnce(() => Promise.reject(new Error('offline')))
      .mockImplementationOnce(() => Promise.resolve({ lemma: 'كِتَاب', state: 'learning', streak: 1, dueOn: null }));
    (useAnswerWord as jest.Mock).mockReturnValue({ mutateAsync: mutate });
    await render(wrap(<QuizSession mode="meaning" count={2} onClose={jest.fn()} />));
    await fireEvent.press(screen.getByRole('button', { name: 'book' }));
    expect(haptics.warn).toHaveBeenCalled();
    expect(screen.getByText("Couldn't save this answer")).toBeTruthy();
    const retry = screen.getByRole('button', { name: 'Retry' });
    await fireEvent.press(retry);
    expect(mutate).toHaveBeenCalledTimes(2);
    expect(mutate).toHaveBeenLastCalledWith({ lemma: 'كِتَاب', correct: true });
    expect(screen.queryByText("Couldn't save this answer")).toBeNull();
  });

  it('a wrong tap marks the right option and the chosen one', async () => {
    await render(wrap(<QuizSession mode="meaning" count={2} onClose={jest.fn()} />));
    await fireEvent.press(screen.getByRole('button', { name: 'light' }));
    expect(screen.getByRole('button', { name: 'book' }).props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ backgroundColor: expect.any(String) })]),
    );
  });

  it('shows where you are as a bar as well as words', async () => {
    await render(wrap(<QuizSession mode="meaning" count={2} onClose={jest.fn()} />));
    const bar = screen.getByRole('progressbar', { name: copy.grammarProgress(1, 2) });
    expect(bar.props.accessibilityValue).toEqual({ min: 0, max: 2, now: 1 });
  });

  it('the Arabic prompt is 48 pt (Words board) with a line 2.25 times its size and every option is at least 48 pt tall', async () => {
    await render(wrap(<QuizSession mode="meaning" count={2} onClose={jest.fn()} />));
    const arabic = StyleSheet.flatten(screen.getByText('كِتَاب').props.style);
    expect(arabic.fontSize).toBe(48);
    expect(arabic.lineHeight / arabic.fontSize).toBeGreaterThanOrEqual(2.25);
    for (const o of ['book', 'light', 'mercy', 'guidance']) {
      expect(StyleSheet.flatten(screen.getByRole('button', { name: o }).props.style).minHeight).toBeGreaterThanOrEqual(48);
    }
  });

  it('a wrong tap says "Not quite", names the right answer, and marks both options in words', async () => {
    await render(wrap(<QuizSession mode="meaning" count={2} onClose={jest.fn()} />));
    expect(screen.queryByText(copy.quizNotQuite)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'light' }));
    expect(screen.getByText(copy.quizNotQuite)).toBeTruthy();
    expect(screen.getByText(copy.quizRightAnswer('book'))).toBeTruthy();
    expect(screen.getByRole('button', { name: 'light' }).props.accessibilityValue).toEqual({ text: copy.quizIncorrect });
    expect(screen.getByRole('button', { name: 'book' }).props.accessibilityValue).toEqual({ text: copy.quizCorrect });
    expect(screen.getByRole('button', { name: 'mercy' }).props.accessibilityValue?.text).toBeUndefined();
    expect(screen.getByTestId('quiz-mark-right')).toBeTruthy();
    expect(screen.getByTestId('quiz-mark-wrong')).toBeTruthy();
  });

  it('a right tap says so and shows no "Not quite"', async () => {
    await render(wrap(<QuizSession mode="meaning" count={2} onClose={jest.fn()} />));
    await fireEvent.press(screen.getByRole('button', { name: 'book' }));
    expect(screen.getByText(copy.grammarRight)).toBeTruthy();
    expect(screen.queryByText(copy.quizNotQuite)).toBeNull();
    expect(screen.queryByTestId('quiz-mark-wrong')).toBeNull();
  });

  it('loading is named from the shared strings', async () => {
    (useQuizQuestions as jest.Mock).mockReturnValue(queryResult());
    await render(wrap(<QuizSession mode="meaning" count={2} onClose={jest.fn()} />));
    expect(screen.getByRole('progressbar', { name: copy.grammarLoading })).toBeTruthy();
  });

  it.each([false, true])('answer colours pass 4.5:1 (dark %s)', (dark) => {
    const j = palette('lapis', dark);
    expect(contrastRatio(j.buttonInk, j.chipOn)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(j.error, j.bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('Next advances, and Close leaves', async () => {
    const onClose = jest.fn();
    await render(wrap(<QuizSession mode="meaning" count={2} onClose={onClose} />));
    await fireEvent.press(screen.getByRole('button', { name: 'book' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('2 of 2', { includeHiddenElements: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('finishing the last question shows the summary', async () => {
    await render(wrap(<QuizSession mode="meaning" count={2} onClose={jest.fn()} />));
    await fireEvent.press(screen.getByRole('button', { name: 'book' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    await fireEvent.press(screen.getByRole('button', { name: 'light' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('2 of 2 correct')).toBeTruthy();
  });

  describe('audio mode', () => {
    const withAudio = [{ ...questions[0]!, location: '2:1:1' }];
    const verse = {
      verseKey: '2:1',
      verseNumber: 1,
      words: [{ position: 1, charType: 'word', textUthmani: 'ك', translation: { text: 'book', languageName: 'english' }, transliteration: { text: 'x', languageName: 'english' }, audioUrl: 'https://a.mp3', location: '2:1:1' }],
      translations: [],
    };

    it('plays the word on mount when it has a recording', async () => {
      (useQuizQuestions as jest.Mock).mockReturnValue(queryResult({ data: withAudio }));
      (useVerses as jest.Mock).mockReturnValue(queryResult({ data: [verse] }));
      await render(wrap(<QuizSession mode="audio" count={1} onClose={jest.fn()} />));
      await waitFor(() => expect(playWord).toHaveBeenCalledWith('https://a.mp3'));
      expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
    });

    it('falls back to the meaning layout when the word has no recording', async () => {
      const silent = { ...verse, words: [{ ...verse.words[0], audioUrl: null }] };
      (useQuizQuestions as jest.Mock).mockReturnValue(queryResult({ data: withAudio }));
      (useVerses as jest.Mock).mockReturnValue(queryResult({ data: [silent] }));
      await render(wrap(<QuizSession mode="audio" count={1} onClose={jest.fn()} />));
      expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
      expect(playWord).not.toHaveBeenCalled();
    });
  });

  it('no learner: shows the nothing-to-practise message', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await render(wrap(<QuizSession mode="meaning" count={2} onClose={jest.fn()} />));
    expect(screen.getByText('Nothing to practise yet')).toBeTruthy();
  });

  it('a too_few_words error shows the server message with retry', async () => {
    const refetch = jest.fn();
    (useQuizQuestions as jest.Mock).mockReturnValue(
      queryResult({ error: new Error('Not enough different words here for a quiz'), refetch }),
    );
    await render(wrap(<QuizSession mode="meaning" count={2} onClose={jest.fn()} />));
    expect(screen.getByText("Couldn't load practice. Check your connection.")).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalled();
  });
});
