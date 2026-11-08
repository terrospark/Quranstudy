import { fireEvent, screen } from '@testing-library/react-native';
import { waitFor } from '../../src/test-utils/waitFor';
import { renderRouter } from 'expo-router/testing-library';
import { supabase } from '../../src/api/supabase';
import { api } from '../../src/api/client';
import RootLayout from '../../app/_layout';
import Index from '../../app/index';
import SignIn from '../../app/sign-in';
import TabsLayout from '../../app/(tabs)/_layout';
import Today from '../../app/(tabs)/today';
import Read from '../../app/(tabs)/read';
import Memorize from '../../app/(tabs)/memorize';
import Family from '../../app/(tabs)/family';
import Settings from '../../app/settings';
import { useThemeSettings } from '../../src/theme/settings';

jest.mock('expo-font', () => ({
  ...jest.requireActual('expo-font'),
  useFonts: () => [true, null],
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../src/api/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn(),
      onAuthStateChange: jest.fn(),
      signInWithPassword: jest.fn(),
      signOut: jest.fn(),
    },
  },
}));
jest.mock('../../src/api/client', () => {
  class ApiError extends Error {}
  return { api: jest.fn(), ApiError };
});

const auth = supabase.auth as unknown as {
  getSession: jest.Mock;
  onAuthStateChange: jest.Mock;
  signOut: jest.Mock;
};

async function until<T>(get: () => T): Promise<T> {
  let out!: T;
  await waitFor(() => {
    out = get();
  });
  return out;
}

let emit: (session: unknown) => void;

const routes = {
  _layout: RootLayout,
  index: Index,
  'sign-in': SignIn,
  '(tabs)/_layout': TabsLayout,
  '(tabs)/today': Today,
  '(tabs)/read': Read,
  '(tabs)/memorize': Memorize,
  '(tabs)/family': Family,
  settings: Settings,
};

beforeEach(() => {
  jest.clearAllMocks();
  useThemeSettings.setState({ family: 'noor', appearance: 'system', reduceGlass: false });
  auth.getSession.mockResolvedValue({ data: { session: { access_token: 't' } } });
  auth.onAuthStateChange.mockImplementation((cb: (e: string, s: unknown) => void) => {
    emit = (s) => cb(s ? 'SIGNED_IN' : 'SIGNED_OUT', s);
    return { data: { subscription: { unsubscribe: jest.fn() } } };
  });
  auth.signOut.mockImplementation(async () => {
    emit(null);
    return { error: null };
  });
  (api as jest.Mock).mockResolvedValue({
    learners: [{ id: 'l1', kind: 'self', nickname: 'Omar', ageBand: '18_plus' }],
  });
});

it('opens Settings from the profile button showing the learner initial', async () => {
  await renderRouter(routes, { initialUrl: '/today' });
  expect(await until(() => screen.getByText('O'))).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Settings' }));
  expect(await until(() => screen.getByText('Sign out'))).toBeTruthy();
});

it('switches theme, appearance and reduce glass', async () => {
  await renderRouter(routes, { initialUrl: '/settings' });
  await fireEvent.press(await until(() => screen.getByText('Night & Gold')));
  expect(useThemeSettings.getState().family).toBe('nightGold');
  await fireEvent.press(screen.getByText('Dark'));
  expect(useThemeSettings.getState().appearance).toBe('dark');
  await fireEvent(screen.getByRole('switch', { name: 'Reduce glass effects' }), 'valueChange', true);
  expect(useThemeSettings.getState().reduceGlass).toBe(true);
});

it('signs out', async () => {
  await renderRouter(routes, { initialUrl: '/settings' });
  await fireEvent.press(await until(() => screen.getByText('Sign out')));
  expect(auth.signOut).toHaveBeenCalled();
  expect(await until(() => screen.getByRole('button', { name: 'Sign in' }))).toBeTruthy();
});
