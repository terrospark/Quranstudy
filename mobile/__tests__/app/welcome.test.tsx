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

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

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
});

it('asks a new install who the app is for once its language is chosen', async () => {
  await renderRouter(routes, { initialUrl: '/' });
  await waitFor(() => screen.getByText('Who is this for?'));
});

it('goes straight to Today once the questions are answered or the user is signed in', async () => {
  useWelcome.setState({ done: true });
  await renderRouter(routes, { initialUrl: '/' });
  await waitFor(() => screen.getByText('Today screen'));
});

it('walks Me → fluent → Mushaf, switches layout and remembers the answers', async () => {
  await renderRouter(routes, { initialUrl: '/welcome' });
  await fireEvent.press(screen.getByRole('button', { name: 'Me' }));
  await fireEvent.press(screen.getByRole('button', { name: 'I read comfortably' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Open the Mushaf' }));
  await waitFor(() => screen.getByText('Reader screen'));
  expect(useReaderSettings.getState().layout).toBe('mushaf');
  expect(useWelcome.getState()).toMatchObject({ done: true, audience: 'me', level: 'fluent' });
});

it('skips the Arabic question for a parent, and a guest parent is sent to create an account', async () => {
  await renderRouter(routes, { initialUrl: '/welcome' });
  await fireEvent.press(screen.getByRole('button', { name: 'My child' }));
  expect(screen.queryByText('How well do you read Arabic?')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Create your account' }));
  await waitFor(() => screen.getByText('Sign in screen'));
  expect(useWelcome.getState()).toMatchObject({ done: true, audience: 'child' });
});

it('can be skipped, and is not asked again', async () => {
  await renderRouter(routes, { initialUrl: '/welcome' });
  await fireEvent.press(screen.getByRole('button', { name: 'Skip for now' }));
  await waitFor(() => screen.getByText('Today screen'));
  expect(useWelcome.getState().done).toBe(true);
});
