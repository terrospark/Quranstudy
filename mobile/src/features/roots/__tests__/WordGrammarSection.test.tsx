import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useAuth } from '../../../state/auth';
import { useLemma, useWordGrammar } from '../../../api/roots';
import { WordGrammarLine, WordLemmaSection } from '../WordGrammarSection';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../../api/roots', () => ({
  isRootsUnavailable: () => false,
  useLemma: jest.fn(),
  useWordGrammar: jest.fn(),
}));
jest.mock('../../../theme/theme', () => ({
  useJariya: () => ({
    accent: '#735800',
    buttonFill: '#735800',
    buttonInk: '#fff',
    goldFaint: '#f5efdf',
    ink: '#111',
    muted: '#666',
    outline: '#ddd',
    soft: '#555',
  }),
}));
jest.mock('../WordAyahRow', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    WordAyahRow: ({ verseKey }: { verseKey: string }) => (
      <Pressable accessibilityRole="button" accessibilityLabel={`Ayah ${verseKey}`}>
        <Text>{verseKey}</Text>
      </Pressable>
    ),
  };
});
jest.mock('../RootAyahRow', () => ({ RootAyahRow: () => null }));

const grammar = {
  location: '1:1:1',
  lemma: 'قَالَ',
  pos: 'adjective',
  verbForm: null,
  aspect: null,
  person: null,
  gender: 'feminine',
  number: null,
  mood: null,
  voice: null,
  case: 'accusative',
  state: 'indefinite',
  participle: null,
  verbalNoun: false,
  prefixes: [],
  suffixes: [],
  line: 'Adjective · feminine · accusative · indefinite',
};

beforeEach(() => {
  jest.clearAllMocks();
  (useWordGrammar as jest.Mock).mockReturnValue({
    data: grammar,
    error: null,
    isPending: false,
    refetch: jest.fn(),
  });
});

describe('WordGrammarSection', () => {
  it('renders known grammar as separate chips and omits unknown fields', async () => {
    await render(<WordGrammarLine location="1:1:1" variant="chips" />);
    expect(screen.getByText('Adjective')).toBeTruthy();
    expect(screen.getByText('Feminine')).toBeTruthy();
    expect(screen.getByText('Naṣb (Accusative)')).toBeTruthy();
    expect(screen.getByText('Nakirah (Indefinite)')).toBeTruthy();
    expect(screen.queryByText('undefined')).toBeNull();
  });

  it('starts with five ayah cards and reveals more in bounded increments', async () => {
    const occurrences = Array.from({ length: 31 }, (_, index) => ({
      location: `${index + 1}:1:1`,
      verseKey: `${index + 1}:1`,
    }));
    (useLemma as jest.Mock).mockReturnValue({
      data: { lemma: grammar.lemma, count: 31, occurrences, paradigm: null },
      error: null,
      isPending: false,
      refetch: jest.fn(),
    });

    await render(<WordLemmaSection location="1:1:1" variant="cards" />);
    expect(screen.getAllByRole('button', { name: /^Ayah / })).toHaveLength(5);
    await fireEvent.press(screen.getByRole('button', { name: 'Show all 31' }));
    expect(screen.getAllByRole('button', { name: /^Ayah / })).toHaveLength(15);
    expect(screen.getByRole('button', { name: 'Show more occurrences' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Show less' }));
    expect(screen.getAllByRole('button', { name: /^Ayah / })).toHaveLength(5);
  });

  describe('See all occurrences', () => {
    beforeEach(() => {
      (useLemma as jest.Mock).mockReturnValue({
        data: { lemma: grammar.lemma, count: 2, occurrences: [{ location: '2:1:1', verseKey: '2:1' }], paradigm: null },
        error: null,
        isPending: false,
        refetch: jest.fn(),
      });
    });
    afterEach(() => useAuth.setState({ state: 'unknown' }));

    it('opens the study list for someone signed in', async () => {
      useAuth.setState({ state: 'in' });
      await render(<WordLemmaSection location="1:1:1" />);
      await fireEvent.press(screen.getByRole('button', { name: 'See all 2 occurrences' }));
      expect(router.push).toHaveBeenCalledWith(`/words/study?lemma=${encodeURIComponent(grammar.lemma)}`);
    });

    it('opens sign-in for a guest: the study list is account-only and would bounce them to the first screen', async () => {
      useAuth.setState({ state: 'out' });
      await render(<WordLemmaSection location="1:1:1" />);
      await fireEvent.press(screen.getByRole('button', { name: 'See all 2 occurrences' }));
      expect(router.push).toHaveBeenCalledTimes(1);
      expect(router.push).toHaveBeenCalledWith('/sign-in');
    });
  });
});
