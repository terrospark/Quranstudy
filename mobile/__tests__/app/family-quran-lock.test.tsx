import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { readFileSync } from 'fs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ParentQuranLock from '../../app/family/quran-lock';
import { ApiError } from '../../src/api/client';
import { copy } from '../../src/copy';
import { waitFor } from '../../src/test-utils/waitFor';

const mockApi = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: () => ({ id: 'l2' }),
}));
jest.mock('../../src/api/client', () => ({
  ...jest.requireActual('../../src/api/client'),
  api: (...a: unknown[]) => mockApi(...a),
}));
jest.mock('../../src/api/supabase', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const VIEW = {
  enabled: false,
  lockStartTime: '16:00',
  allowlist: [{ package: 'com.example.maps', label: 'Maps' }],
  device: null as { id: string; label: string; platform: 'android' | 'ios' } | null,
  iosStrength: null as 'firm' | 'soft' | null,
  lastCheckinAt: null as string | null,
  stale: false,
  overrideUntil: null as string | null,
  emailAlerts: false,
  requireAdhkar: false,
  goalReady: true,
  tamper: [] as { id: string; type: string; at: string }[],
};
const DEVICES = [
  { id: 'd1', label: "Yusuf's tablet", createdAt: '2026-11-01T00:00:00Z', lastSeenAt: null },
  { id: 'd2', label: 'Old phone', createdAt: '2026-10-01T00:00:00Z', lastSeenAt: null },
];

let view: typeof VIEW;
let pinSet: boolean;
let qc: QueryClient;
const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const renderScreen = async () =>
  await render(
    <QueryClientProvider client={qc}>
      <SafeAreaProvider initialMetrics={{ frame, insets }}>
        <ParentQuranLock />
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

const calls = (method: string) => mockApi.mock.calls.filter((c) => c[1]?.method === method);
const puts = () => calls('PUT');

beforeEach(() => {
  jest.clearAllMocks();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  view = { ...VIEW };
  pinSet = false;
  mockApi.mockImplementation(async (path: string, init?: { method?: string }) => {
    if (path === '/v1/me/parent-pin') return { set: pinSet };
    if (path.endsWith('/devices')) return { devices: DEVICES };
    if (path === '/v1/me') return { learners: [{ id: 'l2', kind: 'child', nickname: 'Yusuf' }] };
    if (path.endsWith('/override')) {
      return init?.method === 'DELETE' ? { overrideUntil: null } : { overrideUntil: '2030-01-01T10:00:00Z' };
    }
    if (init?.method === 'PUT') return { ...view, enabled: true };
    return view;
  });
});

afterEach(() => qc.clear());

describe('Parent Quran Lock screen', () => {
  it('shows stale notice when stale', async () => {
    view = { ...view, enabled: true, stale: true, device: { ...DEVICES[0], platform: 'android' as const }, lastCheckinAt: '2026-11-20T09:00:00Z' };
    await renderScreen();
    expect(await find(() => screen.getByText("Jariya has not heard from this phone for over a day, so the lock is off for now."))).toBeTruthy();
    expect(screen.getByText('Quran Lock is on')).toBeTruthy();
    expect(screen.getByText(/Yusuf's tablet/)).toBeTruthy();
  });

  it('does not show the stale notice for a fresh lock', async () => {
    view = { ...view, enabled: true, device: { ...DEVICES[0], platform: 'android' as const }, lastCheckinAt: '2026-11-23T09:00:00Z' };
    await renderScreen();
    await find(() => screen.getByText('Quran Lock is on'));
    expect(screen.queryByText("Jariya has not heard from this phone for over a day, so the lock is off for now.")).toBeNull();
  });

  it('enable requires picking a device and sends acknowledgedPolicy', async () => {
    await renderScreen();
    const turnOn = await find(() => screen.getByLabelText('Turn on Quran Lock'));
    expect(turnOn.props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByLabelText("Use Yusuf's tablet"));
    await fireEvent.press(screen.getByLabelText('Turn on Quran Lock'));
    // The disclosure comes first; nothing is sent yet.
    expect(await find(() => screen.getByText('Before you turn this on'))).toBeTruthy();
    expect(puts()).toHaveLength(0);
    await fireEvent.press(screen.getByLabelText('I understand, turn on Quran Lock'));
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(puts()[0][0]).toBe('/v1/learners/l2/quran-lock');
    expect(puts()[0][1].body).toEqual({ enabled: true, deviceId: 'd1', acknowledgedPolicy: true });
  });

  it('shows the parent-voiced disclosure before enabling', async () => {
    await renderScreen();
    await fireEvent.press(await find(() => screen.getByLabelText("Use Yusuf's tablet")));
    await fireEvent.press(screen.getByLabelText('Turn on Quran Lock'));
    await find(() => screen.getByText('Before you turn this on'));
    expect(screen.getByText(/Quran Lock blocks other apps on your child's phone/)).toBeTruthy();
    expect(screen.getByText(/Usage Access lets your child's phone see which app is open/)).toBeTruthy();
    expect(screen.getByText(/Both permissions are turned on from your child's phone/)).toBeTruthy();
    expect(screen.getByText(/Jariya can tell you if these permissions are turned off/)).toBeTruthy();
    expect(screen.getByText(/Phone, calls and Settings/)).toBeTruthy();
    expect(screen.getByText(/has not checked in with Jariya for a day, Quran Lock turns itself off/)).toBeTruthy();
    expect(screen.getByText(/You can also turn it off at any time/)).toBeTruthy();
    expect(screen.queryByText(/your parent/i)).toBeNull();
    expect(screen.queryByText(/this phone/i)).toBeNull();
  });

  it('says the lock will move when another phone is already set', async () => {
    view = { ...view, device: { ...DEVICES[1], platform: 'android' as const } };
    await renderScreen();
    await find(() => screen.getByLabelText('Turn on Quran Lock'));
    // The current phone is pre-chosen, so there is nothing to move yet.
    expect(screen.queryByText('Quran Lock will move to this phone')).toBeNull();
    await fireEvent.press(screen.getByLabelText("Use Yusuf's tablet"));
    expect(screen.getByText('Quran Lock will move to this phone')).toBeTruthy();
  });

  it('override buttons send 30/60/120', async () => {
    view = { ...view, enabled: true, device: { ...DEVICES[0], platform: 'android' as const } };
    await renderScreen();
    for (const [label, minutes] of [
      ['Open for 30 minutes', 30],
      ['Open for 1 hour', 60],
      ['Open for 2 hours', 120],
    ] as const) {
      await fireEvent.press(await find(() => screen.getByLabelText(label)));
      await waitFor(() => expect(calls('POST').some((c) => c[1].body.minutes === minutes)).toBe(true));
    }
    const posts = calls('POST');
    expect(posts.map((c) => c[1].body)).toEqual([{ minutes: 30 }, { minutes: 60 }, { minutes: 120 }]);
    expect(posts[0][0]).toBe('/v1/learners/l2/quran-lock/override');
    expect(screen.queryByLabelText('Open for 4 hours')).toBeNull();
  });

  it('shows when the unlock ends and "Lock again" ends it', async () => {
    view = { ...view, enabled: true, device: { ...DEVICES[0], platform: 'android' as const }, overrideUntil: '2999-01-01T10:00:00Z' };
    await renderScreen();
    expect(await find(() => screen.getByText(/^Apps open until /))).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Lock again'));
    await waitFor(() => expect(calls('DELETE')).toHaveLength(1));
    expect(calls('DELETE')[0][0]).toBe('/v1/learners/l2/quran-lock/override');
  });

  it('tamper types render plain wording, newest first, capped at 10', async () => {
    view = {
      ...view,
      enabled: true,
      device: { ...DEVICES[0], platform: 'android' as const },
      tamper: [
        { id: 't1', type: 'usage_access_revoked', at: '2026-11-20T08:00:00Z' },
        { id: 't3', type: 'service_stopped', at: '2026-11-22T08:00:00Z' },
        { id: 't2', type: 'overlay_revoked', at: '2026-11-21T08:00:00Z' },
      ],
    };
    await renderScreen();
    await find(() => screen.getByText('Quran Lock stopped running', { exact: false }));
    const texts = screen
      .getAllByText(/was turned off|stopped running/)
      .map((n) => String(n.props.children).split(' · ')[0]);
    expect(texts).toEqual([
      'Quran Lock stopped running',
      'Display over other apps was turned off',
      'Usage Access was turned off',
    ]);
  });

  it('lists at most 10 tamper events', async () => {
    view = {
      ...view,
      tamper: Array.from({ length: 14 }, (_, i) => ({
        id: `t${i}`,
        type: 'service_stopped',
        at: `2026-11-${String(i + 1).padStart(2, '0')}T08:00:00Z`,
      })),
    };
    await renderScreen();
    await find(() => screen.getAllByText(/Quran Lock stopped running/));
    expect(screen.getAllByText(/Quran Lock stopped running/)).toHaveLength(10);
  });

  it('goalReady false disables enabling and points to the daily goal', async () => {
    view = { ...view, goalReady: false };
    await renderScreen();
    expect(await find(() => screen.getByText('Set a Daily Portion first'))).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Use Yusuf's tablet"));
    expect(screen.getByLabelText('Turn on Quran Lock').props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByLabelText('Set a Daily Portion'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/family/daily-goal', params: { id: 'l2' } });
  });

  it('removing an allowlist app sends allowlistRemove only, and apps cannot be added here', async () => {
    await renderScreen();
    await fireEvent.press(await find(() => screen.getByLabelText('Remove Maps')));
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(puts()[0][1].body).toEqual({ allowlistRemove: ['com.example.maps'] });
    expect(screen.getByText("To add apps, open Quran Lock on your child's phone.")).toBeTruthy();
    expect(screen.queryByLabelText('Add an app')).toBeNull();
  });

  it('email alerts toggle is off by default and sends emailAlerts only', async () => {
    await renderScreen();
    const sw = await find(() => screen.getByLabelText('Email alerts'));
    expect(sw.props.value).toBe(false);
    expect(
      screen.getByText('Email me if Quran Lock is switched off or stops running (at most once a day)'),
    ).toBeTruthy();
    await fireEvent(sw, 'valueChange', true);
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(puts()[0][1].body).toEqual({ emailAlerts: true });
  });

  it('Adhkar counts too is off by default, says what it does, and sends requireAdhkar only', async () => {
    await renderScreen();
    const sw = await find(() => screen.getByLabelText('Adhkar counts too'));
    expect(sw.props.value).toBe(false);
    expect(screen.getByText('The apps open once the Daily Portion and the morning or evening adhkar are done.')).toBeTruthy();
    await fireEvent(sw, 'valueChange', true);
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(puts()[0][1].body).toEqual({ requireAdhkar: true });
  });

  it('Adhkar counts too turns off with requireAdhkar false', async () => {
    view = { ...view, requireAdhkar: true };
    await renderScreen();
    const sw = await find(() => screen.getByLabelText('Adhkar counts too'));
    expect(sw.props.value).toBe(true);
    await fireEvent(sw, 'valueChange', false);
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(puts()[0][1].body).toEqual({ requireAdhkar: false });
  });

  it('turning off sends enabled:false only, with no disclosure', async () => {
    view = { ...view, enabled: true, device: { ...DEVICES[0], platform: 'android' as const } };
    await renderScreen();
    await fireEvent.press(await find(() => screen.getByLabelText('Turn off Quran Lock')));
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(puts()[0][1].body).toEqual({ enabled: false });
    expect(screen.queryByText('Before you turn this on')).toBeNull();
  });

  it('saves a new Lock Start Time on its own', async () => {
    await renderScreen();
    await fireEvent.changeText(await find(() => screen.getByLabelText('Lock Start Time')), '17:30');
    await fireEvent.press(screen.getByLabelText('Save start time'));
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(puts()[0][1].body).toEqual({ lockStartTime: '17:30' });
    await fireEvent.changeText(screen.getByLabelText('Lock Start Time'), '25:00');
    expect(screen.getByLabelText('Save start time').props.accessibilityState.disabled).toBe(true);
  });

  it('a failed change shows the mapped error calmly', async () => {
    mockApi.mockImplementation(async (path: string, init?: { method?: string }) => {
      if (path.endsWith('/devices')) return { devices: DEVICES };
      if (init?.method === 'PUT') throw new ApiError(409, 'parent_pin_required', 'Set a parent PIN first');
      return view;
    });
    await renderScreen();
    await fireEvent.press(await find(() => screen.getByLabelText("Use Yusuf's tablet")));
    await fireEvent.press(screen.getByLabelText('Turn on Quran Lock'));
    await fireEvent.press(await find(() => screen.getByLabelText('I understand, turn on Quran Lock')));
    const alert = await find(() => screen.getByRole('alert'));
    expect(alert.props.children).toBe(
      "Set a Parent PIN first.",
    );
    await fireEvent.press(screen.getByLabelText("Set Parent PIN"));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/family/devices', params: { id: 'l2' } });
    // The disclosure is dismissed so the message is not buried.
    expect(screen.queryByText('Before you turn this on')).toBeNull();
  });

  it('takes its words from the catalog', async () => {
    view = { ...view, enabled: false };
    await renderScreen();
    expect(await find(() => screen.getByText(copy.quranLockParentOff))).toBeTruthy();
    view = { ...view, enabled: true, device: { ...DEVICES[0], platform: 'android' as const } };
    qc.clear();
    await renderScreen();
    expect(await find(() => screen.getAllByLabelText(copy.quranLockParentOverride30)[0])).toBeTruthy();
    expect(screen.getAllByLabelText(copy.quranLockParentOverride60).length).toBeGreaterThan(0);
    expect(screen.getAllByLabelText(copy.quranLockParentOverride120).length).toBeGreaterThan(0);
  });

  it('has no screen words typed into the file', () => {
    const src = readFileSync(require.resolve('../../app/family/quran-lock.tsx'), 'utf8');
    for (const text of ['Open for 30 minutes', 'Turn on Quran Lock', 'Save start time', 'No apps added yet.']) {
      expect(src).not.toContain(text);
    }
  });

  describe('on an iPhone', () => {
    const IPHONE = { id: 'd1', label: "Yusuf's iPhone", platform: 'ios' as const };

    it('says it is locking an iPhone with the strength, and sends the apps note instead of the apps card', async () => {
      view = { ...view, enabled: true, device: IPHONE, iosStrength: 'soft', lastCheckinAt: '2026-11-23T09:00:00Z' };
      await renderScreen();
      expect(
        await find(() => screen.getByText(copy.quranLockParentLockingIphone({ device: IPHONE.label, strength: copy.quranLockStrengthSoft }))),
      ).toBeTruthy();
      expect(screen.getByText(copy.quranLockStrengthSoftHint)).toBeTruthy();
      expect(await find(() => screen.getByText(copy.quranLockParentAppsOnPhone({ name: 'Yusuf' })))).toBeTruthy();
      expect(screen.queryByText(copy.quranLockParentAppsTitle)).toBeNull();
      expect(screen.getAllByLabelText(copy.quranLockParentOverride30).length).toBeGreaterThan(0);
    });

    it('shows the Firm hint for a Firm lock', async () => {
      view = { ...view, enabled: true, device: IPHONE, iosStrength: 'firm' };
      await renderScreen();
      expect(await find(() => screen.getByText(copy.quranLockStrengthFirmHint))).toBeTruthy();
    });

    it('keeps the apps card for an Android phone', async () => {
      view = { ...view, enabled: true, device: { ...DEVICES[0], platform: 'android' } };
      await renderScreen();
      expect(await find(() => screen.getByText(copy.quranLockParentAppsTitle))).toBeTruthy();
      expect(screen.queryByText(copy.quranLockParentAppsOnPhone({ name: 'Yusuf' }))).toBeNull();
    });

    it('asks for setup on the iPhone first and offers no turn-on', async () => {
      view = { ...view, device: IPHONE, iosStrength: null };
      await renderScreen();
      expect(await find(() => screen.getByText(copy.quranLockParentSetupOnPhoneTitle({ name: 'Yusuf' })))).toBeTruthy();
      for (const step of copy.quranLockParentSetupOnPhoneSteps) expect(await find(() => screen.getByText(step))).toBeTruthy();
      expect(screen.queryByLabelText(copy.quranLockParentTurnOn)).toBeNull();
    });

    it('enabled for an iPhone that is not set up yet shows the setup card, not "on", and keeps Turn off', async () => {
      view = { ...view, enabled: true, device: IPHONE, iosStrength: null };
      await renderScreen();
      expect(await find(() => screen.getByText(copy.quranLockParentSetupOnPhoneTitle({ name: 'Yusuf' })))).toBeTruthy();
      expect(screen.getByText(copy.quranLockParentOff)).toBeTruthy();
      expect(screen.queryByText(copy.quranLockParentOn)).toBeNull();
      expect(screen.queryByText(copy.quranLockParentUnlockTitle)).toBeNull();
      expect(screen.getByLabelText(copy.quranLockParentTurnOff)).toBeTruthy();
    });

    it('turns on normally once the iPhone has chosen a strength, without sending one', async () => {
      view = { ...view, device: IPHONE, iosStrength: 'soft' };
      await renderScreen();
      await fireEvent.press(await find(() => screen.getByLabelText(copy.quranLockParentTurnOn)));
      await fireEvent.press(await find(() => screen.getByLabelText(copy.quranLockConfirm)));
      await waitFor(() => expect(puts()).toHaveLength(1));
      expect(puts()[0][1].body).toEqual({ enabled: true, deviceId: 'd1', acknowledgedPolicy: true });
    });

    it('explains a setup_on_device_required answer', async () => {
      mockApi.mockImplementation(async (path: string, init?: { method?: string }) => {
        if (path.endsWith('/devices')) return { devices: DEVICES };
        if (init?.method === 'PUT') throw new ApiError(409, 'setup_on_device_required', 'raw server text');
        return { ...view, device: null };
      });
      await renderScreen();
      await fireEvent.press(await find(() => screen.getByLabelText(copy.quranLockParentUse({ label: "Yusuf's tablet" }))));
      await fireEvent.press(screen.getByLabelText(copy.quranLockParentTurnOn));
      await fireEvent.press(await find(() => screen.getByLabelText(copy.quranLockConfirm)));
      expect(await find(() => screen.getByText(copy.quranLockSetupOnDevice))).toBeTruthy();
    });

    it('lists a removed Screen Time permission among the recent changes', async () => {
      view = { ...view, enabled: true, device: IPHONE, iosStrength: 'soft', tamper: [{ id: 't1', type: 'screen_time_revoked', at: '2026-11-23T09:00:00Z' }] };
      await renderScreen();
      expect(await find(() => screen.getByText(new RegExp(copy.quranLockTamper.screen_time_revoked)))).toBeTruthy();
    });
  });
});

describe('a lock whose phone was signed out', () => {
  it('is shown as off with the phone chooser, whatever enabled says', async () => {
    view = { ...view, enabled: true, device: null };
    await renderScreen();
    expect(await find(() => screen.getByText(copy.quranLockParentOff))).toBeTruthy();
    expect(screen.queryByText(copy.quranLockParentOn)).toBeNull();
    expect(screen.queryByText(copy.quranLockParentUnlockTitle)).toBeNull();
    expect(screen.getByText(copy.quranLockParentChoosePhone)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(copy.quranLockParentUse({ label: "Yusuf's tablet" })));
    await fireEvent.press(screen.getByLabelText(copy.quranLockParentTurnOn));
    await fireEvent.press(await find(() => screen.getByLabelText(copy.quranLockConfirm)));
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(puts()[0][1].body).toEqual({ enabled: true, deviceId: 'd1', acknowledgedPolicy: true });
  });
});

describe('Lock Start Time', () => {
  it('says the format and the latest time up front', async () => {
    await renderScreen();
    expect(await find(() => screen.getByText(copy.quranLockParentStartHint))).toBeTruthy();
  });

  it('refuses a time after 23:00 before sending, and says why under the field', async () => {
    await renderScreen();
    await fireEvent.changeText(await find(() => screen.getByLabelText('Lock Start Time')), '23:30');
    expect(screen.getByText(copy.quranLockParentStartTooLate)).toBeTruthy();
    expect(screen.getByLabelText('Save start time').props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByLabelText('Save start time'));
    expect(puts()).toHaveLength(0);
    await fireEvent.changeText(screen.getByLabelText('Lock Start Time'), '23:00');
    expect(screen.queryByText(copy.quranLockParentStartTooLate)).toBeNull();
    expect(screen.getByLabelText('Save start time').props.accessibilityState.disabled).toBe(false);
  });
});

describe('words for what can go wrong', () => {
  const failWith = async (err: ApiError) => {
    mockApi.mockImplementation(async (path: string, init?: { method?: string }) => {
      if (path === '/v1/me/parent-pin') return { set: pinSet };
      if (path.endsWith('/devices')) return { devices: DEVICES };
      if (init?.method === 'PUT') throw err;
      return view;
    });
    await renderScreen();
    await fireEvent.press(await find(() => screen.getByLabelText("Use Yusuf's tablet")));
    await fireEvent.press(screen.getByLabelText('Turn on Quran Lock'));
    await fireEvent.press(await find(() => screen.getByLabelText('I understand, turn on Quran Lock')));
    return (await find(() => screen.getByRole('alert'))).props.children;
  };

  it.each([
    ['policy_ack_required', 409, 'Please confirm you have read how Quran Lock works', copy.quranLockPolicyAckNeeded],
    ['device_required', 409, 'Choose the phone to lock', copy.quranLockDeviceNeeded],
    ['allowlist_full', 400, 'The allowlist can hold up to 30 apps', copy.quranLockAllowlistFull],
    ['invalid_body', 400, 'The Lock Start Time can be at most 23:00', copy.quranLockBadChange],
    ['some_new_code', 418, 'Raw server English', copy.quranLockGeneric],
  ])('%s shows plain words, not the server text', async (code, status, raw, wanted) => {
    expect(await failWith(new ApiError(status, code, raw))).toBe(wanted);
  });

  it('removes the sign-in shortcut once a Parent PIN is set', async () => {
    await failWith(new ApiError(409, 'parent_pin_required', 'Set a parent PIN first'));
    expect(screen.getByLabelText(copy.quranLockParentOpenSignIn)).toBeTruthy();
    pinSet = true;
    await act(async () => {
      await qc.invalidateQueries({ queryKey: ['parent-pin'] });
    });
    await waitFor(() => expect(screen.queryByLabelText(copy.quranLockParentOpenSignIn)).toBeNull());
    expect(screen.queryByText(copy.quranLockParentPinNeeded)).toBeNull();
  });
});

describe('keeping the page fresh', () => {
  afterEach(() => jest.useRealTimers());

  it('stops saying the apps are open once the time has passed', async () => {
    jest.useFakeTimers({ now: new Date('2030-01-01T09:00:00Z') });
    view = { ...view, enabled: true, device: { ...DEVICES[0], platform: 'android' as const }, overrideUntil: '2030-01-01T09:10:00Z' };
    await renderScreen();
    expect(await find(() => screen.getByText(/^Apps open until /))).toBeTruthy();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(11 * 60 * 1000);
    });
    expect(screen.queryByText(/^Apps open until /)).toBeNull();
    expect(screen.getByLabelText(copy.quranLockParentOverride30)).toBeTruthy();
  });

  it('asks the server again every 30 seconds', async () => {
    await renderScreen();
    await find(() => screen.getByText(copy.quranLockParentOff));
    const q = qc.getQueryCache().find({ queryKey: ['quran-lock', 'l2'] });
    expect(q?.observers[0].options.refetchInterval).toBe(30_000);
  });
});
