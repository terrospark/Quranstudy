import { AccessibilityInfo, Text } from 'react-native';
import { act, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import RootLayout from '../../app/_layout';
import { resetIntroForTests } from '../../src/state/intro';
import { resetA11yForTests } from '../../src/ui/a11y';
import { waitFor } from '../../src/test-utils/waitFor';

jest.mock('../../src/features/reminders/useReminderSync', () => ({ useReminderSync: jest.fn(), useReminderTaps: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../src/api/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn(async () => ({ data: { session: { access_token: 't' } } })),
      onAuthStateChange: jest.fn(() => ({ data: { subscription: { unsubscribe: jest.fn() } } })),
    },
  },
}));
jest.mock('expo-font', () => ({
  ...jest.requireActual('expo-font'),
  useFonts: () => [true, null],
}));

function mockReduceMotion(on: boolean) {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(on);
  jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(false);
}

const routes = { _layout: RootLayout, index: () => <Text>ok</Text> };

beforeEach(() => {
  resetIntroForTests();
  // The a11y flags live in one store now; a test that turned Reduce Motion on must not leak into the next.
  resetA11yForTests();
});
afterEach(() => jest.restoreAllMocks());

it('skips the intro under Reduce Motion', async () => {
  mockReduceMotion(true);
  await renderRouter(routes);
  await waitFor(() => expect(screen.queryByTestId('jeem-intro', { includeHiddenElements: true })).toBeNull());
});

it('removes the intro within 900 ms', async () => {
  mockReduceMotion(false);
  // renderRouter installs fake timers.
  await renderRouter(routes);
  expect(screen.getByTestId('jeem-intro', { includeHiddenElements: true })).toBeTruthy();
  await act(async () => {
    await jest.advanceTimersByTimeAsync(900);
  });
  expect(screen.queryByTestId('jeem-intro', { includeHiddenElements: true })).toBeNull();
});

it('plays once per cold start, not on a remount of the root', async () => {
  mockReduceMotion(false);
  await renderRouter(routes);
  await act(async () => {
    await jest.advanceTimersByTimeAsync(900);
  });
  await screen.unmount();
  await renderRouter(routes);
  expect(screen.queryByTestId('jeem-intro', { includeHiddenElements: true })).toBeNull();
});
