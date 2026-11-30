import type { ReactElement } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useActiveLearnerId, useVerses } from '../../../api/queries';
import { useAnswerWord, useQuizQuestions, type QuizQuestion } from '../../../api/vocab';
import { usePlayer } from '../../../audio/player';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { palette } from '../../../theme/palettes';
import { waitFor } from '../../../test-utils/waitFor';
import { QuizSwift } from '../swift/QuizSwift';

jest.mock('../../../api/queries', () => ({ useActiveLearnerId: jest.fn(), useVerses: jest.fn() }));
jest.mock('../../../api/vocab', () => ({ ...jest.requireActual('../../../api/vocab'), useQuizQuestions: jest.fn(), useAnswerWord: jest.fn() }));
jest.mock('../../../audio/player', () => ({ usePlayer: { getState: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), warn: jest.fn() } }));
jest.mock('../../../ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

type Mod = { $type: string; params: unknown[] };
const mods = (el: { props: { modifiers?: Mod[] } }) => el.props.modifiers ?? [];
const mod = (el: { props: { modifiers?: Mod[] } }, type: string) => mods(el).find((m) => m.$type === type)?.params[0];
const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const wrap = (el: ReactElement) => <SafeAreaProvider initialMetrics={{ frame, insets }}>{el}</SafeAreaProvider>;
const j = palette('lapis', false);

const pause = jest.fn();
const playWord = jest.fn();
const OPTIONS = ['book', 'light', 'mercy', 'guidance'];
const q = (lemma: string, answer: number, location = '2:1:1'): QuizQuestion => ({
  lemma,
  location,
  pos: 'N',
  gloss: OPTIONS[answer]!,
  prompt: lemma,
  options: OPTIONS,
  answer,
  state: 'new',
});
const two = [q('كِتَاب', 0), q('نُور', 1, '2:2:1')];
const result = <T,>(over: Partial<{ data: T; error: Error | null; refetch: jest.Mock }> = {}) => ({ data: undefined, error: null, refetch: jest.fn(), ...over });
const ui = (extra: Partial<React.ComponentProps<typeof QuizSwift>> = {}) => wrap(<QuizSwift mode="meaning" count={2} onClose={jest.fn()} {...extra} />);

beforeEach(() => {
  jest.clearAllMocks();
  (usePlayer.getState as jest.Mock).mockReturnValue({ pause, playWord });
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  (useVerses as jest.Mock).mockReturnValue(result({ data: [] }));
  (useQuizQuestions as jest.Mock).mockReturnValue(result({ data: two }));
  (useAnswerWord as jest.Mock).mockReturnValue({ mutateAsync: jest.fn().mockResolvedValue({ lemma: 'x', state: 'learning', streak: 1, dueOn: null }) });
});

describe('QuizSwift', () => {
  it('pauses the player, shows "1 of 2" in the top row, and four options in the body', async () => {
    await render(ui());
    expect(pause).toHaveBeenCalled();
    expect(within(screen.getByTestId('swift-page-top')).getByText('1 of 2')).toBeTruthy();
    expect(within(screen.getByTestId('swift-page-top')).getByRole('button', { name: 'Close' })).toBeTruthy();
    const body = within(screen.getByTestId('swift-page-scroll'));
    for (const o of OPTIONS) expect(body.getByRole('button', { name: o })).toBeTruthy();
  });

  it('draws an Arabic prompt in Amiri Quran, and an English one in Crimson Pro in word mode', async () => {
    await render(ui());
    const arabicPrompt = screen.getByText('كِتَاب');
    expect(arabicPrompt.props.accessibilityLanguage).toBe('ar');
    expect(StyleSheet.flatten(arabicPrompt.props.style).fontFamily).toBe('AmiriQuran');
    await screen.unmount();
    await render(ui({ mode: 'word' }));
    // The serif has no Arabic, so an Arabic prompt in word mode falls back to the system font.
    expect(mod(screen.getByText('كِتَاب'), 'font')).not.toHaveProperty('family');
  });

  it('a correct tap sends the answer once, shows Next, and locks every option', async () => {
    const mutate = jest.fn().mockResolvedValue({ lemma: 'x', state: 'learning', streak: 1, dueOn: null });
    (useAnswerWord as jest.Mock).mockReturnValue({ mutateAsync: mutate });
    await render(ui());
    await fireEvent.press(screen.getByRole('button', { name: 'book' }));
    expect(mutate).toHaveBeenCalledWith({ lemma: 'كِتَاب', correct: true });
    await fireEvent.press(screen.getByRole('button', { name: 'light' }));
    await fireEvent.press(screen.getByRole('button', { name: 'book' }));
    expect(mutate).toHaveBeenCalledTimes(1);
    // Not disabled: a disabled SwiftUI button greys out its tint, and the colours are the feedback.
    for (const o of OPTIONS) expect(mods(screen.getByRole('button', { name: o })).some((m) => m.$type === 'disabled')).toBe(false);
    expect(screen.getByRole('button', { name: 'Next' })).toBeTruthy();
  });

  it('a wrong tap outlines the chosen option in the error colour and marks the right one prominent', async () => {
    await render(ui());
    const style = (o: string) => mod(screen.getByRole('button', { name: o }), 'buttonStyle');
    const tint = (o: string) => mod(screen.getByRole('button', { name: o }), 'tint');
    expect(style('book')).toBe('bordered');
    await fireEvent.press(screen.getByRole('button', { name: 'light' }));
    expect(style('book')).toBe('borderedProminent');
    expect(tint('book')).toBe(j.chipOn);
    expect(style('light')).toBe('bordered');
    expect(tint('light')).toBe(j.error);
    expect(style('mercy')).toBe('bordered');
  });

  it('after a wrong pick VoiceOver hears which was chosen and which was right', async () => {
    await render(ui());
    const find = (o: string, t: string) => mods(screen.getByRole('button', { name: o })).find((m) => m.$type === t)?.params[0];
    expect(find('light', 'accessibilityAddTraits')).toBeUndefined();
    await fireEvent.press(screen.getByRole('button', { name: 'light' }));
    expect(find('light', 'accessibilityAddTraits')).toContain('isSelected');
    expect(find('light', 'accessibilityValue')).toBe('Incorrect');
    expect(find('book', 'accessibilityValue')).toBe('Correct');
    expect(find('mercy', 'accessibilityValue')).toBeUndefined();
  });

  it('after a wrong pick each option carries a sign, not colour alone', async () => {
    await render(ui());
    const inside = (o: string) => within(screen.getByRole('button', { name: o }));
    expect(inside('book').queryByTestId('symbol-checkmark')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'light' }));
    expect(inside('book').getByTestId('symbol-checkmark')).toBeTruthy();
    expect(inside('light').getByTestId('symbol-xmark')).toBeTruthy();
    expect(inside('mercy').queryByTestId('symbol-checkmark')).toBeNull();
    expect(inside('mercy').queryByTestId('symbol-xmark')).toBeNull();
  });

  it('the Arabic prompt matches the other quiz: 36 pt on a line 2.25 times its size, capped like the rest', async () => {
    await render(ui());
    const node = screen.getByText('كِتَاب');
    const arabic = StyleSheet.flatten(node.props.style);
    expect(arabic.fontSize).toBe(36);
    expect(arabic.lineHeight / arabic.fontSize).toBeGreaterThanOrEqual(2.25);
    expect(node.props.maxFontSizeMultiplier).toBeDefined();
  });

  it('shows where you are as a bar as well as words', async () => {
    await render(ui());
    const bar = screen.getByRole('progressbar', { name: copy.grammarProgress(1, 2) });
    expect(bar.props.testID).toBe('quiz-progress');
    expect(bar.props.accessibilityValue.now).toBe(0.5);
  });

  it('a wrong tap says "Not quite" and names the right answer; a right tap says so', async () => {
    await render(ui());
    expect(screen.queryByText(copy.quizNotQuite)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'light' }));
    expect(screen.getByText(copy.quizNotQuite)).toBeTruthy();
    expect(screen.getByText(copy.quizRightAnswer('book'))).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.quizNext }));
    await fireEvent.press(screen.getByRole('button', { name: 'light' }));
    expect(screen.getByText(copy.grammarRight)).toBeTruthy();
    expect(screen.queryByText(copy.quizNotQuite)).toBeNull();
  });

  it('the score on the summary is a heading', async () => {
    (useQuizQuestions as jest.Mock).mockReturnValue(result({ data: [q('كِتَاب', 0)] }));
    await render(ui({ count: 1 }));
    await fireEvent.press(screen.getByRole('button', { name: 'book' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    expect(mod(screen.getByText('1 of 1 correct'), 'accessibilityAddTraits')).toContain('isHeader');
  });

  it('Next advances, and the last Next shows the score', async () => {
    await render(ui());
    await fireEvent.press(screen.getByRole('button', { name: 'book' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('2 of 2')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'mercy' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('1 of 2 correct')).toBeTruthy();
  });

  it('the summary shows what was mastered, and Practice again starts a fresh quiz', async () => {
    const refetch = jest.fn();
    (useQuizQuestions as jest.Mock).mockReturnValue(result({ data: [q('كِتَاب', 0)], refetch }));
    (useAnswerWord as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(() => Promise.resolve({ lemma: 'x', state: 'mastered', streak: 3, dueOn: null })) });
    const onClose = jest.fn();
    await render(ui({ count: 1, onClose }));
    await fireEvent.press(screen.getByRole('button', { name: 'book' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('1 of 1 correct')).toBeTruthy();
    expect(screen.getByText('+1 mastered')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(onClose).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Practice again' }));
    expect(refetch).toHaveBeenCalled();
    expect(screen.getByText('1 of 1')).toBeTruthy();
  });

  it('a failed save warns and offers Retry, which sends the same answer again', async () => {
    const mutate = jest
      .fn()
      .mockImplementationOnce(() => Promise.reject(new Error('offline')))
      .mockImplementationOnce(() => Promise.resolve({ lemma: 'كِتَاب', state: 'learning', streak: 1, dueOn: null }));
    (useAnswerWord as jest.Mock).mockReturnValue({ mutateAsync: mutate });
    await render(ui());
    await fireEvent.press(screen.getByRole('button', { name: 'book' }));
    expect(haptics.warn).toHaveBeenCalled();
    expect(screen.getByText("Couldn't save this answer")).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    expect(mutate).toHaveBeenLastCalledWith({ lemma: 'كِتَاب', correct: true });
    expect(screen.queryByText("Couldn't save this answer")).toBeNull();
  });

  describe('audio mode', () => {
    const verse = (audioUrl: string | null) => ({ verseKey: '2:1', verseNumber: 1, words: [{ location: '2:1:1', audioUrl }], translations: [] });

    it('plays the word once on mount, shows a play button instead of the prompt, and replays on tap', async () => {
      (useQuizQuestions as jest.Mock).mockReturnValue(result({ data: [q('كِتَاب', 0)] }));
      (useVerses as jest.Mock).mockReturnValue(result({ data: [verse('https://a.mp3')] }));
      await render(ui({ mode: 'audio', count: 1 }));
      await waitFor(() => expect(playWord).toHaveBeenCalledWith('https://a.mp3'));
      expect(playWord).toHaveBeenCalledTimes(1);
      expect(screen.queryByText('كِتَاب')).toBeNull();
      await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
      expect(playWord).toHaveBeenCalledTimes(2);
    });

    it('a word with no recording shows the Arabic prompt and no play button', async () => {
      (useQuizQuestions as jest.Mock).mockReturnValue(result({ data: [q('كِتَاب', 0)] }));
      (useVerses as jest.Mock).mockReturnValue(result({ data: [verse(null)] }));
      await render(ui({ mode: 'audio', count: 1 }));
      expect(screen.getByText('كِتَاب')).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
      expect(playWord).not.toHaveBeenCalled();
    });
  });

  it('shows the calm states: no learner, loading, an error with retry, and an empty quiz', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await render(ui());
    expect(screen.getByText('Nothing to practise yet')).toBeTruthy();
    await screen.unmount();
    (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
    (useQuizQuestions as jest.Mock).mockReturnValue(result());
    await render(ui());
    expect(screen.getByRole('progressbar', { name: copy.grammarLoading })).toBeTruthy();
    await screen.unmount();
    const refetch = jest.fn();
    (useQuizQuestions as jest.Mock).mockReturnValue(result({ error: new Error('Not enough different words here for a quiz'), refetch }));
    await render(ui());
    expect(screen.getByText(copy.errorPractice)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalled();
    await screen.unmount();
    (useQuizQuestions as jest.Mock).mockReturnValue(result({ data: [] }));
    await render(ui());
    expect(screen.getByText('Nothing to practise yet')).toBeTruthy();
  });

  it('Close calls onClose', async () => {
    const onClose = jest.fn();
    await render(ui({ onClose }));
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });
});
