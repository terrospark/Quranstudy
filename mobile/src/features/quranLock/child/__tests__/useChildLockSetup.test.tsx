import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createElement, type ReactNode } from 'react';
import { ApiError } from '../../../../api/errors';

const mockApi = jest.fn();
// The Parent PIN check has its own mock, so `mockApi` sees only the lock's own requests.
const mockVerify = jest.fn();
const VERIFY = '/v1/child/verify-pin';
jest.mock('../../../../api/client', () => ({
  api: (...a: unknown[]) => (a[0] === '/v1/child/verify-pin' ? mockVerify(...a) : mockApi(...a)),
  ApiError: jest.requireActual('../../../../api/errors').ApiError,
}));
jest.mock('../../../../api/supabase', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));
jest.mock('../../../../native/quranSelfLock', () => ({
  quranSelfLockNative: {
    requestAuthorization: jest.fn(),
    giveBackAuthorization: jest.fn(),
    pickApps: jest.fn(),
    pickJariya: jest.fn(),
    clearAll: jest.fn(),
    configure: jest.fn(),
  },
}));
const mockNotif = jest.fn();
jest.mock('../../../../notifications/permission', () => ({ ensureNotificationPermission: (...a: unknown[]) => mockNotif(...a) }));
const mockSetLearner = jest.fn();
jest.mock('../bridge', () => ({ setChildLockLearner: (...a: unknown[]) => mockSetLearner(...a) }));
const mockSync = jest.fn();
const mockIntroduce = jest.fn();
jest.mock('../syncChild', () => ({
  syncChildLock: (...a: unknown[]) => mockSync(...a),
  introduceChildPhone: (...a: unknown[]) => mockIntroduce(...a),
}));
const mockRegisterTask = jest.fn();
jest.mock('../../backgroundTask', () => ({ registerQuranLockTask: (...a: unknown[]) => mockRegisterTask(...a) }));
jest.mock('../appearance', () => ({
  useChildAppearance: () => async () => ({ copy: {}, colors: {}, notificationsAllowed: true }),
}));

import { quranSelfLockNative } from '../../../../native/quranSelfLock';
import { useChildLockSetup } from '../useChildLockSetup';
import { FIRM_LOCK_ENABLED, requestStrength } from '../strength';

const mockNative = quranSelfLockNative as unknown as Record<string, jest.Mock>;

let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(QueryClientProvider, { client: qc }, children);

const VIEW = { enabled: true, lockStartTime: '16:00', allowlist: [], device: null, goalReady: true, tamper: [] };

async function toStart(hook: { current: ReturnType<typeof useChildLockSetup> }) {
  await act(async () => hook.current.begin('246810'));
  await act(async () => hook.current.agree());
  await act(async () => { await hook.current.askPermission(); });
  await act(async () => { await hook.current.chooseApps(); });
  await act(async () => { await hook.current.chooseJariya(); });
}

beforeEach(() => {
  for (const m of [mockApi, mockVerify, mockNotif, mockSetLearner, mockSync, mockIntroduce, mockRegisterTask, ...Object.values(mockNative)]) m.mockReset();
  qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  mockNative.requestAuthorization.mockResolvedValue('approved');
  mockNative.pickApps.mockResolvedValue({ apps: 2, categories: 0, websites: 0 });
  mockNative.pickJariya.mockResolvedValue(true);
  mockNative.giveBackAuthorization.mockResolvedValue(true);
  mockNative.clearAll.mockResolvedValue(undefined);
  mockNotif.mockResolvedValue(true);
  mockApi.mockResolvedValue(VIEW);
  mockVerify.mockResolvedValue(undefined);
  mockSync.mockResolvedValue('on');
  mockIntroduce.mockResolvedValue(null);
  mockNative.configure.mockResolvedValue(undefined);
  mockRegisterTask.mockResolvedValue(undefined);
});

describe('strength', () => {
  it('keeps the Firm lock switched off this phase', () => {
    expect(FIRM_LOCK_ENABLED).toBe(false);
  });
  it('a Soft lock asks for the owner permission and returns soft when approved', async () => {
    expect(await requestStrength(false)).toEqual({ strength: 'soft' });
    expect(mockNative.requestAuthorization).toHaveBeenCalledWith('individual');
  });
  it('maps what Apple answers to a problem', async () => {
    mockNative.requestAuthorization.mockResolvedValueOnce('cancelled');
    expect(await requestStrength(false)).toEqual({ problem: 'cancelled' });
    mockNative.requestAuthorization.mockResolvedValueOnce('conflict');
    expect(await requestStrength(false)).toEqual({ problem: 'conflict' });
    mockNative.requestAuthorization.mockResolvedValueOnce('denied');
    expect(await requestStrength(false)).toEqual({ problem: 'denied' });
  });
  it('a Firm lock asks for the child permission', async () => {
    mockNative.requestAuthorization.mockResolvedValueOnce('approved');
    expect(await requestStrength(true)).toEqual({ strength: 'firm' });
    expect(mockNative.requestAuthorization).toHaveBeenCalledWith('child');
  });
});

describe('useChildLockSetup', () => {
  it('goes pin → disclosure → permission → apps → jariya → start in order', async () => {
    const { result } = await renderHook(() => useChildLockSetup('l1'), { wrapper });
    expect(result.current.step).toBe('pin');
    expect(result.current.startMinutes).toBe(960);
    await act(async () => result.current.begin('246810'));
    expect(result.current.step).toBe('disclosure');
    await act(async () => result.current.agree());
    expect(result.current.step).toBe('permission');
    await act(async () => { await result.current.askPermission(); });
    expect(result.current.step).toBe('apps');
    expect(result.current.strength).toBe('soft');
    await act(async () => { await result.current.chooseApps(); });
    expect(result.current.step).toBe('jariya');
    await act(async () => { await result.current.chooseJariya(); });
    expect(result.current.step).toBe('start');
    expect(mockNotif).toHaveBeenCalledWith({ ask: true });
  });

  it('stays on permission with an error when it is refused', async () => {
    mockNative.requestAuthorization.mockResolvedValue('denied');
    const { result } = await renderHook(() => useChildLockSetup('l1'), { wrapper });
    await act(async () => result.current.begin('246810'));
    await act(async () => result.current.agree());
    await act(async () => { await result.current.askPermission(); });
    expect(result.current.step).toBe('permission');
    expect(result.current.error).toBe('denied');
  });

  it('stays on apps when the picker is cancelled', async () => {
    mockNative.pickApps.mockResolvedValue(null);
    const { result } = await renderHook(() => useChildLockSetup('l1'), { wrapper });
    await act(async () => result.current.begin('246810'));
    await act(async () => result.current.agree());
    await act(async () => { await result.current.askPermission(); });
    await act(async () => { await result.current.chooseApps(); });
    expect(result.current.step).toBe('apps');
  });

  it('stays on apps with a plain error when Done is tapped with nothing chosen', async () => {
    mockNative.pickApps.mockResolvedValue({ apps: 0, categories: 0, websites: 0 });
    const { result } = await renderHook(() => useChildLockSetup('l1'), { wrapper });
    await act(async () => result.current.begin('246810'));
    await act(async () => result.current.agree());
    await act(async () => { await result.current.askPermission(); });
    await act(async () => { await result.current.chooseApps(); });
    expect(result.current.step).toBe('apps');
    expect(result.current.error).toBe('no_apps');
  });

  it('carries on when only a category or a website was chosen', async () => {
    mockNative.pickApps.mockResolvedValue({ apps: 0, categories: 1, websites: 0 });
    const { result } = await renderHook(() => useChildLockSetup('l1'), { wrapper });
    await act(async () => result.current.begin('246810'));
    await act(async () => result.current.agree());
    await act(async () => { await result.current.askPermission(); });
    await act(async () => { await result.current.chooseApps(); });
    expect(result.current.step).toBe('jariya');
  });

  it('sends one Parent PIN check when begin is tapped twice in the same tick', async () => {
    const { result } = await renderHook(() => useChildLockSetup('l1'), { wrapper });
    await act(async () => { await Promise.all([result.current.begin('246810'), result.current.begin('246810')]); });
    expect(mockVerify).toHaveBeenCalledTimes(1);
  });

  it('starts the background refresh as soon as set-up finishes', async () => {
    const { result } = await renderHook(() => useChildLockSetup('l1'), { wrapper });
    await toStart(result);
    await act(async () => { await result.current.finish(); });
    expect(result.current.step).toBe('done');
    expect(mockRegisterTask).toHaveBeenCalledTimes(1);
  });

  it('needs Jariya in the choice', async () => {
    mockNative.pickJariya.mockResolvedValue(false);
    const { result } = await renderHook(() => useChildLockSetup('l1'), { wrapper });
    await act(async () => result.current.begin('246810'));
    await act(async () => result.current.agree());
    await act(async () => { await result.current.askPermission(); });
    await act(async () => { await result.current.chooseApps(); });
    await act(async () => { await result.current.chooseJariya(); });
    expect(result.current.step).toBe('jariya');
    expect(result.current.error).toBe('jariya');
  });

  it('sends the exact body, then marks the learner and syncs, in that order', async () => {
    const order: string[] = [];
    mockApi.mockImplementation(async () => { order.push('put'); return VIEW; });
    mockSetLearner.mockImplementation(async () => { order.push('learner'); });
    mockSync.mockImplementation(async () => { order.push('sync'); return 'on'; });
    const { result } = await renderHook(() => useChildLockSetup('l1'), { wrapper });
    await toStart(result);
    await act(async () => result.current.setStart(16 * 60));
    await act(async () => { await result.current.finish(); });
    expect(mockApi).toHaveBeenCalledWith('/v1/learners/l1/quran-lock', {
      method: 'PUT',
      body: { enabled: true, lockStartTime: '16:00', iosStrength: 'soft', acknowledgedPolicy: true, parentPin: '246810' },
    });
    expect(order).toEqual(['put', 'learner', 'sync']);
    expect(mockSetLearner).toHaveBeenCalledWith('l1');
    expect(mockSync).toHaveBeenCalledWith('l1', expect.objectContaining({ appearance: expect.any(Object) }));
    expect(result.current.step).toBe('done');
  });

  it('configures the phone from the PUT answer itself, before and without needing the sync', async () => {
    mockSync.mockResolvedValue('offline');
    mockApi.mockResolvedValue({ ...VIEW, lockStartTime: '17:30' });
    const { result } = await renderHook(() => useChildLockSetup('l1'), { wrapper });
    await toStart(result);
    await act(async () => { await result.current.finish(); });
    expect(mockNative.configure).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'child', enabled: true, startMinutes: 17 * 60 + 30, lastSyncMs: expect.any(Number) }),
    );
    expect(mockSetLearner).toHaveBeenCalledWith('l1');
    expect(result.current.step).toBe('done');
  });

  it('introduces the phone (platform) before the PUT, so a pre-platform iPhone can be set up', async () => {
    const order: string[] = [];
    mockIntroduce.mockImplementation(async () => { order.push('introduce'); return null; });
    mockApi.mockImplementation(async () => { order.push('put'); return VIEW; });
    const { result } = await renderHook(() => useChildLockSetup('l1'), { wrapper });
    await toStart(result);
    await act(async () => { await result.current.finish(); });
    expect(order).toEqual(['introduce', 'put']);
  });

  it.each([[0, 'offline'], [503, 'unavailable']])('a lost answer (status %s) keeps the app choice and the permission and lets the Learner retry', async (status, code) => {
    mockApi.mockRejectedValueOnce(new ApiError(status, code));
    const { result } = await renderHook(() => useChildLockSetup('l1'), { wrapper });
    await toStart(result);
    await act(async () => { await result.current.finish(); });
    expect(mockNative.clearAll).not.toHaveBeenCalled();
    expect(mockNative.giveBackAuthorization).not.toHaveBeenCalled();
    expect(result.current.step).toBe('start');
    expect(result.current.error).toBe('generic');
    // Retrying sends the same request again and then completes.
    await act(async () => { await result.current.finish(); });
    expect(mockApi).toHaveBeenCalledTimes(2);
    expect(mockApi.mock.calls[1]).toEqual(mockApi.mock.calls[0]);
    expect(result.current.step).toBe('done');
    expect(mockSetLearner).toHaveBeenCalledWith('l1');
  });

  it('never writes the PIN to storage', async () => {
    const { result } = await renderHook(() => useChildLockSetup('l1'), { wrapper });
    await toStart(result);
    await act(async () => { await result.current.finish(); });
    for (const m of ['setItem'] as const) {
      expect(JSON.stringify((AsyncStorage[m] as jest.Mock).mock.calls)).not.toContain('246810');
    }
  });

  it.each([
    ['daily_goal_required', 400, 'goal'],
    ['consent_required', 403, 'consent'],
  ])('maps %s to the %s error and lets go of the permission', async (code, status, error) => {
    mockApi.mockRejectedValue(new ApiError(status, code));
    const { result } = await renderHook(() => useChildLockSetup('l1'), { wrapper });
    await toStart(result);
    await act(async () => { await result.current.finish(); });
    expect(result.current.error).toBe(error);
    expect(mockNative.clearAll).toHaveBeenCalled();
    expect(mockNative.giveBackAuthorization).toHaveBeenCalled();
    expect(mockSetLearner).not.toHaveBeenCalled();
  });

  it('asks the server about the Parent PIN before anything else, and only then moves on', async () => {
    const { result } = await renderHook(() => useChildLockSetup('l1'), { wrapper });
    await act(async () => { await result.current.begin('246810'); });
    expect(mockVerify).toHaveBeenCalledWith(VERIFY, { method: 'POST', body: { parentPin: '246810' } });
    expect(result.current.step).toBe('disclosure');
    expect(result.current.error).toBeNull();
  });

  it.each([
    ['wrong_pin', 401, 'wrong_pin'],
    ['locked', 429, 'locked'],
    ['x', 429, 'locked'],
    ['parent_pin_required', 409, 'needs_pin'],
    ['offline', 0, 'generic'],
    ['unavailable', 503, 'generic'],
  ])('a PIN check answered %s (%s) stays on the PIN step and says why (%s), before any permission is asked', async (code, status, error) => {
    mockVerify.mockRejectedValue(new ApiError(status, code));
    const { result } = await renderHook(() => useChildLockSetup('l1'), { wrapper });
    await act(async () => { await result.current.begin('135790'); });
    expect(result.current.step).toBe('pin');
    expect(result.current.error).toBe(error);
    expect(result.current.busy).toBe(false);
    expect(mockNative.requestAuthorization).not.toHaveBeenCalled();
    // Nothing is kept from the refused try: Turn on has no PIN to send.
    await act(async () => { await result.current.finish(); });
    expect(mockApi).not.toHaveBeenCalled();
  });

  it.each([
    ['wrong_pin', 401, 'wrong_pin'],
    ['locked', 429, 'locked'],
    ['x', 429, 'locked'],
    ['parent_pin_required', 409, 'needs_pin'],
  ])('%s at the last step sends the Learner back to the PIN with it cleared', async (code, status, error) => {
    mockApi.mockRejectedValue(new ApiError(status, code));
    const { result } = await renderHook(() => useChildLockSetup('l1'), { wrapper });
    await toStart(result);
    await act(async () => { await result.current.finish(); });
    expect(result.current.step).toBe('pin');
    expect(result.current.error).toBe(error);
    expect(mockNative.giveBackAuthorization).toHaveBeenCalled();
    // The old PIN is gone: a new begin is needed before anything is sent again.
    mockApi.mockClear();
    await act(async () => { await result.current.finish(); });
    expect(mockApi).not.toHaveBeenCalled();
  });

  it('cancel gives the permission back', async () => {
    const { result } = await renderHook(() => useChildLockSetup('l1'), { wrapper });
    await act(async () => result.current.begin('246810'));
    await act(async () => result.current.agree());
    await act(async () => { await result.current.askPermission(); });
    await act(async () => { await result.current.cancel(); });
    expect(mockNative.clearAll).toHaveBeenCalled();
    expect(mockNative.giveBackAuthorization).toHaveBeenCalled();
    expect(result.current.step).toBe('pin');
  });

  it('cancel before a permission was asked touches nothing native', async () => {
    const { result } = await renderHook(() => useChildLockSetup('l1'), { wrapper });
    await act(async () => result.current.begin('246810'));
    await act(async () => { await result.current.cancel(); });
    expect(mockNative.giveBackAuthorization).not.toHaveBeenCalled();
  });
});

describe('useChildLockSetup: Firm lock path (injected, the constant stays off)', () => {
  const toPermission = async (hook: { current: ReturnType<typeof useChildLockSetup> }) => {
    await act(async () => hook.current.begin('246810'));
    await act(async () => hook.current.agree());
  };

  it('with no option the default follows FIRM_LOCK_ENABLED, so today it asks the owner permission', async () => {
    expect(FIRM_LOCK_ENABLED).toBe(false);
    const { result } = await renderHook(() => useChildLockSetup('l1'), { wrapper });
    await toPermission(result);
    await act(async () => { await result.current.askPermission(); });
    expect(mockNative.requestAuthorization).toHaveBeenCalledWith('individual');
    expect(result.current.strength).toBe('soft');
  });

  it('firm: asks for the child permission first and saves iosStrength firm', async () => {
    const { result } = await renderHook(() => useChildLockSetup('l1', { firm: true }), { wrapper });
    await toPermission(result);
    await act(async () => { await result.current.askPermission(); });
    expect(mockNative.requestAuthorization).toHaveBeenCalledTimes(1);
    expect(mockNative.requestAuthorization).toHaveBeenCalledWith('child');
    expect(result.current.strength).toBe('firm');
    expect(result.current.step).toBe('apps');
    await act(async () => { await result.current.chooseApps(); });
    await act(async () => { await result.current.chooseJariya(); });
    await act(async () => { await result.current.finish(); });
    expect(mockApi).toHaveBeenCalledWith(
      '/v1/learners/l1/quran-lock',
      expect.objectContaining({ method: 'PUT', body: expect.objectContaining({ iosStrength: 'firm' }) }),
    );
  });

  it.each(['not_child', 'cancelled', 'conflict'] as const)(
    'firm: %s explains and offers the Soft lock, and sends nothing',
    async (problem) => {
      mockNative.requestAuthorization.mockResolvedValueOnce(problem);
      const { result } = await renderHook(() => useChildLockSetup('l1', { firm: true }), { wrapper });
      await toPermission(result);
      await act(async () => { await result.current.askPermission(); });
      expect(result.current.step).toBe('permission');
      expect(result.current.softOffer).toBe(problem);
      expect(result.current.error).toBeNull();
      expect(result.current.strength).toBeNull();
      expect(mockApi).not.toHaveBeenCalled();
    },
  );

  it('firm: a plain denial is an error with no Soft offer', async () => {
    mockNative.requestAuthorization.mockResolvedValueOnce('denied');
    const { result } = await renderHook(() => useChildLockSetup('l1', { firm: true }), { wrapper });
    await toPermission(result);
    await act(async () => { await result.current.askPermission(); });
    expect(result.current.error).toBe('denied');
    expect(result.current.softOffer).toBeNull();
  });

  it('chooseSoft asks the owner permission and carries on as a Soft lock', async () => {
    mockNative.requestAuthorization.mockResolvedValueOnce('not_child').mockResolvedValueOnce('approved');
    const { result } = await renderHook(() => useChildLockSetup('l1', { firm: true }), { wrapper });
    await toPermission(result);
    await act(async () => { await result.current.askPermission(); });
    await act(async () => { await result.current.chooseSoft(); });
    expect(mockNative.requestAuthorization).toHaveBeenLastCalledWith('individual');
    expect(result.current.strength).toBe('soft');
    expect(result.current.softOffer).toBeNull();
    expect(result.current.step).toBe('apps');
    await act(async () => { await result.current.chooseApps(); });
    await act(async () => { await result.current.chooseJariya(); });
    await act(async () => { await result.current.finish(); });
    expect(mockApi).toHaveBeenCalledWith(
      '/v1/learners/l1/quran-lock',
      expect.objectContaining({ body: expect.objectContaining({ iosStrength: 'soft' }) }),
    );
  });

  it('chooseSoft refused shows the error and stays put', async () => {
    mockNative.requestAuthorization.mockResolvedValueOnce('not_child').mockResolvedValueOnce('denied');
    const { result } = await renderHook(() => useChildLockSetup('l1', { firm: true }), { wrapper });
    await toPermission(result);
    await act(async () => { await result.current.askPermission(); });
    await act(async () => { await result.current.chooseSoft(); });
    expect(result.current.step).toBe('permission');
    expect(result.current.error).toBe('denied');
    expect(result.current.strength).toBeNull();
  });

  it('cancel clears the Soft offer', async () => {
    mockNative.requestAuthorization.mockResolvedValueOnce('not_child');
    const { result } = await renderHook(() => useChildLockSetup('l1', { firm: true }), { wrapper });
    await toPermission(result);
    await act(async () => { await result.current.askPermission(); });
    await act(async () => { await result.current.cancel(); });
    expect(result.current.softOffer).toBeNull();
    expect(result.current.step).toBe('pin');
  });
});
