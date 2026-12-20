import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Spike from '../../app/quran-lock-spike';
import { config } from '../../src/config';
import { readLog } from '../../src/features/quranLock/child/spike';
import { registerQuranLockTask } from '../../src/features/quranLock/backgroundTask';
import { quranSelfLockNative } from '../../src/native/quranSelfLock';
import { waitFor } from '../../src/test-utils/waitFor';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
}));
jest.mock('../../src/native/quranSelfLock', () => ({
  quranSelfLockNative: {
    state: jest.fn(),
    authorizationStatus: jest.fn(),
    requestAuthorization: jest.fn(),
    giveBackAuthorization: jest.fn(),
    pickApps: jest.fn(),
    pickJariya: jest.fn(),
    configure: jest.fn(),
  },
}));
jest.mock('../../src/features/quranLock/backgroundTask', () => ({ registerQuranLockTask: jest.fn(async () => undefined) }));
const mockCopy = jest.fn(async () => true);
jest.mock('expo-clipboard', () => ({ setStringAsync: (...a: unknown[]) => mockCopy(...(a as [])) }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const router = jest.requireMock('expo-router').router as { replace: jest.Mock };
const native = quranSelfLockNative as unknown as Record<string, jest.Mock>;
const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const renderScreen = async () =>
  await render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <Spike />
    </SafeAreaProvider>,
  );
const setOS = (os: string) => Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
const realOS = Platform.OS;
const press = async (label: string) => {
  await act(async () => {
    fireEvent.press(await screen.findByLabelText(label));
  });
};
const logText = () => screen.getByLabelText('Log').props.children as string;

beforeEach(async () => {
  jest.clearAllMocks();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  await require('@react-native-async-storage/async-storage').clear();
  setOS('ios');
  config.quranLockChildEnabled = true;
  config.quranLockSpikeEnabled = true;
  native.state.mockResolvedValue({ mode: 'child', authorization: 'approved', lockedNow: true });
  native.authorizationStatus.mockResolvedValue('approved');
  native.requestAuthorization.mockResolvedValue('approved');
  native.giveBackAuthorization.mockResolvedValue(true);
  native.pickApps.mockResolvedValue({ apps: 3, categories: 1, websites: 0 });
  native.pickJariya.mockResolvedValue(true);
  native.configure.mockResolvedValue(undefined);
});
afterAll(() => {
  config.quranLockChildEnabled = false;
  config.quranLockSpikeEnabled = false;
  setOS(realOS);
});

describe('hidden Device checks screen', () => {
  it('goes home when only the spike flag is off', async () => {
    config.quranLockSpikeEnabled = false;
    await renderScreen();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/today'));
    expect(screen.queryByLabelText('Block my picks now')).toBeNull();
  });

  it('goes home and shows nothing when the child-lock flag is off', async () => {
    config.quranLockChildEnabled = false;
    await renderScreen();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/today'));
    expect(screen.queryByLabelText('Ask permission as child account')).toBeNull();
    expect(screen.queryByLabelText('Block my picks now')).toBeNull();
  });

  it('goes home on Android even with the flag on', async () => {
    setOS('android');
    await renderScreen();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/today'));
    expect(screen.queryByLabelText('Block my picks now')).toBeNull();
  });

  it('with the flag on stays and does not redirect', async () => {
    await renderScreen();
    expect(await screen.findByLabelText('Block my picks now')).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('asks permission as a child account and logs the raw answer with the status after', async () => {
    native.requestAuthorization.mockResolvedValue('not_child');
    await renderScreen();
    await press('Ask permission as child account');
    expect(native.requestAuthorization).toHaveBeenCalledWith('child');
    expect(logText()).toMatch(/requestAuthorization\(child\): "not_child"/);
    expect(logText()).toMatch(/then: "approved"/);
    expect(logText()).toMatch(/\d{4}-\d{2}-\d{2}T/);
  });

  it('asks permission as an adult account', async () => {
    await renderScreen();
    await press('Ask permission as adult account');
    expect(native.requestAuthorization).toHaveBeenCalledWith('individual');
  });

  it('reads the state', async () => {
    await renderScreen();
    await press('Read state');
    expect(native.state).toHaveBeenCalled();
    expect(logText()).toMatch(/"lockedNow":true/);
  });

  it('opens the picker and shows the counts, and says when it came back empty', async () => {
    await renderScreen();
    await press('Open app picker');
    expect(logText()).toMatch(/"apps":3/);
    native.pickApps.mockResolvedValue({ apps: 0, categories: 0, websites: 0 });
    await press('Open app picker');
    expect(logText()).toMatch(/EMPTY/);
  });

  it('picks Jariya', async () => {
    await renderScreen();
    await press('Pick Jariya');
    expect(native.pickJariya).toHaveBeenCalled();
    expect(logText()).toMatch(/pickJariya: true/);
  });

  it('blocks now, stops, and opens for two minutes, reading the state after each', async () => {
    await renderScreen();
    await press('Block my picks now');
    expect(native.configure).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: true, mode: 'child', openUntilMs: null }));
    await press('Stop blocking');
    expect(native.configure).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false, mode: 'child' }));
    const before = Date.now();
    await press('Open for 2 minutes, then block again');
    const last = native.configure.mock.calls.at(-1)?.[0];
    expect(last.enabled).toBe(true);
    expect(last.openUntilMs - before).toBeGreaterThanOrEqual(119_000);
    expect(last.openUntilMs - before).toBeLessThan(125_000);
    expect(native.state).toHaveBeenCalledTimes(3);
  });

  it('gives the permission back', async () => {
    await renderScreen();
    await press('Give permission back');
    expect(native.giveBackAuthorization).toHaveBeenCalled();
  });

  it('starts the background log', async () => {
    await renderScreen();
    await press('Start background log');
    expect(registerQuranLockTask).toHaveBeenCalled();
  });

  it('writes an error line instead of crashing when a native call throws', async () => {
    native.pickJariya.mockRejectedValue(new Error('boom'));
    await renderScreen();
    await press('Pick Jariya');
    expect(logText()).toMatch(/pickJariya: ERROR .*boom/);
  });

  it('copies the whole log and keeps it on the phone for next time', async () => {
    await renderScreen();
    await press('Read state');
    await press('Copy log');
    expect(mockCopy).toHaveBeenCalledWith(expect.stringContaining('state:'));
    expect((await readLog()).length).toBeGreaterThan(0);
  });
});
