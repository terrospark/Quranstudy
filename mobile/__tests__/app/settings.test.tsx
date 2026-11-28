import { act, fireEvent, screen } from '@testing-library/react-native';
import { waitFor } from '../../src/test-utils/waitFor';
import { renderRouter, type RenderRouterResult } from 'expo-router/testing-library';
import { supabase } from '../../src/api/supabase';
import { api } from '../../src/api/client';
import { useWelcome } from '../../src/state/welcome';
import RootLayout from '../../app/_layout';
import Index from '../../app/index';
import SignIn from '../../app/sign-in';
import TabsLayout from '../../app/(tabs)/_layout';
import Today from '../../app/(tabs)/today';
import Family from '../../app/family/index';
import Settings from '../../app/settings';
import Profile from '../../app/account/profile';
import { useThemeSettings } from '../../src/theme/settings';
import { FAMILIES } from '../../src/features/settings/options';
import { Alert, type AlertButton } from 'react-native';
import { usePlayer } from '../../src/audio/player';
import { useCelebration, useLearner } from '../../src/state/learner';
import { usePlayback } from '../../src/state/playback';
import { useReaderPosition } from '../../src/state/readerPosition';
import { queryClient } from '../../src/api/queryClient';

jest.mock('../../src/ui/swift/available', () => ({ swiftUIScreens: () => false }));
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
  // Native tabs mount every screen, so the tabs this test does not drive are empty.
  '(tabs)/read': () => null,
  '(tabs)/memorize': () => null,
  'family/index': Family,
  'settings': Settings,
  'account/profile': Profile,
};

beforeEach(() => {
  useWelcome.setState({ done: true });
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
  await fireEvent.press(screen.getByRole('button', { name: 'Profile and settings' }));
  expect(await until(() => screen.getByRole('button', { name: 'Profile, Your account and data' }))).toBeTruthy();
  expect(screen.queryByText('Sign out')).toBeNull();
});

it('Sign out and the account tools live on the Profile screen', async () => {
  await renderRouter(routes, { initialUrl: '/settings' });
  await fireEvent.press(await until(() => screen.getByRole('button', { name: 'Profile, Your account and data' })));
  expect(screen).toHavePathname('/account/profile');
  expect(await until(() => screen.getByText('Sign out'))).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Download my data' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Delete my account' })).toBeTruthy();
});

it('lists Lapis first among the themes and still lets Paper be chosen', async () => {
  await renderRouter(routes, { initialUrl: '/settings' });
  await until(() => screen.getByText('Lapis'));
  expect(FAMILIES.map((f) => f.label)).toEqual([
    'Lapis',
    'Pearl & Obsidian',
    'Aurora',
    'Solar Eclipse',
    'Noor',
    'Night & Gold',
    'Paper',
  ]);
  await fireEvent.press(screen.getByText('Paper'));
  expect(useThemeSettings.getState().family).toBe('paper');
});

it('switches theme, appearance and glass level', async () => {
  await renderRouter(routes, { initialUrl: '/settings' });
  await fireEvent.press(await until(() => screen.getByText('Night & Gold')));
  expect(useThemeSettings.getState().family).toBe('nightGold');
  await fireEvent.press(screen.getByText('Dark'));
  expect(useThemeSettings.getState().appearance).toBe('dark');
  await fireEvent.press(screen.getByText('Immersive'));
  expect(useThemeSettings.getState().glass).toBe('immersive');
  await fireEvent.press(screen.getByText('Minimal'));
  expect(useThemeSettings.getState().glass).toBe('minimal');
  // Minimal is the old Reduce glass: the solid-surface fallback keeps working.
  expect(useThemeSettings.getState().reduceGlass).toBe(true);
});

it('the theme control is a SwiftUI segmented control on iOS', async () => {
  await renderRouter(routes, { initialUrl: '/settings' });
  await until(() => screen.getByText('Night & Gold'));
  expect(screen.getAllByTestId('swiftui-host').length).toBeGreaterThanOrEqual(1);
});

/** Opens Profile from Settings, presses Sign out and confirms in the alert. */
async function confirmSignOut() {
  const alert = jest.spyOn(Alert, 'alert');
  await fireEvent.press(await until(() => screen.getByRole('button', { name: 'Profile, Your account and data' })));
  await fireEvent.press(await until(() => screen.getByText('Sign out')));
  const buttons = alert.mock.calls[0][2] as AlertButton[];
  await act(async () => buttons.find((b) => b.text === 'Sign out')?.onPress?.());
  alert.mockRestore();
}

/** Route names anywhere in the navigation state. */
function routeNames(router: RenderRouterResult): string[] {
  const names: string[] = [];
  const walk = (state: { routes?: { name: string; state?: unknown }[] } | undefined) => {
    for (const r of state?.routes ?? []) {
      names.push(r.name);
      walk(r.state as typeof state);
    }
  };
  walk(router.getRouterState() as Parameters<typeof walk>[0]);
  return names;
}

it('asks before signing out and does nothing on Cancel', async () => {
  const alert = jest.spyOn(Alert, 'alert');
  await renderRouter(routes, { initialUrl: '/account/profile' });
  await fireEvent.press(await until(() => screen.getByText('Sign out')));
  expect(alert).toHaveBeenCalledWith('Sign out?', expect.any(String), [
    expect.objectContaining({ text: 'Cancel', style: 'cancel' }),
    expect.objectContaining({ text: 'Sign out', style: 'destructive' }),
  ]);
  const buttons = alert.mock.calls[0][2] as AlertButton[];
  await act(async () => buttons.find((b) => b.text === 'Cancel')?.onPress?.());
  expect(auth.signOut).not.toHaveBeenCalled();
  alert.mockRestore();
});

it('signs out after confirming', async () => {
  await renderRouter(routes, { initialUrl: '/settings' });
  await confirmSignOut();
  expect(auth.signOut).toHaveBeenCalled();
  expect(await until(() => screen.getByRole('button', { name: 'Sign in' }))).toBeTruthy();
});

it('leaves no signed-in screen behind after signing out from Today → Settings', async () => {
  const router = await renderRouter(routes, { initialUrl: '/today' });
  await fireEvent.press(await until(() => screen.getByRole('button', { name: 'Profile and settings' })));
  await confirmSignOut();
  // Signing out leaves the account screens and drops the user back in as a guest.
  await until(() => expect(routeNames(router)).not.toContain('account/profile'));
  expect(routeNames(router)).not.toContain('family/index');
});

it('clears the cache, player and per-user state on sign-out', async () => {
  const stop = jest.fn(usePlayer.getState().stop);
  usePlayer.setState({ stop });
  await renderRouter(routes, { initialUrl: '/today' });
  await until(() => screen.getByText('O'));
  expect(queryClient.getQueryCache().getAll().length).toBeGreaterThan(0);
  await act(async () => {
    useLearner.getState().setLearner('l1');
    useCelebration.getState().markShown('l1', '2026-11-09');
    useReaderPosition.getState().set('/reader/2?verse=5');
    usePlayback.getState().setPrefs('l1', { rate: 1.5 });
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Profile and settings' }));
  await confirmSignOut();
  // The guest Today stays mounted and refetches public content; nothing of the old user may remain.
  // 'quran-lessons' is the course outline, the same for everyone; a learner's progress in it is keyed apart.
  const PUBLIC = ['chapters', 'verses', 'reflection', 'roots', 'quran-lessons'];
  await until(() => {
    const kept = queryClient
      .getQueryCache()
      .getAll()
      .filter((q) => q.state.data !== undefined && !PUBLIC.includes(String(q.queryKey[0])));
    expect(kept).toHaveLength(0);
  });
  expect(stop).toHaveBeenCalled();
  expect(useLearner.getState().learnerId).toBeNull();
  expect(useCelebration.getState().shown).toEqual({});
  expect(useReaderPosition.getState().lastReaderPath).toBeNull();
  expect(usePlayback.getState().prefs).toEqual({});
});
