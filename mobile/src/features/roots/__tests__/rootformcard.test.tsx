import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { RootForm } from '../../../api/roots';
import { useAuth } from '../../../state/auth';
import { RootFormCard } from '../RootFormCard';

const mockStart = jest.fn();
let mockLearnerId: string | null = null;

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../../api/queries', () => ({ useActiveLearnerId: () => mockLearnerId }));
jest.mock('../../../api/vocab', () => ({
  // With no learner the saved-state query is disabled, so it stays pending for a guest.
  useVocabWord: () => (mockLearnerId ? { data: { state: 'new' }, isPending: false } : { data: undefined, isPending: true }),
  useStartWord: () => ({ mutate: mockStart, isPending: false, isSuccess: false, error: null }),
}));
jest.mock('../RootAyahRow', () => ({ RootAyahRow: () => null }));

const form = {
  lemma: 'قَالَ',
  formLabel: 'Form I verb',
  gloss: 'to say',
  count: 1,
  occurrences: [{ location: '2:30:1', verseKey: '2:30' }],
} as unknown as RootForm;

beforeEach(() => jest.clearAllMocks());
afterEach(() => {
  mockLearnerId = null;
  useAuth.setState({ state: 'unknown' });
});

it('a guest can press Add, and it opens sign-in instead of sitting disabled', async () => {
  useAuth.setState({ state: 'out' });
  await render(<RootFormCard form={form} onLayout={() => {}} />);
  const add = screen.getByRole('button', { name: 'Learn this word: Add' });
  expect(add.props.accessibilityState).toEqual({ disabled: false });
  expect(screen.getByText('Add')).toBeTruthy();
  await fireEvent.press(add);
  expect(router.push).toHaveBeenCalledWith('/sign-in');
  expect(mockStart).not.toHaveBeenCalled();
});

it('a signed-in learner adds the word as before', async () => {
  useAuth.setState({ state: 'in' });
  mockLearnerId = 'l1';
  await render(<RootFormCard form={form} onLayout={() => {}} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Learn this word: Add' }));
  expect(mockStart).toHaveBeenCalledWith({ lemma: 'قَالَ', example: '2:30:1' });
  expect(router.push).not.toHaveBeenCalled();
});
