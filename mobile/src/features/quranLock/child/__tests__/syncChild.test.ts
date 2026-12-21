import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../../../../api/client';
import { copy } from '../../../../copy';
import { quranSelfLockNative } from '../../../../native/quranSelfLock';
import { drainOutbox } from '../../../../sync/drain';
import { CHILD_LEARNER_KEY, CHILD_REQUIRE_ADHKAR_KEY, CHILD_REVOKED_KEY, CHILD_TAMPER_KEY } from '../bridge';
import { adoptChildLock, introduceChildPhone, syncChildLock } from '../syncChild';

jest.mock('../../../../api/client', () => {
  const { ApiError } = jest.requireActual<typeof import('../../../../api/errors')>('../../../../api/errors');
  return { api: jest.fn(), ApiError };
});
jest.mock('../../../../api/supabase', () => ({}));
jest.mock('../../../../sync/drain', () => ({ drainOutbox: jest.fn(async () => ({})) }));
jest.mock('../../../../sync/identity', () => ({ currentUserId: jest.fn(async () => 'user-1') }));
jest.mock('../../../../native/quranSelfLock', () => ({
  quranSelfLockNative: {
    configure: jest.fn(async () => undefined),
    state: jest.fn(),
    clearAll: jest.fn(async () => undefined),
    giveBackAuthorization: jest.fn(async () => true),
    markDoneToday: jest.fn(async () => undefined),
    reapply: jest.fn(async () => undefined),
  },
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const { ApiError } = jest.requireActual<typeof import('../../../../api/errors')>('../../../../api/errors');
const apiMock = api as jest.Mock;
const native = quranSelfLockNative as jest.Mocked<typeof quranSelfLockNative>;
const drain = drainOutbox as jest.Mock;

const LOCAL_NOW = 5_000;
const answer = {
  enabled: true,
  locked: true,
  lockFromMs: 1,
  lockUntilMs: 2,
  unlockedUntilMs: null as number | null,
  serverNowMs: 1_000_000,
  reason: null as string | null,
  lockStartTime: '16:00',
  doneToday: false,
  goalReady: true,
  today: '1970-01-01',
  allowlist: [],
};
const STATE = '/v1/learners/kid/quran-lock/state?platform=ios';
const TAMPER = '/v1/learners/kid/quran-lock/tamper';
const nativeState = (authorization: string, doneToday = false) =>
  ({ authorization, doneToday, mode: 'child' }) as never;

function serve(state: object | Error, tamper: 'ok' | 'fail' = 'ok') {
  apiMock.mockImplementation(async (path: string) => {
    if (path === STATE) {
      if (state instanceof Error) throw state;
      return state;
    }
    if (path === TAMPER) {
      if (tamper === 'fail') throw new ApiError(0, 'offline', 'offline');
      return undefined;
    }
    throw new Error(`unexpected ${path}`);
  });
}
const run = () => syncChildLock('kid', { now: () => LOCAL_NOW });
const tamperCalls = () => apiMock.mock.calls.filter((c) => c[0] === TAMPER);

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  await AsyncStorage.setItem(CHILD_LEARNER_KEY, 'kid');
  native.state.mockResolvedValue(nativeState('approved'));
});

describe('syncChildLock', () => {
  it('copies the Parent rules to the phone, with the phone clock for lastSyncMs', async () => {
    serve({ ...answer, unlockedUntilMs: 1_000_600 });
    await expect(run()).resolves.toBe('on');
    expect(native.configure).toHaveBeenCalledTimes(1);
    expect(native.configure).toHaveBeenCalledWith({
      mode: 'child',
      enabled: true,
      startMinutes: 960,
      openUntilMs: LOCAL_NOW + 600,
      lastSyncMs: LOCAL_NOW,
      doneToday: false,
    });
  });

  it('never gives the phone a start after 23:00 (Screen Time could not engage it), on or off', async () => {
    serve({ ...answer, lockStartTime: '23:44' });
    await run();
    expect(native.configure).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: true, startMinutes: 23 * 60 }));
    serve({ ...answer, lockStartTime: '23:44', goalReady: false });
    await run();
    expect(native.configure).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false, startMinutes: 23 * 60 }));
  });

  it("reads the server's start time in the zone it names (the phone's own zone changes nothing)", async () => {
    const phoneZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    serve({ ...answer, timezone: phoneZone, today: '1970-01-01' });
    await run();
    expect(native.configure).toHaveBeenLastCalledWith(expect.objectContaining({ startMinutes: 960 }));
  });

  it('passes the appearance through when given', async () => {
    serve(answer);
    const appearance = { copy: { title: 'T' }, colors: { background: '#000000' }, notificationsAllowed: true };
    await syncChildLock('kid', { now: () => LOCAL_NOW, appearance });
    expect(native.configure).toHaveBeenCalledWith(expect.objectContaining({ copy: { title: 'T' }, notificationsAllowed: true }));
  });

  it('names the adhkar on the shield and the reminder when the Parent requires them', async () => {
    const appearance = { copy: { title: 'T', subtitleLocked: 'a', notifyBody: 'b' }, colors: {}, notificationsAllowed: true };
    serve({ ...answer, requireAdhkar: true });
    await syncChildLock('kid', { now: () => LOCAL_NOW, appearance });
    const sent = native.configure.mock.calls.at(-1)![0].copy!;
    expect(sent.title).toBe('T');
    expect(sent.subtitleLocked).toBe(copy.quranChildShieldSubtitleLockedAdhkar);
    expect(sent.subtitleNoNotifications).toBe(copy.quranChildShieldSubtitleNoNotificationsAdhkar);
    expect(sent.notifyBody).toBe(copy.quranChildNotifyBodyAdhkar);
    expect(sent.subtitleLocked).toMatch(/adhkar/);
    serve({ ...answer, requireAdhkar: false });
    await syncChildLock('kid', { now: () => LOCAL_NOW, appearance });
    expect(native.configure.mock.calls.at(-1)![0].copy).toEqual(appearance.copy);
  });

  it('keeps whether the Parent requires the adhkar, so a finishing tap on the phone can wait for it', async () => {
    serve({ ...answer, requireAdhkar: true });
    await run();
    expect(await AsyncStorage.getItem(CHILD_REQUIRE_ADHKAR_KEY)).toBe('1');
    serve({ ...answer, requireAdhkar: false });
    await run();
    expect(await AsyncStorage.getItem(CHILD_REQUIRE_ADHKAR_KEY)).toBeNull();
  });

  it('keeps the adhkar flag only while the lock is on, and leaves it as it was offline', async () => {
    serve({ ...answer, requireAdhkar: true });
    await run();
    expect(await AsyncStorage.getItem(CHILD_REQUIRE_ADHKAR_KEY)).toBe('1');
    serve(new ApiError(0, 'offline', 'offline'));
    await run();
    expect(await AsyncStorage.getItem(CHILD_REQUIRE_ADHKAR_KEY)).toBe('1');
    // The Parent turns the lock off while "Adhkar counts too" stays set: nothing waits for the adhkar.
    serve({ ...answer, enabled: false, requireAdhkar: true });
    await run();
    expect(await AsyncStorage.getItem(CHILD_REQUIRE_ADHKAR_KEY)).toBeNull();
  });

  it('drains the outbox before it asks the server', async () => {
    serve(answer);
    await run();
    expect(drain.mock.invocationCallOrder[0]).toBeLessThan(apiMock.mock.invocationCallOrder[0]);
  });

  it('switched off by the Parent: configure enabled false and keeps the app choice and permission', async () => {
    serve({ ...answer, enabled: false });
    await expect(run()).resolves.toBe('off');
    expect(native.configure).toHaveBeenCalledWith(expect.objectContaining({ mode: 'child', enabled: false }));
    expect(native.clearAll).not.toHaveBeenCalled();
    expect(native.giveBackAuthorization).not.toHaveBeenCalled();
  });

  it.each([
    ['the lock moved', { ...answer, reason: 'moved' }],
    ['a 401', new ApiError(401, 'unauthorized', 'no')],
    ['a 403', new ApiError(403, 'forbidden', 'no')],
  ])('lets go on %s', async (_n, s) => {
    serve(s as object);
    await expect(run()).resolves.toBe('let_go');
    await new Promise((r) => setTimeout(r, 10)); // clearing is fire-and-forget
    expect(native.clearAll).toHaveBeenCalled();
    expect(native.giveBackAuthorization).toHaveBeenCalled();
    expect(native.configure).not.toHaveBeenCalled();
  });

  it('offline: changes no rule (so lastSyncMs stays and the 24 hours run out) but has the phone re-apply what it holds', async () => {
    serve(new ApiError(0, 'offline', 'offline'));
    await expect(run()).resolves.toBe('offline');
    expect(native.configure).not.toHaveBeenCalled();
    expect(native.clearAll).not.toHaveBeenCalled();
    expect(native.reapply).toHaveBeenCalledTimes(1);
  });

  it('an unreadable answer counts as offline', async () => {
    serve({ nope: true });
    await expect(run()).resolves.toBe('offline');
    expect(native.configure).not.toHaveBeenCalled();
    expect(native.reapply).toHaveBeenCalledTimes(1);
  });

  it('reports a removed Screen Time permission once, then again after it came back', async () => {
    serve(answer);
    native.state.mockResolvedValue(nativeState('denied'));
    await run();
    expect(tamperCalls()).toHaveLength(1);
    expect(tamperCalls()[0][1]).toEqual({ method: 'POST', body: { type: 'screen_time_revoked' } });
    expect(await AsyncStorage.getItem(CHILD_REVOKED_KEY)).not.toBeNull();
    await run();
    expect(tamperCalls()).toHaveLength(1);
    native.state.mockResolvedValue(nativeState('approved'));
    await run();
    expect(await AsyncStorage.getItem(CHILD_REVOKED_KEY)).toBeNull();
    native.state.mockResolvedValue(nativeState('denied'));
    await run();
    expect(tamperCalls()).toHaveLength(2);
  });

  it('does not report while the Parent has the lock off', async () => {
    serve({ ...answer, enabled: false });
    native.state.mockResolvedValue(nativeState('denied'));
    await run();
    expect(tamperCalls()).toHaveLength(0);
  });

  it('queues a report that failed and sends it on the next sync', async () => {
    serve(answer, 'fail');
    native.state.mockResolvedValue(nativeState('denied'));
    await run();
    expect(await AsyncStorage.getItem(CHILD_TAMPER_KEY)).not.toBeNull();
    expect(await AsyncStorage.getItem(CHILD_REVOKED_KEY)).toBeNull();
    serve(answer, 'ok');
    await run();
    expect(tamperCalls()).toHaveLength(2);
    expect(await AsyncStorage.getItem(CHILD_TAMPER_KEY)).toBeNull();
    expect(await AsyncStorage.getItem(CHILD_REVOKED_KEY)).not.toBeNull();
    await run();
    expect(tamperCalls()).toHaveLength(2);
  });

  it('keeps the done mark made on the phone', async () => {
    serve(answer);
    native.state.mockResolvedValue(nativeState('approved', true));
    await run();
    expect(native.configure).toHaveBeenCalledWith(expect.objectContaining({ doneToday: true }));
  });
});

describe('introduceChildPhone and adoptChildLock (a phone with no stored child lock)', () => {
  const holds = { authorization: 'approved', hasJariya: true, apps: 3, categories: 0, websites: 0, doneToday: false, mode: 'child' } as never;

  beforeEach(async () => {
    await AsyncStorage.removeItem(CHILD_LEARNER_KEY);
  });

  it('introduce asks for the state with ?platform=ios and touches nothing native', async () => {
    serve(answer);
    expect(await introduceChildPhone('kid')).toMatchObject({ enabled: true });
    expect(apiMock).toHaveBeenCalledWith(STATE, {});
    expect(native.configure).not.toHaveBeenCalled();
    expect(native.clearAll).not.toHaveBeenCalled();
  });

  it('introduce is null when offline or unreadable', async () => {
    serve(new ApiError(0, 'offline', 'offline'));
    expect(await introduceChildPhone('kid')).toBeNull();
    serve({ nope: true });
    expect(await introduceChildPhone('kid')).toBeNull();
  });

  it('adopts a lock the server says is on when the phone still holds its app choice', async () => {
    serve(answer);
    native.state.mockResolvedValue(holds);
    await expect(adoptChildLock('kid', { now: () => LOCAL_NOW })).resolves.toBe('adopted');
    expect(await AsyncStorage.getItem(CHILD_LEARNER_KEY)).toBe('kid');
    expect(native.configure).toHaveBeenCalledWith(expect.objectContaining({ mode: 'child', enabled: true, lastSyncMs: LOCAL_NOW }));
  });

  it('does not adopt when the server has the lock off, or it moved, or the phone holds no choice or no permission', async () => {
    native.state.mockResolvedValue(holds);
    serve({ ...answer, enabled: false });
    await expect(adoptChildLock('kid')).resolves.toBe('none');
    serve({ ...answer, enabled: false, reason: 'moved' });
    await expect(adoptChildLock('kid')).resolves.toBe('none');
    serve(answer);
    native.state.mockResolvedValue({ ...(holds as object), apps: 0 } as never);
    await expect(adoptChildLock('kid')).resolves.toBe('none');
    native.state.mockResolvedValue({ ...(holds as object), authorization: 'denied' } as never);
    await expect(adoptChildLock('kid')).resolves.toBe('none');
    expect(await AsyncStorage.getItem(CHILD_LEARNER_KEY)).toBeNull();
    expect(native.configure).not.toHaveBeenCalled();
  });

  it('leaves a phone that already holds a child lock to the normal sync', async () => {
    await AsyncStorage.setItem(CHILD_LEARNER_KEY, 'kid');
    serve(answer);
    native.state.mockResolvedValue(holds);
    await expect(adoptChildLock('kid')).resolves.toBe('none');
    expect(apiMock).not.toHaveBeenCalled();
  });
});

