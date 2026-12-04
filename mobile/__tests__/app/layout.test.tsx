import { Text } from 'react-native';
import { renderRouter } from 'expo-router/testing-library';

import RootLayout from '../../app/_layout';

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

it('renders the routed screen inside the root layout', async () => {
  const { findByText } = await renderRouter({
    _layout: RootLayout,
    index: () => <Text>ok</Text>,
  });
  expect(await findByText('ok')).toBeTruthy();
});
