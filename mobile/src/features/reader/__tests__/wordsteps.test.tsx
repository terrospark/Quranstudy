import type { ReactElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useLemma, useWordGrammar, useWordRoot } from '../../../api/roots';
import { useStartWord, useVocabWord } from '../../../api/vocab';
import { copy } from '../../../copy';
import { WordSheet } from '../WordSheet';

const mockWord = (position: number, charType = 'word') => ({
  location: `1:2:${position}`,
  position,
  charType,
  textUthmani: 'ٱلْحَمْدُ',
  audioUrl: null,
  transliteration: { text: 'al-ḥamdu' },
  translation: { text: 'All praises' },
});

jest.mock('expo-router', () => ({ router: { push: jest.fn(), setParams: jest.fn() } }));
jest.mock('../../../audio/player', () => ({ usePlayer: { getState: () => ({ playWord: jest.fn() }) } }));
jest.mock('../useVerse', () => ({
  useVerse: () => ({
    verse: { words: [mockWord(1), mockWord(2), mockWord(3), mockWord(4, 'end')] },
    settled: true,
    error: null,
    refetch: jest.fn(),
  }),
}));
jest.mock('../../../api/roots', () => ({
  useWordRoot: jest.fn(),
  useWordGrammar: jest.fn(),
  useLemma: jest.fn(),
  isRootsUnavailable: () => false,
}));
jest.mock('../../../api/queries', () => ({ useActiveLearnerId: () => 'L1' }));
jest.mock('../../../api/vocab', () => ({
  useKnownWords: jest.fn(() => ({ data: { lemmas: [] } })),
  useVocabWord: jest.fn(),
  useStartWord: jest.fn(),
}));
jest.mock('../../../ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const frame = { x: 0, y: 0, width: 390, height: 844 };
const wrap = (el: ReactElement) => (
  <SafeAreaProvider initialMetrics={{ frame, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>{el}</SafeAreaProvider>
);

beforeEach(() => {
  jest.clearAllMocks();
  const idle = { data: undefined, error: null, isPending: false, refetch: jest.fn() };
  (useWordRoot as jest.Mock).mockReturnValue(idle);
  (useWordGrammar as jest.Mock).mockReturnValue(idle);
  (useLemma as jest.Mock).mockReturnValue(idle);
  (useVocabWord as jest.Mock).mockReturnValue({ data: undefined });
  (useStartWord as jest.Mock).mockReturnValue({ mutate: jest.fn(), isPending: false, isSuccess: false });
});

describe('word sheet: I know this word', () => {
  it('marks the word as known on this phone, and a second press takes the mark off', async () => {
    const { useKnownByHand } = require('../knownByHand');
    useKnownByHand.setState({ lemmas: [] });
    (useWordGrammar as jest.Mock).mockReturnValue({
      data: { location: '1:2:1', lemma: 'حَمْد', pos: 'noun', line: 'Noun' },
      error: null,
      isPending: false,
      refetch: jest.fn(),
    });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(screen.queryByText(copy.knownWord)).toBeNull();
    await fireEvent.press(screen.getByTestId('word-know'));
    expect(useKnownByHand.getState().lemmas).toEqual(['حَمْد']);
    expect(screen.getByTestId('word-know').props.accessibilityState.checked).toBe(true);
    expect(screen.getByText(copy.knownWord)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('word-know'));
    expect(useKnownByHand.getState().lemmas).toEqual([]);
  });
});

const prev = () => screen.getByRole('button', { name: copy.wordPrev });
const next = () => screen.getByRole('button', { name: copy.wordNext });

describe('word sheet: Previous word / Next word', () => {
  it('steps to the neighbouring word in the same sheet', async () => {
    await render(wrap(<WordSheet loc="1:2:2" />));
    await fireEvent.press(next());
    expect(router.setParams).toHaveBeenLastCalledWith({ loc: '1:2:3' });
    await fireEvent.press(prev());
    expect(router.setParams).toHaveBeenLastCalledWith({ loc: '1:2:1' });
  });

  it('Previous is off on the first word', async () => {
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(prev().props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(prev());
    expect(router.setParams).not.toHaveBeenCalled();
  });

  it('Next is off on the last word and never lands on the end-of-ayah mark', async () => {
    await render(wrap(<WordSheet loc="1:2:3" />));
    expect(next().props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(next());
    expect(router.setParams).not.toHaveBeenCalled();
  });
});
