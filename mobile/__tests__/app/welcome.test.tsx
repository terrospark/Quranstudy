import { fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';
import { useReaderSettings } from '../../src/features/reader/readerSettings';
import { useInterfaceLanguage } from '../../src/i18n/store';
import { useAuth } from '../../src/state/auth';
import { useWelcome } from '../../src/state/welcome';
import { waitFor } from '../../src/test-utils/waitFor';
import Index from '../../app/index';
import Welcome from '../../app/welcome';
import { usePortionChoice } from '../../src/features/onboarding/portionChoice';
import { useThemeSettings } from '../../src/theme/settings';

// Previews read Al-Fatihah from the reader's verses; these tests have no server, so the lines are empty.
jest.mock('../../src/features/reader/useSampleAyat', () => ({ useSampleAyat: () => ({ ayah: () => '', words: () => '' }) }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

let mockLearner: string | null = null;
const mockSave = jest.fn();
jest.mock('../../src/api/queries', () => ({
  ...jest.requireActual('../../src/api/queries'),
  useActiveLearnerId: () => mockLearner,
}));
jest.mock('../../src/api/family', () => ({ useSetDailyPortion: () => ({ mutate: mockSave }) }));
// The sample ayah comes from the reader's verse data; here it stays on the bundled script preview.
jest.mock('../../src/features/reader/useVerse', () => ({ useVerse: () => ({ verse: null }) }));

const routes = {
  index: Index,
  welcome: Welcome,
  today: () => <Text>Today screen</Text>,
  'reader/[chapter]': () => <Text>Reader screen</Text>,
  'sign-in': () => <Text>Sign in screen</Text>,
};

beforeEach(() => {
  useWelcome.setState({ done: false, audience: null, level: null });
  // The language was picked on the screen before (see language.test.tsx).
  useInterfaceLanguage.setState({ account: 'en', byLearner: {} });
  useAuth.getState().set('out');
  mockLearner = null;
  mockSave.mockClear();
  usePortionChoice.setState({ pending: null });
});

const next = () => fireEvent.press(screen.getByTestId('welcome-continue'));

it('asks a new install how well it reads Arabic once its language is chosen', async () => {
  await renderRouter(routes, { initialUrl: '/' });
  await waitFor(() => screen.getByText('How well do you read Arabic?'));
  // Family setup is left out of the MVP, so nobody is asked who the app is for.
  expect(screen.queryByText('Who is this for?')).toBeNull();
  expect(screen.queryByRole('button', { name: 'My parent set this up for me' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
});

it('goes straight to Today once the questions are answered or the user is signed in', async () => {
  useWelcome.setState({ done: true });
  await renderRouter(routes, { initialUrl: '/' });
  await waitFor(() => screen.getByText('Today screen'));
});

it('walks fluent → Mushaf, switches layout and remembers the answers', async () => {
  await renderRouter(routes, { initialUrl: '/welcome' });
  await fireEvent.press(screen.getByRole('button', { name: 'I read comfortably' }));
  expect(screen.getByText('Make it yours')).toBeTruthy();
  await next();
  expect(screen.getByText('Your daily portion')).toBeTruthy();
  await next();
  await fireEvent.press(screen.getByRole('button', { name: 'Open the Mushaf' }));
  await waitFor(() => screen.getByText('Reader screen'));
  expect(useReaderSettings.getState().layout).toBe('mushaf');
  expect(useWelcome.getState()).toMatchObject({ done: true, audience: 'me', level: 'fluent' });
});

it('goes back from the look step to the Arabic question', async () => {
  await renderRouter(routes, { initialUrl: '/welcome' });
  await fireEvent.press(screen.getByRole('button', { name: 'I read comfortably' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByText('How well do you read Arabic?')).toBeTruthy();
});

it('can be skipped, and is not asked again', async () => {
  await renderRouter(routes, { initialUrl: '/welcome' });
  await fireEvent.press(screen.getByRole('button', { name: 'Skip for now' }));
  await waitFor(() => screen.getByText('Today screen'));
  expect(useWelcome.getState().done).toBe(true);
});

it('Make it yours changes the real theme and reader size, and shows a sample ayah', async () => {
  await renderRouter(routes, { initialUrl: '/welcome' });
  await fireEvent.press(screen.getByRole('button', { name: 'I read comfortably' }));
  expect(screen.getByTestId('welcome-sample-arabic')).toBeTruthy();
  const before = useReaderSettings.getState().fontScale;
  await fireEvent.press(screen.getByTestId('welcome-size-more'));
  expect(useReaderSettings.getState().fontScale).toBeCloseTo(before + 0.1);
  const other = screen.getAllByTestId(/^welcome-theme-/).find((t) => !t.props.accessibilityState?.selected)!;
  await fireEvent.press(other);
  expect(`welcome-theme-${useThemeSettings.getState().family}`).toBe(other.props.testID);
});

it('a guest daily portion waits on the phone and is shown in the recap', async () => {
  await renderRouter(routes, { initialUrl: '/welcome' });
  await fireEvent.press(screen.getByRole('button', { name: 'I read comfortably' }));
  await next();
  expect(screen.getByTestId('welcome-portion-guest')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('welcome-portion-more'));
  await next();
  expect(usePortionChoice.getState().pending).toEqual({ unit: 'ayahs', amount: 6 });
  expect(mockSave).not.toHaveBeenCalled();
  expect(screen.getByTestId('welcome-recap')).toBeTruthy();
});

it('a signed-in learner has the daily portion saved to the account', async () => {
  mockLearner = 'L1';
  await renderRouter(routes, { initialUrl: '/welcome' });
  await fireEvent.press(screen.getByRole('button', { name: 'I read comfortably' }));
  await next();
  await next();
  expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ unit: 'ayahs', amount: 5 }), expect.anything());
  expect(usePortionChoice.getState().pending).toBeNull();
});

it('skipping from the look step keeps the fresh-install reader default and sets no portion', async () => {
  const layout = useReaderSettings.getState().layout;
  await renderRouter(routes, { initialUrl: '/welcome' });
  await fireEvent.press(screen.getByRole('button', { name: 'I read comfortably' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Skip for now' }));
  await waitFor(() => screen.getByText('Today screen'));
  expect(useReaderSettings.getState().layout).toBe(layout);
  expect(usePortionChoice.getState().pending).toBeNull();
  expect(useWelcome.getState().done).toBe(true);
});
