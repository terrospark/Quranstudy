import { fireEvent, screen } from '@testing-library/react-native';
import { waitFor } from '../../src/test-utils/waitFor';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';
import { supabase } from '../../src/api/supabase';
import { api } from '../../src/api/client';
import { queryClient } from '../../src/api/queryClient';
import { useWelcome } from '../../src/state/welcome';
import RootLayout from '../../app/_layout';
import Index from '../../app/index';
import SignIn from '../../app/sign-in';
import TabsLayout from '../../app/(tabs)/_layout';
import Family from '../../app/family/index';
import Settings from '../../app/settings';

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
  signInWithPassword: jest.Mock;
};
let emit: (session: unknown) => void;
const OFFLINE = "Can't reach Jariya. Check your Wi-Fi and try again.";

async function until<T>(get: () => T): Promise<T> {
  let out!: T;
  await waitFor(() => {
    out = get();
  });
  return out;
}

const routes = {
  _layout: RootLayout,
  index: Index,
  'sign-in': SignIn,
  '(tabs)/_layout': TabsLayout,
  '(tabs)/today': () => <Text>Today screen</Text>,
  // Native tabs mount every screen, so the tabs this test does not drive are empty.
  '(tabs)/read': () => null,
  '(tabs)/memorize': () => null,
  'family/index': Family,
  'settings': Settings,
  setup: () => <Text>Setup screen</Text>,
};

/** The sign-in screen opens on the ways to sign in; the email form is behind "Continue with email". */
async function openEmailForm() {
  await fireEvent.press(await until(() => screen.getByRole('button', { name: 'Continue with email' })));
}

beforeEach(() => {
  useWelcome.setState({ done: true });
  jest.clearAllMocks();
  auth.getSession.mockResolvedValue({ data: { session: null } });
  auth.onAuthStateChange.mockImplementation((cb: (e: string, s: unknown) => void) => {
    emit = (s) => cb('SIGNED_IN', s);
    return { data: { subscription: { unsubscribe: jest.fn() } } };
  });
  // An existing account (a parent with no child yet), so the tabs do not send it to profile setup.
  (api as jest.Mock).mockResolvedValue({ account: { id: 'a1', role: 'parent' }, learners: [] });
});

it('shows Sign in when there is no session', async () => {
  await renderRouter(routes, { initialUrl: '/sign-in' });
  await openEmailForm();
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
});

it('signs in with the typed credentials and lands on Today', async () => {
  auth.signInWithPassword.mockImplementation(async () => {
    emit({ access_token: 't' });
    return { data: {}, error: null };
  });
  await renderRouter(routes, { initialUrl: '/sign-in' });
  await openEmailForm();
  await fireEvent.changeText(screen.getByLabelText('Email'), 'a@b.co');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'pw12345');
  await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
  expect(await until(() => screen.getByText('Today screen'))).toBeTruthy();
  expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'a@b.co', password: 'pw12345' });
  expect(screen).toHavePathname('/today');
});

it('renders a sign-in error inline', async () => {
  auth.signInWithPassword.mockResolvedValue({ data: {}, error: { message: 'Invalid login credentials' } });
  await renderRouter(routes, { initialUrl: '/sign-in' });
  await openEmailForm();
  await fireEvent.changeText(screen.getByLabelText('Email'), 'a@b.co');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'nope');
  await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
  expect(await until(() => screen.getByText('Invalid login credentials'))).toBeTruthy();
});

it('offers in-app account creation from the sign-in screen', async () => {
  await renderRouter(routes, { initialUrl: '/sign-in' });
  await openEmailForm();
  await fireEvent.press(screen.getByRole('button', { name: 'Create account' }));
  expect(screen.getByLabelText('Confirm password')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Create account' })).toBeTruthy();
});

it('sends a signed-in user from / to Today', async () => {
  auth.getSession.mockResolvedValue({ data: { session: { access_token: 't' } } });
  await renderRouter(routes, { initialUrl: '/' });
  await until(() => expect(screen).toHavePathname('/today'));
});

it('sends a signed-in user away from /sign-in', async () => {
  auth.getSession.mockResolvedValue({ data: { session: { access_token: 't' } } });
  await renderRouter(routes, { initialUrl: '/sign-in' });
  await until(() => expect(screen).toHavePathname('/today'));
});

it('opens a signed-out cold start on Today as a guest and calls no signed-in API', async () => {
  await renderRouter(routes, { initialUrl: '/' });
  expect(await until(() => screen.getByText('Today screen'))).toBeTruthy();
  expect(screen).toHavePathname('/today');
  expect(api).not.toHaveBeenCalled();
});

it('keeps signed-in screens out of reach for a guest', async () => {
  await renderRouter(routes, { initialUrl: '/family' });
  expect(await until(() => screen.getByText('Today screen'))).toBeTruthy();
  expect(screen.queryByText('Add a child')).toBeNull();
});

it('re-enables Sign in and says offline when sign-in hangs for 15 s', async () => {
  auth.signInWithPassword.mockReturnValue(new Promise(() => undefined));
  await renderRouter(routes, { initialUrl: '/sign-in' });
  await openEmailForm();
  await fireEvent.changeText(screen.getByLabelText('Email'), 'a@b.co');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'pw12345');
  // The press's act scope stays open until the handler settles, so drive the clock from outside it.
  let settled = false;
  const pressing = fireEvent.press(screen.getByRole('button', { name: 'Sign in' })).then(() => {
    settled = true;
  });
  jest.advanceTimersByTime(14_900);
  await Promise.resolve();
  expect(settled).toBe(false);
  jest.advanceTimersByTime(100);
  await pressing;
  expect(screen.getByText(OFFLINE)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  expect(auth.signInWithPassword).toHaveBeenCalledTimes(1);
});

it('sends a signed-in user with nothing on the server yet to profile setup', async () => {
  queryClient.clear(); // earlier tests cached an existing account
  (api as jest.Mock).mockResolvedValue({ account: null, learners: [] });
  auth.getSession.mockResolvedValue({ data: { session: { access_token: 't' } } });
  await renderRouter(routes, { initialUrl: '/' });
  await until(() => expect(screen).toHavePathname('/setup'));
});
