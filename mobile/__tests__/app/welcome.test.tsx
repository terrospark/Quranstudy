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

// Previews read Al-Fatihah from the reader's verses; these tests have no server, so the lines are empty.
jest.mock('../../src/features/reader/useSampleAyat', () => ({ useSampleAyat: () => ({ ayah: () => '', words: () => '' }) }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

let mockLearner: string | null = null;
jest.mock('../../src/api/queries', () => ({
  ...jest.requireActual('../../src/api/queries'),
  useActiveLearnerId: () => mockLearner,
}));
// The sample ayah comes from the reader's verse data; here it stays on the bundled script preview.
jest.mock('../../src/features/reader/useVerse', () => ({ useVerse: () => ({ verse: null }) }));

const routes = {
  index: Index,
  welcome: Welcome,
  today: () => <Text>Today screen</Text>,
  'reader/[chapter]': () => <Text>Reader screen</Text>,
  'sign-in': () => <Text>Sign in screen</Text>,
  setup: () => <Text>Name screen</Text>,
};

beforeEach(() => {
  useWelcome.setState({ done: false, audience: null, level: null, preset: null, fresh: false, stale: false });
  // The language was picked on the screen before (see language.test.tsx).
  useInterfaceLanguage.setState({ account: 'en', byLearner: {} });
  useAuth.getState().set('out');
  mockLearner = null;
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

it('walks fluent → day → start, switches layout and remembers the answers', async () => {
  await renderRouter(routes, { initialUrl: '/welcome' });
  await fireEvent.press(screen.getByRole('button', { name: 'I read comfortably' }));
  expect(screen.getByText('What does your day look like?')).toBeTruthy();
  // The look and portion screens are gone.
  expect(screen.queryByText('Make it yours')).toBeNull();
  expect(screen.queryByText('Your daily portion')).toBeNull();
  await next();
  await fireEvent.press(screen.getByRole('button', { name: 'Open the Mushaf' }));
  await waitFor(() => screen.getByText('Reader screen'));
  expect(useReaderSettings.getState().layout).toBe('mushaf');
  expect(useWelcome.getState()).toMatchObject({ done: true, audience: 'me', level: 'fluent', preset: 'read', fresh: true });
});

it('goes back from the day step to the Arabic question', async () => {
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
  expect(useWelcome.getState().fresh).toBe(false);
});

it('the day step shows three cards with their presets and an adhkar switch', async () => {
  await renderRouter(routes, { initialUrl: '/welcome' });
  await fireEvent.press(screen.getByRole('button', { name: 'I read comfortably' }));
  expect(screen.getByRole('radio', { name: 'Read, 1 page a day' }).props.accessibilityState.selected).toBe(true);
  expect(screen.getByRole('radio', { name: 'Memorize, 3 new ayat a day' })).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Both, 1 page, or 3 new ayat' })).toBeTruthy();
  expect(screen.getByRole('switch', { name: 'Morning and evening adhkar' }).props.value).toBe(false);
});

it('a guest day waits on the phone and is shown in the recap', async () => {
  await renderRouter(routes, { initialUrl: '/welcome' });
  await fireEvent.press(screen.getByRole('button', { name: 'I read comfortably' }));
  expect(screen.getByTestId('welcome-day-guest')).toBeTruthy();
  expect(screen.queryByTestId('welcome-day-change')).toBeNull();
  await fireEvent.press(screen.getByRole('radio', { name: 'Memorize, 3 new ayat a day' }));
  await fireEvent(screen.getByTestId('welcome-day-adhkar'), 'valueChange', true);
  await next();
  expect(usePortionChoice.getState().pending).toEqual({
    ways: 'memorize', unit: 'ayahs', amount: 5, memorizeUnit: 'ayahs', memorizeAmount: 3, includeAdhkar: true,
  });
  expect(useWelcome.getState().preset).toBe('memorize');
  expect(screen.getByTestId('welcome-recap')).toBeTruthy();
  expect(screen.getByText('3 new ayat a day')).toBeTruthy();
  expect(screen.getByText('Morning and evening')).toBeTruthy();
});

it('a signed-in learner has the day kept as pending for usePendingPortion, and can open the full page', async () => {
  mockLearner = 'L1';
  await renderRouter(routes, { initialUrl: '/welcome' });
  await fireEvent.press(screen.getByRole('button', { name: 'I read comfortably' }));
  expect(screen.queryByTestId('welcome-day-guest')).toBeNull();
  expect(screen.getByTestId('welcome-day-change')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Both, 1 page, or 3 new ayat' }));
  await next();
  expect(usePortionChoice.getState().pending).toEqual({
    ways: 'either', unit: 'pages', amount: 1, memorizeUnit: 'ayahs', memorizeAmount: 3, includeAdhkar: false,
  });
});

it('beginner turns on transliteration and still lands on the day step', async () => {
  await renderRouter(routes, { initialUrl: '/welcome' });
  await fireEvent.press(screen.getByRole('button', { name: 'I am learning the letters' }));
  expect(screen.getByText('What does your day look like?')).toBeTruthy();
  expect(useReaderSettings.getState().showTransliteration).toBe(true);
});

it('skipping from the day step keeps the fresh-install reader default and sets no day', async () => {
  const layout = useReaderSettings.getState().layout;
  await renderRouter(routes, { initialUrl: '/welcome' });
  await fireEvent.press(screen.getByRole('button', { name: 'I read comfortably' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Skip for now' }));
  await waitFor(() => screen.getByText('Today screen'));
  expect(useReaderSettings.getState().layout).toBe(layout);
  expect(usePortionChoice.getState().pending).toBeNull();
  expect(useWelcome.getState().done).toBe(true);
});

it('drops a confirmed day when the person goes back and picks the child audience', async () => {
  // askWho is off in the MVP, so turn the "who" step on for this test.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mvp = require('../../src/features/mvp') as { inMvp: (f: string) => boolean };
  const spy = jest.spyOn(mvp, 'inMvp').mockReturnValue(true);
  try {
    await renderRouter(routes, { initialUrl: '/welcome' });
    await fireEvent.press(screen.getByRole('button', { name: 'Me' }));
    await fireEvent.press(screen.getByRole('button', { name: 'I read comfortably' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Memorize, 3 new ayat a day' }));
    await next();
    expect(usePortionChoice.getState().pending).not.toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    await fireEvent.press(screen.getByRole('button', { name: 'My child' }));
    expect(usePortionChoice.getState().pending).toBeNull();
    expect(useWelcome.getState().preset).toBeNull();
  } finally {
    spy.mockRestore();
  }
});

it('drops a confirmed day when the welcome is skipped afterwards', async () => {
  await renderRouter(routes, { initialUrl: '/welcome' });
  await fireEvent.press(screen.getByRole('button', { name: 'I read comfortably' }));
  await next();
  expect(usePortionChoice.getState().pending).not.toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Skip for now' }));
  await waitFor(() => screen.getByText('Today screen'));
  expect(usePortionChoice.getState().pending).toBeNull();
  expect(useWelcome.getState().preset).toBeNull();
});

describe('for a new account on a phone that was used before', () => {
  beforeEach(() => {
    useAuth.getState().set('in');
    useWelcome.setState({ done: true, stale: true });
  });

  it('asks the level and the day, then goes to the name form with the answers kept', async () => {
    await renderRouter(routes, { initialUrl: '/welcome?account=new' });
    await fireEvent.press(screen.getByRole('button', { name: 'I can read slowly' }));
    // The account exists already: nothing here is "until you make a free account".
    expect(screen.queryByTestId('welcome-day-guest')).toBeNull();
    expect(screen.queryByTestId('welcome-day-change')).toBeNull();
    await fireEvent.press(screen.getByRole('radio', { name: 'Both, 1 page, or 3 new ayat' }));
    await next();
    await waitFor(() => screen.getByText('Name screen'));
    expect(useWelcome.getState()).toMatchObject({ done: true, audience: 'me', level: 'some', preset: 'both', fresh: true, stale: false });
    expect(usePortionChoice.getState().pending).toMatchObject({ ways: 'either' });
  });

  it('skipping goes to the name form and does not ask again', async () => {
    await renderRouter(routes, { initialUrl: '/welcome?account=new' });
    await fireEvent.press(screen.getByRole('button', { name: 'Skip for now' }));
    await waitFor(() => screen.getByText('Name screen'));
    expect(useWelcome.getState()).toMatchObject({ stale: false, audience: null });
  });
});
