import { act, fireEvent, screen } from '@testing-library/react-native';
import * as Sharing from 'expo-sharing';
import { renderRouter } from 'expo-router/testing-library';
import { Alert, StyleSheet, type AlertButton, type StyleProp, type TextStyle } from 'react-native';
import RootLayout from '../../app/_layout';
import Index from '../../app/index';
import SignIn from '../../app/sign-in';
import TabsLayout from '../../app/(tabs)/_layout';
import Family from '../../app/family/index';
import Settings from '../../app/settings';
import Privacy from '../../app/account/privacy';
import About from '../../app/account/about';
import Profile from '../../app/account/profile';
import { api } from '../../src/api/client';
import { queryClient } from '../../src/api/queryClient';
import { supabase } from '../../src/api/supabase';
import { usePlayer } from '../../src/audio/player';
import { useLearner } from '../../src/state/learner';
import { waitFor } from '../../src/test-utils/waitFor';
import { contrast } from '../../src/theme/contrast';
import { palette } from '../../src/theme/palettes';
import { useThemeSettings } from '../../src/theme/settings';

jest.mock('../../src/features/reminders/useReminderSync', () => ({ useReminderSync: jest.fn(), useReminderTaps: jest.fn() }));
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
jest.mock('../../src/api/client', () => ({
  api: jest.fn(),
  ApiError: jest.requireActual('../../src/api/errors').ApiError,
}));
jest.mock('expo-sharing', () => ({
  shareAsync: jest.fn(async () => undefined),
  isAvailableAsync: jest.fn(async () => true),
}));
jest.mock('expo-file-system', () => {
  const File = jest.fn().mockImplementation((dir: string, name: string) => ({
    uri: `${dir}/${name}`,
    create: jest.fn(),
    write: jest.fn(),
    delete: jest.fn(),
  }));
  return { File, Paths: { cache: 'file:///cache' } };
});

const auth = supabase.auth as unknown as {
  getSession: jest.Mock;
  onAuthStateChange: jest.Mock;
  signOut: jest.Mock;
};
const apiMock = api as jest.Mock;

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
  '(tabs)/today': () => null,
  // Native tabs mount every screen, so the tabs this test does not drive are empty.
  '(tabs)/read': () => null,
  '(tabs)/memorize': () => null,
  'family/index': Family,
  'settings': Settings,
  'account/privacy': Privacy,
  'account/about': About,
  'account/profile': Profile,
};

const learner = (id: string, kind: 'self' | 'child', name: string) => ({
  id,
  kind,
  displayName: name,
  ageBand: kind === 'self' ? '18_plus' : 'under_13',
  level: 'reads_fluently',
  goal: 'memorize',
  childMode: false,
  avatarKey: null,
});

let consent = 'confirmed';
let deleteFails = false;
let revokeFails = false;
/** Replaces the export answer (a deferred promise or a failure) when set. */
let exportAnswer: (() => Promise<unknown>) | null = null;
/** The active learner when the revoke request went out. */
let learnerAtRevoke: string | null | undefined;
let emit: (session: unknown) => void;

beforeEach(() => {
  jest.clearAllMocks();
  queryClient.clear();
  consent = 'confirmed';
  deleteFails = false;
  revokeFails = false;
  exportAnswer = null;
  learnerAtRevoke = undefined;
  useLearner.setState({ learnerId: null });
  (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(true);
  auth.getSession.mockResolvedValue({ data: { session: { access_token: 't' } } });
  auth.onAuthStateChange.mockImplementation((cb: (e: string, s: unknown) => void) => {
    emit = (s) => cb(s ? 'SIGNED_IN' : 'SIGNED_OUT', s);
    return { data: { subscription: { unsubscribe: jest.fn() } } };
  });
  auth.signOut.mockImplementation(async () => {
    emit(null);
    return { error: null };
  });
  apiMock.mockImplementation(async (path: string, init?: { method?: string }) => {
    if (path === '/v1/consent') return { status: consent };
    if (path === '/v1/me/export') return exportAnswer ? exportAnswer() : { account: 'x' };
    if (path === '/v1/consent/revoke') {
      learnerAtRevoke = useLearner.getState().learnerId;
      if (revokeFails) throw new Error('Revoke failed');
      consent = 'revoked';
      return {};
    }
    if (path === '/v1/me' && init?.method === 'DELETE') {
      if (deleteFails) throw new Error('Server said no');
      return {};
    }
    return { learners: [learner('l1', 'self', 'Omar'), learner('c1', 'child', 'Yusuf')], consent };
  });
});

/** Presses the first alert's button with the given text. */
async function answerAlert(alert: jest.SpyInstance, text: string) {
  const buttons = alert.mock.calls[0][2] as AlertButton[];
  await act(async () => buttons.find((b) => b.text === text)?.onPress?.());
}

it('downloads my data through the share sheet', async () => {
  await renderRouter(routes, { initialUrl: '/account/profile' });
  await fireEvent.press(await until(() => screen.getByRole('button', { name: 'Download my data' })));
  await until(() => expect(Sharing.shareAsync).toHaveBeenCalledTimes(1));
  expect(Sharing.shareAsync).toHaveBeenCalledWith(expect.stringContaining('jariya-data-'), expect.anything());
});

const exportCalls = () => apiMock.mock.calls.filter(([p]) => p === '/v1/me/export');

it('shows the ripple loader while the export is pending, and sends one request on a double tap', async () => {
  let release: (v: unknown) => void = () => {};
  exportAnswer = () => new Promise((r) => (release = r));
  await renderRouter(routes, { initialUrl: '/account/profile' });
  const button = await until(() => screen.getByRole('button', { name: 'Download my data' }));
  expect(screen.queryAllByLabelText('Loading')).toHaveLength(0);
  await act(async () => {
    fireEvent.press(button);
    fireEvent.press(button);
  });
  await until(() => expect(screen.getAllByLabelText('Loading')).toHaveLength(1));
  expect(screen.getByRole('button', { name: 'Download my data' }).props.accessibilityState).toMatchObject({
    busy: true,
    disabled: true,
  });
  expect(exportCalls()).toHaveLength(1);
  await act(async () => release({ account: 'x' }));
  await until(() => expect(Sharing.shareAsync).toHaveBeenCalledTimes(1));
  await until(() => expect(screen.queryAllByLabelText('Loading')).toHaveLength(0));
  expect(exportCalls()).toHaveLength(1);
});

it('shows an error card with retry when the export fails', async () => {
  exportAnswer = () => Promise.reject(new Error('Export unavailable'));
  await renderRouter(routes, { initialUrl: '/account/profile' });
  await fireEvent.press(await until(() => screen.getByRole('button', { name: 'Download my data' })));
  expect(await until(() => screen.getByText('Export unavailable'))).toBeTruthy();
  expect(Sharing.shareAsync).not.toHaveBeenCalled();
  exportAnswer = null;
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  await until(() => expect(Sharing.shareAsync).toHaveBeenCalledTimes(1));
  expect(exportCalls()).toHaveLength(2);
  await until(() => expect(screen.queryByText('Export unavailable')).toBeNull());
});

it('shows an inline message when sharing is unavailable', async () => {
  (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(false);
  await renderRouter(routes, { initialUrl: '/account/profile' });
  await fireEvent.press(await until(() => screen.getByRole('button', { name: 'Download my data' })));
  expect(await until(() => screen.getByText("Sharing isn't available on this device."))).toBeTruthy();
  expect(screen.getByText('Try again')).toBeTruthy();
});

it('hides Withdraw unless consent is granted', async () => {
  consent = 'pending';
  await renderRouter(routes, { initialUrl: '/account/profile' });
  await until(() => screen.getByRole('button', { name: 'Download my data' }));
  await act(async () => {});
  expect(screen.queryByText('Withdraw parental consent')).toBeNull();
});

it('confirms before withdrawing, then revokes and moves a child learner to the adult', async () => {
  const stop = jest.fn();
  usePlayer.setState({ stop });
  useLearner.setState({ learnerId: 'c1' });
  const alert = jest.spyOn(Alert, 'alert');
  await renderRouter(routes, { initialUrl: '/account/profile' });
  await fireEvent.press(await until(() => screen.getByRole('button', { name: 'Withdraw parental consent' })));
  expect(alert).toHaveBeenCalledWith(
    'Withdraw consent?',
    'All child profiles and their progress will be deleted.',
    expect.any(Array),
  );
  expect(apiMock).not.toHaveBeenCalledWith('/v1/consent/revoke', expect.anything());
  await answerAlert(alert, 'Withdraw');
  await until(() => expect(apiMock).toHaveBeenCalledWith('/v1/consent/revoke', { method: 'POST' }));
  // Switched before the revoke, so its cleanup never leaves tabs on a deleted child.
  expect(learnerAtRevoke).toBe('l1');
  expect(stop).toHaveBeenCalled();
  await until(() => expect(useLearner.getState().learnerId).toBe('l1'));
  await until(() => expect(screen.queryByText('Withdraw parental consent')).toBeNull());
  alert.mockRestore();
});

it('stays on the adult with an inline error when the withdraw fails', async () => {
  revokeFails = true;
  const stop = jest.fn();
  usePlayer.setState({ stop });
  useLearner.setState({ learnerId: 'c1' });
  const alert = jest.spyOn(Alert, 'alert');
  await renderRouter(routes, { initialUrl: '/account/profile' });
  await fireEvent.press(await until(() => screen.getByRole('button', { name: 'Withdraw parental consent' })));
  await answerAlert(alert, 'Withdraw');
  expect(await until(() => screen.getByText('Revoke failed'))).toBeTruthy();
  expect(learnerAtRevoke).toBe('l1');
  expect(useLearner.getState().learnerId).toBe('l1');
  alert.mockRestore();
});

it('keeps Delete disabled until DELETE is typed, then deletes and leaves the account screen as a guest', async () => {
  await renderRouter(routes, { initialUrl: '/account/profile' });
  const button = await until(() => screen.getByRole('button', { name: 'Delete my account' }));
  expect(button.props.accessibilityState.disabled).toBe(true);
  const input = screen.getByLabelText('Type DELETE to confirm');
  await fireEvent.changeText(input, 'delete');
  expect(screen.getByRole('button', { name: 'Delete my account' }).props.accessibilityState.disabled).toBe(true);
  await fireEvent.changeText(input, ' DELETE ');
  await fireEvent.press(screen.getByRole('button', { name: 'Delete my account' }));
  await until(() => expect(screen.queryByRole('button', { name: 'Delete my account' })).toBeNull());
  expect(apiMock).toHaveBeenCalledWith('/v1/me', { method: 'DELETE' });
});

it('stays signed in with an inline error when the delete fails', async () => {
  deleteFails = true;
  await renderRouter(routes, { initialUrl: '/account/profile' });
  await fireEvent.changeText(await until(() => screen.getByLabelText('Type DELETE to confirm')), 'DELETE');
  await fireEvent.press(screen.getByRole('button', { name: 'Delete my account' }));
  expect(await until(() => screen.getByText('Server said no'))).toBeTruthy();
  expect(auth.signOut).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
});

it('does not send two deletes on a double tap', async () => {
  await renderRouter(routes, { initialUrl: '/account/profile' });
  await fireEvent.changeText(await until(() => screen.getByLabelText('Type DELETE to confirm')), 'DELETE');
  const press = screen.getByRole('button', { name: 'Delete my account' });
  await act(async () => {
    fireEvent.press(press);
    fireEvent.press(press);
  });
  await until(() => expect(screen.queryByRole('button', { name: 'Delete my account' })).toBeNull());
  expect(apiMock.mock.calls.filter(([p, i]) => p === '/v1/me' && i?.method === 'DELETE')).toHaveLength(1);
});

it('opens Family from the Family row', async () => {
  await renderRouter(routes, { initialUrl: '/settings' });
  await fireEvent.press(await until(() => screen.getByRole('button', { name: 'Family' })));
  await until(() => expect(screen).toHavePathname('/family'));
});

it('shows the privacy policy heading and the credits', async () => {
  await renderRouter(routes, { initialUrl: '/settings' });
  await fireEvent.press(await until(() => screen.getByRole('button', { name: 'Privacy policy' })));
  expect(await until(() => screen.getByText('Jariya privacy policy'))).toBeTruthy();
  expect(screen.getByText('The short version')).toBeTruthy();
});

it('shows About & credits', async () => {
  await renderRouter(routes, { initialUrl: '/account/about' });
  expect(await until(() => screen.getByText('through its Content APIs.', { exact: false }))).toBeTruthy();
  expect(screen.getByText('Fonts')).toBeTruthy();
});

describe('dark mode on Profile', () => {
  type Node = { type: string; props: Record<string, unknown>; children: (Node | string)[] | null };

  /** Every Text colour with the nearest painted background behind it (disabled controls skipped). */
  function textOnBackgrounds(fallbackBg: string): { text: string; color: string; bg: string }[] {
    const out: { text: string; color: string; bg: string }[] = [];
    const walk = (n: Node | string, bg: string, disabled: boolean) => {
      if (typeof n === 'string') return;
      const style = StyleSheet.flatten(n.props.style as StyleProp<TextStyle>) ?? {};
      const here = typeof style.backgroundColor === 'string' && style.backgroundColor !== 'transparent' ? style.backgroundColor : bg;
      const off = disabled || (n.props.accessibilityState as { disabled?: boolean } | undefined)?.disabled === true;
      if (n.type === 'Text' && !off && typeof style.color === 'string') {
        const text = (n.children ?? []).filter((c) => typeof c === 'string').join('');
        if (text.trim()) out.push({ text, color: style.color, bg: here });
      }
      for (const c of n.children ?? []) walk(c, here, off);
    };
    const tree = screen.toJSON() as Node | Node[] | null;
    for (const root of Array.isArray(tree) ? tree : tree ? [tree] : []) walk(root, fallbackBg, false);
    return out;
  }

  it.each(['noor', 'nightGold'] as const)(
    'keeps every label readable after switching %s to dark on the Profile screen',
    async (family) => {
      await act(async () => useThemeSettings.setState({ family, appearance: 'light', reduceGlass: false }));
      await renderRouter(routes, { initialUrl: '/account/profile' });
      await until(() => screen.getByRole('button', { name: 'Download my data' }));
      // Switch while the screen is open, the way the bug was found.
      await act(async () => useThemeSettings.setState({ appearance: 'dark' }));
      const j = palette(family, true);
      const labels = textOnBackgrounds(j.surface);
      expect(labels.map((l) => l.text)).toEqual(
        expect.arrayContaining(['Download my data', 'Delete my account']),
      );
      const low = labels.filter((l) => contrast(l.color, l.bg) < 4.5);
      expect(low).toEqual([]);
    },
  );
});
