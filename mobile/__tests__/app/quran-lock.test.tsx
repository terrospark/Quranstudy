import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import QuranLock from '../../app/quran-lock';
import { ApiError } from '../../src/api/client';
import { quranLockNative } from '../../src/native/quranLock';
import { useChildDevice } from '../../src/state/childDevice';
import { useInterfaceLanguage } from '../../src/i18n/store';
import { useWelcome } from '../../src/state/welcome';
import { latinWordsOn } from '../../src/test-utils/spokenText';
import { waitFor } from '../../src/test-utils/waitFor';

const mockApi = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
}));
jest.mock('../../src/api/client', () => ({
  ...jest.requireActual('../../src/api/client'),
  api: (...a: unknown[]) => mockApi(...a),
}));
jest.mock('../../src/api/supabase', () => ({}));
jest.mock('../../src/native/quranLock', () => ({
  quranLockNative: {
    isSupported: jest.fn(),
    getPermissions: jest.fn(),
    openUsageAccessSettings: jest.fn(),
    openOverlaySettings: jest.fn(),
    listLaunchableApps: jest.fn(),
  },
}));
jest.mock('../../src/features/quranLock/sync', () => ({
  syncQuranLock: jest.fn().mockResolvedValue('applied'),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const native = quranLockNative as unknown as Record<string, jest.Mock>;
const VIEW = {
  enabled: false,
  lockStartTime: '16:00',
  allowlist: [{ package: 'com.example.maps', label: 'Maps' }],
  device: null,
  lastCheckinAt: null,
  stale: false,
  overrideUntil: null,
  emailAlerts: false,
  goalReady: true,
  tamper: [],
};

let qc: QueryClient;
const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const renderScreen = async () =>
  await render(
    <QueryClientProvider client={qc}>
      <SafeAreaProvider initialMetrics={{ frame, insets }}>
        <QuranLock />
      </SafeAreaProvider>
    </QueryClientProvider>,
  );

async function find<T>(q: () => T): Promise<T> {
  let r!: T;
  await waitFor(() => {
    r = q();
  });
  return r;
}

const puts = () => mockApi.mock.calls.filter((c) => c[1]?.method === 'PUT');

async function unlockWith(pin: string) {
  await fireEvent.changeText((await find(() => screen.getByLabelText('Parent PIN'))), pin);
  await fireEvent.press(screen.getByLabelText('Change settings'));
}

beforeEach(() => {
  jest.clearAllMocks();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  useChildDevice.setState({ learnerId: 'l2' });
  native.isSupported.mockReturnValue(true);
  native.getPermissions.mockResolvedValue({ usageAccess: false, overlay: true, notifications: true });
  native.openUsageAccessSettings.mockResolvedValue(undefined);
  native.openOverlaySettings.mockResolvedValue(undefined);
  native.listLaunchableApps.mockResolvedValue([
    { package: 'com.example.reader', label: 'Story Reader' },
    { package: 'com.example.maps', label: 'Maps' },
  ]);
  mockApi.mockImplementation(async (_path: string, init?: { method?: string }) =>
    init?.method === 'PUT' ? { ...VIEW, enabled: true } : VIEW,
  );
});

describe('Quran Lock child screen', () => {
  it('is read-only until the PIN is accepted', async () => {
    await renderScreen();
    expect((await find(() => screen.getByLabelText('Parent PIN')))).toBeTruthy();
    expect(screen.queryByLabelText('Quran Lock on or off')).toBeNull();
    expect(screen.queryByLabelText('Lock Start Time')).toBeNull();
    expect(screen.queryByLabelText('Add an app')).toBeNull();
    // A PIN that is not 6 digits does not unlock.
    await fireEvent.changeText(screen.getByLabelText('Parent PIN'), '123');
    expect(screen.getByLabelText('Change settings').props.accessibilityState.disabled).toBe(true);
    await unlockWith('123456');
    expect((await find(() => screen.getByLabelText('Quran Lock on or off')))).toBeTruthy();
    expect(screen.getByLabelText('Lock Start Time')).toBeTruthy();
    expect(puts()).toHaveLength(0); // typing the PIN alone changes nothing
  });

  it('permission buttons call the native openers', async () => {
    await renderScreen();
    expect((await find(() => screen.getByText('Usage Access: not allowed')))).toBeTruthy();
    expect(screen.getByText('Display over other apps: allowed')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Open Usage Access settings'));
    await fireEvent.press(screen.getByLabelText('Open Display over other apps settings'));
    expect(native.openUsageAccessSettings).toHaveBeenCalledTimes(1);
    expect(native.openOverlaySettings).toHaveBeenCalledTimes(1);
  });

  it('enable sends acknowledgedPolicy and parentPin after the disclosure', async () => {
    await renderScreen();
    await unlockWith('123456');
    await fireEvent((await find(() => screen.getByLabelText('Quran Lock on or off'))), 'valueChange', true);
    // Disclosure first: nothing is sent yet.
    expect((await find(() => screen.getByText('Before you turn this on')))).toBeTruthy();
    expect(screen.getByText(/Usage Access lets Jariya see which app is open/)).toBeTruthy();
    expect(screen.getByText(/Jariya never sends which apps you use/)).toBeTruthy();
    expect(screen.getByText(/Jariya can tell your parent if these permissions are turned off/)).toBeTruthy();
    expect(screen.getByText(/Phone, calls and Settings/)).toBeTruthy();
    expect(screen.getByText(/does not connect to Jariya for a day, Quran Lock stops locking until it does/)).toBeTruthy();
    expect(screen.queryByText(/stays on this phone/)).toBeNull();
    expect(puts()).toHaveLength(0);
    await fireEvent.press(screen.getByLabelText('I understand, turn on Quran Lock'));
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(puts()[0][0]).toBe('/v1/learners/l2/quran-lock');
    expect(puts()[0][1].body).toEqual({ enabled: true, acknowledgedPolicy: true, parentPin: '123456' });
  });

  it('adds an app from this phone and sends only its package and label', async () => {
    await renderScreen();
    await unlockWith('123456');
    await fireEvent.press((await find(() => screen.getByLabelText('Add an app'))));
    await fireEvent.press((await find(() => screen.getByLabelText('Add Story Reader'))));
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(puts()[0][1].body).toEqual({
      allowlistAdd: [{ package: 'com.example.reader', label: 'Story Reader' }],
      parentPin: '123456',
    });
  });

  it('wrong PIN shows the error and stays read-only', async () => {
    mockApi.mockImplementation(async (_p: string, init?: { method?: string }) => {
      if (init?.method === 'PUT') throw new ApiError(401, 'wrong_pin', 'Wrong parent PIN');
      return VIEW;
    });
    await renderScreen();
    await unlockWith('000000');
    await fireEvent((await find(() => screen.getByLabelText('Quran Lock on or off'))), 'valueChange', true);
    await fireEvent.press((await find(() => screen.getByLabelText('I understand, turn on Quran Lock'))));
    expect((await find(() => screen.getByText('Wrong parent PIN')))).toBeTruthy();
    // Controls are locked again and the PIN field is empty.
    expect(screen.queryByLabelText('Quran Lock on or off')).toBeNull();
    expect(screen.getByLabelText('Parent PIN').props.value).toBe('');
    // The wrong PIN is not kept for another attempt.
    expect(puts()).toHaveLength(1);
  });

  it('shows a calm message when the parent has not set a PIN (parent_pin_required)', async () => {
    mockApi.mockImplementation(async (_p: string, init?: { method?: string }) => {
      if (init?.method === 'PUT') throw new ApiError(409, 'parent_pin_required', 'Set a parent PIN first');
      return VIEW;
    });
    await renderScreen();
    await unlockWith('123456');
    await fireEvent((await find(() => screen.getByLabelText('Quran Lock on or off'))), 'valueChange', true);
    await fireEvent.press((await find(() => screen.getByLabelText('I understand, turn on Quran Lock'))));
    expect((await find(() => screen.getByText('Ask your parent to set a Parent PIN first')))).toBeTruthy();
  });

  it('shows the lock-out message on 429 and a goal message when no daily goal is set', async () => {
    let err: ApiError = new ApiError(429, 'locked', 'Too many tries. Please wait 15 minutes and try again.');
    mockApi.mockImplementation(async (_p: string, init?: { method?: string }) => {
      if (init?.method === 'PUT') throw err;
      return VIEW;
    });
    await renderScreen();
    await unlockWith('123456');
    await fireEvent((await find(() => screen.getByLabelText('Quran Lock on or off'))), 'valueChange', true);
    await fireEvent.press((await find(() => screen.getByLabelText('I understand, turn on Quran Lock'))));
    expect((await find(() => screen.getByText('Too many tries. Please wait 15 minutes and try again.')))).toBeTruthy();

    err = new ApiError(409, 'daily_goal_required', 'Set a Daily Portion in ayahs or pages first');
    await unlockWith('123456');
    await fireEvent((await find(() => screen.getByLabelText('Quran Lock on or off'))), 'valueChange', true);
    await fireEvent.press((await find(() => screen.getByLabelText('I understand, turn on Quran Lock'))));
    expect((await find(() => screen.getByText('Your parent needs to set a Daily Portion first')))).toBeTruthy();
  });

  it('unsupported platform shows "Quran Lock is not available on this phone yet." and no controls', async () => {
    native.isSupported.mockReturnValue(false);
    await renderScreen();
    expect((await find(() => screen.getByText('Quran Lock is not available on this phone yet.')))).toBeTruthy();
    expect(screen.queryByLabelText('Parent PIN')).toBeNull();
    expect(screen.queryByLabelText('Quran Lock on or off')).toBeNull();
    expect(screen.queryByLabelText('Open Usage Access settings')).toBeNull();
    await act(async () => {});
    expect(mockApi).not.toHaveBeenCalled();
  });

  it('holds no English in Arabic, before and after the PIN', async () => {
    useWelcome.setState({ done: true });
    useInterfaceLanguage.setState({ account: 'ar', byLearner: {} });
    try {
      await renderScreen();
      const pin = await find(() => screen.getByLabelText('رمز الوالد'));
      // The apps on the phone keep their own names.
      expect(latinWordsOn(screen.toJSON(), ['PIN'])).toEqual([]);
      await fireEvent.changeText(pin, '123456');
      await fireEvent.press(screen.getByLabelText('غيّر الإعدادات'));
      await find(() => screen.getByRole('switch'));
      expect(latinWordsOn(screen.toJSON(), ['PIN', 'Maps'])).toEqual([]);
    } finally {
      await act(async () => useInterfaceLanguage.setState({ account: null, byLearner: {} }));
    }
  });
});
