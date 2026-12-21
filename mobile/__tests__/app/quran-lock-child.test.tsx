import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import QuranLock from '../../app/quran-lock';
import { ChildLockScreen } from '../../src/features/quranLock/child/ChildLockScreen';
import { ApiError } from '../../src/api/errors';
import { config } from '../../src/config';
import { copy } from '../../src/copy';
import { quranSelfLockNative } from '../../src/native/quranSelfLock';
import { useChildDevice } from '../../src/state/childDevice';
import { waitFor } from '../../src/test-utils/waitFor';
import { adoptChildLock, syncChildLock } from '../../src/features/quranLock/child/syncChild';

const mockApi = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
}));
jest.mock('../../src/api/client', () => ({
  ...jest.requireActual('../../src/api/client'),
  api: (...a: unknown[]) => mockApi(...a),
}));
jest.mock('../../src/api/supabase', () => ({}));
jest.mock('../../src/native/quranSelfLock', () => ({
  quranSelfLockNative: {
    state: jest.fn(),
    requestAuthorization: jest.fn(),
    giveBackAuthorization: jest.fn(),
    pickApps: jest.fn(),
    pickJariya: jest.fn(),
    clearAll: jest.fn(),
    configure: jest.fn(),
  },
}));
jest.mock('../../src/features/quranLock/child/syncChild', () => ({
  syncChildLock: jest.fn().mockResolvedValue('on'),
  introduceChildPhone: jest.fn().mockResolvedValue(null),
  adoptChildLock: jest.fn().mockResolvedValue('none'),
}));
jest.mock('../../src/features/quranLock/child/bridge', () => ({ setChildLockLearner: jest.fn() }));
jest.mock('../../src/notifications/permission', () => ({ ensureNotificationPermission: jest.fn().mockResolvedValue(true) }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const native = quranSelfLockNative as unknown as Record<string, jest.Mock>;
const sync = syncChildLock as jest.Mock;
const VIEW = {
  enabled: true,
  lockStartTime: '16:00',
  allowlist: [],
  device: { id: 'd1', label: 'iPhone', platform: 'ios' },
  iosStrength: 'soft',
  lastCheckinAt: null,
  stale: false,
  overrideUntil: null,
  emailAlerts: false,
  goalReady: true,
  tamper: [],
};
const STATE = {
  enabled: true,
  startMinutes: 960,
  lockedNow: false,
  doneToday: false,
  unlocksLeft: 0,
  hasJariya: true,
  apps: 3,
  categories: 0,
  websites: 0,
  authorization: 'approved',
  mode: 'child',
  openUntilMs: null,
  lastSyncMs: 1,
  authorizationMember: 'individual',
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
const renderChild = async (props: { firm?: boolean }) =>
  await render(
    <QueryClientProvider client={qc}>
      <SafeAreaProvider initialMetrics={{ frame, insets }}>
        <ChildLockScreen {...props} />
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
const posts = () =>
  mockApi.mock.calls.filter((c) => c[1]?.method === 'POST' && c[0] !== '/v1/child/verify-pin');
const verifies = () => mockApi.mock.calls.filter((c) => c[0] === '/v1/child/verify-pin');
let view: Record<string, unknown>;

async function unlockWith(pin: string) {
  await fireEvent.changeText(await find(() => screen.getByLabelText(copy.quranChildPinLabel)), pin);
  await fireEvent.press(screen.getByLabelText(copy.quranChildUnlock));
}

beforeEach(() => {
  jest.clearAllMocks();
  config.quranLockChildEnabled = true;
  config.quranLockSpikeEnabled = false;
  qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  useChildDevice.setState({ learnerId: 'l2' });
  view = VIEW;
  native.state.mockResolvedValue(STATE);
  native.requestAuthorization.mockResolvedValue('approved');
  mockApi.mockImplementation(async (_p: string, init?: { method?: string }) =>
    init?.method === 'PUT' ? view : init?.method === 'POST' ? { overrideUntil: 'x' } : view,
  );
  sync.mockResolvedValue('on');
});
afterAll(() => {
  config.quranLockChildEnabled = false;
  config.quranLockSpikeEnabled = false;
});

describe('Quran Lock screen on the child iPhone', () => {
  it('is not the Android screen', async () => {
    await renderScreen();
    expect(await find(() => screen.getByText(copy.quranChildIntro))).toBeTruthy();
    expect(screen.queryByText('Permissions')).toBeNull();
  });

  it('a phone that is not set up offers the setup, not the controls', async () => {
    view = { ...VIEW, enabled: false, iosStrength: null };
    native.state.mockResolvedValue({ ...STATE, enabled: false, apps: 0 });
    await renderScreen();
    expect(await find(() => screen.getByLabelText(copy.quranChildSetupTitle))).toBeTruthy();
    expect(screen.queryByLabelText(copy.quranChildTurnOn)).toBeNull();
    await fireEvent.press(screen.getByLabelText(copy.quranChildSetupTitle));
    expect(await find(() => screen.getByLabelText(copy.quranChildPinLabel))).toBeTruthy();
  });

  it('introduces the phone to the server when the screen opens, before any setup', async () => {
    await renderScreen();
    await waitFor(() => expect(adoptChildLock).toHaveBeenCalledWith('l2', expect.any(Object)));
  });

  it('is read-only until the server accepts the PIN, and unlocking changes no setting', async () => {
    await renderScreen();
    expect(await find(() => screen.getByText(copy.quranChildReadOnly))).toBeTruthy();
    expect(screen.getByText(copy.quranChildStatusOn({ strength: copy.quranLockStrengthSoft }))).toBeTruthy();
    expect(screen.queryByLabelText(copy.quranChildTurnOff)).toBeNull();
    await unlockWith('123456');
    expect(await find(() => screen.getByLabelText(copy.quranChildTurnOff))).toBeTruthy();
    expect(verifies()).toHaveLength(1);
    expect(verifies()[0][1]).toEqual({ method: 'POST', body: { parentPin: '123456' } });
    expect(puts()).toHaveLength(0);
  });

  it.each([
    ['wrong_pin', 401, copy.quranChildWrongPin],
    ['locked', 429, copy.quranChildPinLocked],
    ['parent_pin_required', 409, copy.quranLockPinNeeded],
  ])('a PIN the server refuses (%s) keeps the controls shut and says why: no Change apps, no picker', async (code, status, words) => {
    mockApi.mockImplementation(async (p: string, init?: { method?: string }) => {
      if (p === '/v1/child/verify-pin') throw new ApiError(status, code);
      return init?.method === 'PUT' ? view : view;
    });
    await renderScreen();
    await unlockWith('000000');
    await waitFor(() => expect(verifies()).toHaveLength(1));
    expect(await find(() => screen.getByText(copy.quranChildReadOnly))).toBeTruthy();
    expect(screen.queryByLabelText(copy.quranChildChangeApps)).toBeNull();
    expect(screen.queryByLabelText(copy.quranChildTurnOff)).toBeNull();
    expect(screen.getByRole('alert').props.children).toBe(words);
    expect(native.pickApps).not.toHaveBeenCalled();
  });

  it('Change apps opens the picker only after the server accepted the Parent PIN', async () => {
    native.pickApps.mockResolvedValue({ apps: 2, categories: 0, websites: 0 });
    await renderScreen();
    expect(screen.queryByLabelText(copy.quranChildChangeApps)).toBeNull();
    await unlockWith('246810');
    await fireEvent.press(await find(() => screen.getByLabelText(copy.quranChildChangeApps)));
    await waitFor(() => expect(native.pickApps).toHaveBeenCalledTimes(1));
  });

  it('shows the screen as busy while the server checks the PIN', async () => {
    let release!: () => void;
    mockApi.mockImplementation(async (p: string) => {
      if (p === '/v1/child/verify-pin') await new Promise<void>((r) => (release = r));
      return view;
    });
    await renderScreen();
    await unlockWith('246810');
    await waitFor(() => expect(screen.getByLabelText(copy.quranChildUnlock).props.accessibilityState.disabled).toBe(true));
    expect(screen.queryByLabelText(copy.quranChildTurnOff)).toBeNull();
    await act(async () => release());
    expect(await find(() => screen.getByLabelText(copy.quranChildTurnOff))).toBeTruthy();
  });

  it('turn off sends {enabled:false, parentPin} then syncs', async () => {
    await renderScreen();
    await unlockWith('123456');
    await fireEvent.press(await find(() => screen.getByLabelText(copy.quranChildTurnOff)));
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(puts()[0][0]).toBe('/v1/learners/l2/quran-lock');
    expect(puts()[0][1].body).toEqual({ enabled: false, parentPin: '123456' });
    await waitFor(() => expect(sync).toHaveBeenCalledWith('l2', expect.any(Object)));
  });

  it('a wrong PIN puts the controls back to read-only', async () => {
    await renderScreen();
    await unlockWith('123456');
    mockApi.mockImplementation(async (_p: string, init?: { method?: string }) => {
      if (init?.method === 'PUT') throw new ApiError(403, 'wrong_pin');
      return view;
    });
    await fireEvent.press(await find(() => screen.getByLabelText(copy.quranChildTurnOff)));
    expect(await find(() => screen.getByText(copy.quranChildReadOnly))).toBeTruthy();
    expect(screen.queryByLabelText(copy.quranChildTurnOff)).toBeNull();
    expect(screen.getByText(copy.quranChildWrongPin)).toBeTruthy();
    expect(screen.queryByText(copy.quranLockPinNeeded)).toBeNull();
  });

  it('opens apps for 30 minutes with the PIN, then syncs', async () => {
    await renderScreen();
    await unlockWith('123456');
    await fireEvent.press(await find(() => screen.getByLabelText(copy.quranLockParentOverride30)));
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(posts()[0][0]).toBe('/v1/learners/l2/quran-lock/override');
    expect(posts()[0][1].body).toEqual({ minutes: 30, parentPin: '123456' });
    await waitFor(() => expect(sync).toHaveBeenCalled());
  });

  it('shows the permission-removed banner and asks again for the same permission', async () => {
    native.state.mockResolvedValue({ ...STATE, authorization: 'denied', authorizationMember: 'child' });
    await renderScreen();
    expect(await find(() => screen.getByText(copy.quranChildRevokedTitle))).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(copy.quranChildRestore));
    await waitFor(() => expect(native.requestAuthorization).toHaveBeenCalledWith('child'));
    await waitFor(() => expect(sync).toHaveBeenCalled());
  });

  it('hides the Device checks button unless the spike flag is on', async () => {
    await renderScreen();
    await find(() => screen.getByText(copy.quranChildReadOnly));
    expect(screen.queryByLabelText('Device checks')).toBeNull();
  });

  it('keeps the Device checks button away from a child while the PIN has not been accepted', async () => {
    config.quranLockSpikeEnabled = true;
    await renderScreen();
    await find(() => screen.getByText(copy.quranChildReadOnly));
    expect(screen.queryByLabelText('Device checks')).toBeNull();
  });

  it('has a small Device checks button for testers that opens the hidden screen, once the Parent PIN is accepted', async () => {
    config.quranLockSpikeEnabled = true;
    await renderScreen();
    await unlockWith('123456');
    await fireEvent.press(await find(() => screen.getByLabelText('Device checks')));
    expect(jest.requireMock('expo-router').router.push).toHaveBeenCalledWith('/quran-lock-spike');
  });

  it('never offers an early unlock', async () => {
    await renderScreen();
    await unlockWith('123456');
    await find(() => screen.getByLabelText(copy.quranChildTurnOff));
    expect(screen.queryByText(/early/i)).toBeNull();
    expect(screen.queryByLabelText(/early/i)).toBeNull();
  });
});

describe('Strength on the child iPhone', () => {
  it('says Firm, with its hint, when the phone holds a Firm lock', async () => {
    view = { ...VIEW, iosStrength: 'firm' };
    native.state.mockResolvedValue({ ...STATE, authorizationMember: 'child' });
    await renderScreen();
    expect(await find(() => screen.getByText(copy.quranChildStatusOn({ strength: copy.quranLockStrengthFirm })))).toBeTruthy();
    expect(screen.getByText(copy.quranLockStrengthFirmHint)).toBeTruthy();
  });

  it('says Soft, with its hint, for a Soft lock', async () => {
    await renderScreen();
    expect(await find(() => screen.getByText(copy.quranChildStatusOn({ strength: copy.quranLockStrengthSoft })))).toBeTruthy();
    expect(screen.getByText(copy.quranLockStrengthSoftHint)).toBeTruthy();
  });
});

describe('Setup on the child iPhone', () => {
  async function toPermission(props: { firm?: boolean }) {
    view = { ...VIEW, enabled: false, iosStrength: null };
    native.state.mockResolvedValue({ ...STATE, enabled: false, apps: 0 });
    await renderChild(props);
    await fireEvent.press(await find(() => screen.getByLabelText(copy.quranChildSetupTitle)));
    await fireEvent.changeText(await find(() => screen.getByLabelText(copy.quranChildPinLabel)), '246810');
    await fireEvent.press(screen.getByLabelText(copy.quranSelfLockNext));
    await fireEvent.press(await find(() => screen.getByLabelText(copy.quranChildAgree)));
  }

  it.each([
    ['wrong_pin', 401, copy.quranChildWrongPin],
    ['locked', 429, copy.quranChildPinLocked],
    ['parent_pin_required', 409, copy.quranLockPinNeeded],
  ])('a PIN the server refuses (%s) stops set-up at the first step and says why', async (code, status, words) => {
    mockApi.mockImplementation(async (p: string) => {
      if (p === '/v1/child/verify-pin') throw new ApiError(status, code);
      return view;
    });
    view = { ...VIEW, enabled: false, iosStrength: null };
    native.state.mockResolvedValue({ ...STATE, enabled: false, apps: 0 });
    await renderChild({});
    await fireEvent.press(await find(() => screen.getByLabelText(copy.quranChildSetupTitle)));
    await fireEvent.changeText(await find(() => screen.getByLabelText(copy.quranChildPinLabel)), '135790');
    await fireEvent.press(screen.getByLabelText(copy.quranSelfLockNext));
    expect(await find(() => screen.getByText(words))).toBeTruthy();
    expect(screen.getByLabelText(copy.quranChildPinLabel)).toBeTruthy();
    expect(screen.queryByLabelText(copy.quranChildAgree)).toBeNull();
    expect(native.requestAuthorization).not.toHaveBeenCalled();
  });

  it('Firm switched off (the shipped default): asks the owner permission and offers no Soft choice', async () => {
    await toPermission({});
    await fireEvent.press(await find(() => screen.getByLabelText(copy.quranChildPermissionTitle)));
    await waitFor(() => expect(native.requestAuthorization).toHaveBeenCalledWith('individual'));
    expect(await find(() => screen.getByLabelText(copy.quranChildPickApps))).toBeTruthy();
    expect(screen.queryByLabelText(copy.quranChildUseSoft)).toBeNull();
  });

  it('Firm on, not a child account: explains in plain words and offers the Soft lock', async () => {
    native.requestAuthorization.mockResolvedValueOnce('not_child');
    await toPermission({ firm: true });
    await fireEvent.press(await find(() => screen.getByLabelText(copy.quranChildPermissionTitle)));
    expect(native.requestAuthorization).toHaveBeenCalledWith('child');
    expect(await find(() => screen.getByText(copy.quranChildNotChildTitle))).toBeTruthy();
    expect(screen.getByText(copy.quranChildNotChildBody)).toBeTruthy();
    expect(puts()).toHaveLength(0);
    native.requestAuthorization.mockResolvedValueOnce('approved');
    await fireEvent.press(screen.getByLabelText(copy.quranChildUseSoft));
    await waitFor(() => expect(native.requestAuthorization).toHaveBeenLastCalledWith('individual'));
    expect(await find(() => screen.getByLabelText(copy.quranChildPickApps))).toBeTruthy();
    expect(screen.queryByLabelText(copy.quranChildUseSoft)).toBeNull();
  });

  it.each([
    ['cancelled', copy.quranChildDenied],
    ['conflict', copy.quranChildConflict],
  ])('Firm on, %s: says why and offers the Soft lock', async (answer, words) => {
    native.requestAuthorization.mockResolvedValueOnce(answer);
    await toPermission({ firm: true });
    await fireEvent.press(await find(() => screen.getByLabelText(copy.quranChildPermissionTitle)));
    expect(await find(() => screen.getByText(words))).toBeTruthy();
    expect(screen.getByLabelText(copy.quranChildUseSoft)).toBeTruthy();
  });

  it('Firm on and approved: goes straight on, with no Soft offer', async () => {
    await toPermission({ firm: true });
    await fireEvent.press(await find(() => screen.getByLabelText(copy.quranChildPermissionTitle)));
    expect(await find(() => screen.getByLabelText(copy.quranChildPickApps))).toBeTruthy();
    expect(native.requestAuthorization).toHaveBeenCalledWith('child');
  });
});

describe('Quran Lock screen on the child iPhone: keeping the Parent PIN gate shut', () => {
  let handlers: ((s: string) => void)[];
  beforeEach(() => {
    handlers = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, h: (s: string) => void) => {
      handlers.push(h);
      return { remove: jest.fn() };
    }) as never);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });
  const tell = (state: string) => act(async () => handlers.forEach((h) => h(state)));

  it.each(['background', 'inactive'])('puts the controls back to read-only when the app goes to %s', async (state) => {
    await renderScreen();
    await unlockWith('123456');
    expect(await find(() => screen.getByLabelText(copy.quranChildTurnOff))).toBeTruthy();
    await tell(state);
    expect(await find(() => screen.getByText(copy.quranChildReadOnly))).toBeTruthy();
    expect(screen.queryByLabelText(copy.quranChildTurnOff)).toBeNull();
    // The PIN is gone from the field too: it is not waiting to be reused.
    expect(screen.getByLabelText(copy.quranChildPinLabel).props.value).toBe('');
  });

  it('keeps the controls open when the app only comes back to the front', async () => {
    await renderScreen();
    await unlockWith('123456');
    await find(() => screen.getByLabelText(copy.quranChildTurnOff));
    await tell('active');
    expect(screen.getByLabelText(copy.quranChildTurnOff)).toBeTruthy();
  });

  it('puts the controls back to read-only after two minutes with nothing changed', async () => {
    jest.useFakeTimers();
    await renderScreen();
    await unlockWith('123456');
    await find(() => screen.getByLabelText(copy.quranChildTurnOff));
    await act(async () => { await jest.advanceTimersByTimeAsync(119_000); });
    expect(screen.getByLabelText(copy.quranChildTurnOff)).toBeTruthy();
    await act(async () => { await jest.advanceTimersByTimeAsync(2_000); });
    expect(screen.queryByLabelText(copy.quranChildTurnOff)).toBeNull();
    expect(screen.getByText(copy.quranChildReadOnly)).toBeTruthy();
  });

  it('a change made while open starts the two minutes again', async () => {
    jest.useFakeTimers();
    await renderScreen();
    await unlockWith('123456');
    await fireEvent.press(await find(() => screen.getByLabelText(copy.quranLockParentOverride30)));
    await act(async () => { await jest.advanceTimersByTimeAsync(100_000); });
    await fireEvent.press(screen.getByLabelText(copy.quranLockParentOverride60));
    await act(async () => { await jest.advanceTimersByTimeAsync(100_000); });
    expect(screen.getByLabelText(copy.quranLockParentOverride30)).toBeTruthy();
    await act(async () => { await jest.advanceTimersByTimeAsync(30_000); });
    expect(screen.queryByLabelText(copy.quranLockParentOverride30)).toBeNull();
  });
});

describe('Quran Lock screen on the child iPhone: nothing chosen in the picker', () => {
  it('Change apps with nothing chosen says so and does not sync', async () => {
    native.pickApps.mockResolvedValue({ apps: 0, categories: 0, websites: 0 });
    await renderScreen();
    await unlockWith('246810');
    await fireEvent.press(await find(() => screen.getByLabelText(copy.quranChildChangeApps)));
    expect((await find(() => screen.getByRole('alert'))).props.children).toBe(copy.quranChildNoAppsChosen);
    expect(sync).not.toHaveBeenCalled();
  });

  it('Change apps syncs when only a category was chosen', async () => {
    native.pickApps.mockResolvedValue({ apps: 0, categories: 1, websites: 0 });
    await renderScreen();
    await unlockWith('246810');
    await fireEvent.press(await find(() => screen.getByLabelText(copy.quranChildChangeApps)));
    await waitFor(() => expect(sync).toHaveBeenCalled());
  });

  it('Change apps cancelled does nothing', async () => {
    native.pickApps.mockResolvedValue(null);
    await renderScreen();
    await unlockWith('246810');
    await fireEvent.press(await find(() => screen.getByLabelText(copy.quranChildChangeApps)));
    await waitFor(() => expect(native.pickApps).toHaveBeenCalled());
    expect(sync).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('Quran Lock screen on the child iPhone: set-up left half-way', () => {
  it('offers the set-up again when apps were picked but the server never got the lock', async () => {
    view = { ...VIEW, enabled: false, iosStrength: null };
    native.state.mockResolvedValue({ ...STATE, enabled: false, apps: 3 });
    await renderScreen();
    expect(await find(() => screen.getByLabelText(copy.quranChildSetupTitle))).toBeTruthy();
    expect(screen.queryByLabelText(copy.quranChildTurnOn)).toBeNull();
  });

  it('keeps the read-only view for a lock that is off on purpose (strength is known)', async () => {
    view = { ...VIEW, enabled: false, iosStrength: 'soft' };
    native.state.mockResolvedValue({ ...STATE, enabled: false, apps: 3 });
    await renderScreen();
    expect(await find(() => screen.getByText(copy.quranChildReadOnly))).toBeTruthy();
    expect(screen.queryByLabelText(copy.quranChildSetupTitle)).toBeNull();
  });

  it('turns setup_on_device_required into a plain line, not the server text', async () => {
    view = { ...VIEW, enabled: false };
    await renderScreen();
    await unlockWith('123456');
    mockApi.mockImplementation(async (_p: string, init?: { method?: string }) => {
      if (init?.method === 'PUT') throw new ApiError(409, 'setup_on_device_required', 'Set up on the device first (raw)');
      return view;
    });
    await fireEvent.press(await find(() => screen.getByLabelText(copy.quranChildTurnOn)));
    await fireEvent.press(await find(() => screen.getByLabelText(copy.quranChildAgree)));
    expect((await find(() => screen.getByRole('alert'))).props.children).toBe(copy.quranChildSetupOnPhone);
    expect(screen.queryByText(/raw/)).toBeNull();
  });

  it('never shows raw server text for an error it does not know', async () => {
    await renderScreen();
    await unlockWith('123456');
    mockApi.mockImplementation(async (_p: string, init?: { method?: string }) => {
      if (init?.method === 'PUT') throw new ApiError(500, 'boom', 'Internal Server Error (raw)');
      return view;
    });
    await fireEvent.press(await find(() => screen.getByLabelText(copy.quranChildTurnOff)));
    expect((await find(() => screen.getByRole('alert'))).props.children).toBe(copy.quranLockGeneric);
  });
});

describe('Quran Lock screen on the child iPhone: loading and failing to load', () => {
  it('says Loading while the lock is on its way', async () => {
    mockApi.mockImplementation(() => new Promise(() => undefined));
    await renderScreen();
    expect(await find(() => screen.getByText(copy.readLoading))).toBeTruthy();
  });

  it('shows plain words and a Try again button when the lock cannot be read, and Try again reads it again', async () => {
    mockApi.mockImplementation(async () => { throw new ApiError(500, 'boom', 'Internal Server Error (raw)'); });
    await renderScreen();
    expect(await find(() => screen.getByText(copy.quranLockGeneric))).toBeTruthy();
    expect(screen.queryByText(/raw/)).toBeNull();
    mockApi.mockImplementation(async () => view);
    await fireEvent.press(screen.getByLabelText(copy.retry));
    expect(await find(() => screen.getByText(copy.quranChildReadOnly))).toBeTruthy();
    expect(screen.queryByLabelText(copy.retry)).toBeNull();
  });
});
