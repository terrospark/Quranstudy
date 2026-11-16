import { fireEvent, screen } from '@testing-library/react-native';
import { Slot, Stack, router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';
import QuizRoute from '../../app/practice/quiz';
import { useActiveLearnerId, useVerses } from '../../src/api/queries';
import { useAnswerWord, useQuizQuestions, type QuizQuestion } from '../../src/api/vocab';
import { usePlayer } from '../../src/audio/player';

jest.mock('../../src/api/queries', () => ({ useActiveLearnerId: jest.fn(), useVerses: jest.fn() }));
jest.mock('../../src/api/vocab', () => ({
  ...jest.requireActual('../../src/api/vocab'),
  useQuizQuestions: jest.fn(),
  useAnswerWord: jest.fn(),
}));
jest.mock('../../src/audio/player', () => ({ usePlayer: { getState: jest.fn() } }));
jest.mock('../../src/haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('../../src/ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: true, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const q: QuizQuestion = {
  lemma: 'كِتَاب',
  location: '2:1:1',
  pos: 'N',
  gloss: 'book',
  prompt: 'كِتَاب',
  options: ['book', 'light', 'mercy', 'guidance'],
  answer: 0,
  state: 'new',
};

const routes = {
  _layout: () => <Stack screenOptions={{ headerShown: false }} />,
  '(tabs)/_layout': () => <Slot />,
  '(tabs)/memorize': () => <Text>Practice tab</Text>,
  'practice/quiz': QuizRoute,
};

beforeEach(() => {
  jest.clearAllMocks();
  (usePlayer.getState as jest.Mock).mockReturnValue({ pause: jest.fn(), playWord: jest.fn() });
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  (useVerses as jest.Mock).mockReturnValue({ data: [], error: null, refetch: jest.fn() });
  (useQuizQuestions as jest.Mock).mockReturnValue({ data: [q], error: null, refetch: jest.fn() });
  (useAnswerWord as jest.Mock).mockReturnValue({ mutateAsync: jest.fn().mockResolvedValue({ lemma: 'x', state: 'learning', streak: 1, dueOn: null }) });
});

describe('practice/quiz route', () => {
  it('plays a valid quiz from its query params', async () => {
    await renderRouter(routes, { initialUrl: '/practice/quiz?mode=meaning&count=1' });
    expect(screen.getByText('1 of 1')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'book' })).toBeTruthy();
    // iOS (the jest default) draws the SwiftUI quiz; Android and web keep the React Native one.
    expect(screen.getByTestId('quiz-swift')).toBeTruthy();
  });

  it('shows nothing to practise for an unrecognised mode, and Close leaves', async () => {
    await renderRouter(routes, { initialUrl: '/practice/quiz?mode=nonsense' });
    expect(screen.getByText('Nothing to practise yet')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(router.canGoBack()).toBe(false);
    expect(screen.getByText('Practice tab')).toBeTruthy();
  });

  it('shows nothing to practise with no mode at all', async () => {
    await renderRouter(routes, { initialUrl: '/practice/quiz' });
    expect(screen.getByText('Nothing to practise yet')).toBeTruthy();
  });
});
