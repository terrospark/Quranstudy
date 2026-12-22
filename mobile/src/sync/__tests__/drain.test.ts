import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { drainOutbox, startDrainOnActive } from '../drain';
import { allWrites, enqueue, nextAttemptTime } from '../outbox';

const mockApi = jest.fn<(path: string, init?: unknown) => Promise<unknown>>();
jest.mock('../../api/client', () => {
  const { ApiError: RealApiError } = jest.requireActual<typeof import('../../api/errors')>('../../api/errors');
  return {
    api: (path: string, init?: unknown) => mockApi(path, init),
    ApiError: RealApiError,
  };
});
const ApiError = jest.requireActual<typeof import('../../api/errors')>('../../api/errors').ApiError;
jest.mock('../../api/queryClient', () => ({
  queryClient: { invalidateQueries: jest.fn(() => Promise.resolve()) },
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const USER = 'user-a';
const write = (requestId: string) => ({
  requestId,
  type: 'reading_session' as const,
  method: 'POST' as const,
  path: '/v1/learners/l1/reading/sessions',
  body: { request_id: requestId, ayahs_completed: 5 },
  learnerId: 'l1',
  occurredAtUtc: '2026-11-19T10:00:00.000Z',
});

describe('drainOutbox', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    mockApi.mockReset();
  });

  it('sends queued writes FIFO and removes accepted ones', async () => {
    await enqueue(USER, write('r1'));
    await enqueue(USER, write('r2'));
    mockApi.mockResolvedValue({ ok: true });

    const result = await drainOutbox(USER);

    expect(result).toMatchObject({ sent: 2, failed: 0, pausedForAuth: false, remaining: 0 });
    expect(mockApi).toHaveBeenCalledTimes(2);
    expect(await allWrites(USER)).toEqual([]);
  });

  it('refreshes the daily portion and the due counts once a write is accepted', async () => {
    const { queryClient } = jest.requireMock<{ queryClient: { invalidateQueries: jest.Mock } }>('../../api/queryClient');
    queryClient.invalidateQueries.mockClear();
    await enqueue(USER, write('r1'));
    mockApi.mockResolvedValue({ ok: true });
    await drainOutbox(USER);
    const keys = queryClient.invalidateQueries.mock.calls.map((call) => (call[0] as { queryKey: unknown[] }).queryKey);
    expect(keys).toEqual(expect.arrayContaining([['daily-portion', 'l1'], ['reviews-due', 'l1']]));
  });

  it('always attaches the request_id to the body for idempotency', async () => {
    await enqueue(USER, { ...write('r1'), body: { ayahs_completed: 5 } });
    mockApi.mockResolvedValue({ ok: true });
    await drainOutbox(USER);
    const init = mockApi.mock.calls[0][1] as { body: Record<string, unknown> };
    expect(init.body.request_id).toBe('r1');
  });

  it('replays a queued bulk memorize tick with its keys, way and request_id', async () => {
    await enqueue(USER, {
      requestId: 'd1',
      type: 'daily_portion_done',
      method: 'POST',
      path: '/v1/learners/l1/daily-portion/done',
      body: { verse_keys: ['78:1', '78:2'], way: 'memorize', date: '2026-12-20' },
      learnerId: 'l1',
      occurredAtUtc: '2026-12-20T10:00:00.000Z',
    });
    mockApi.mockResolvedValue({ ok: true });
    await drainOutbox(USER);
    expect(mockApi).toHaveBeenCalledWith('/v1/learners/l1/daily-portion/done', {
      method: 'POST',
      body: { verse_keys: ['78:1', '78:2'], way: 'memorize', date: '2026-12-20', request_id: 'd1' },
    });
  });

  it('pauses on 401 without sending later writes and keeps them queued', async () => {
    await enqueue(USER, write('r1'));
    await enqueue(USER, write('r2'));
    mockApi.mockRejectedValueOnce(new ApiError(401, 'unauthorized', 'Session expired'));

    const result = await drainOutbox(USER);

    expect(result.pausedForAuth).toBe(true);
    expect(result.sent).toBe(0);
    expect(mockApi).toHaveBeenCalledTimes(1); // stopped before r2
    expect((await allWrites(USER)).length).toBe(2); // neither dropped
  });

  it('retries offline failures and permanently fails 4xx', async () => {
    await enqueue(USER, write('r1'));
    await enqueue(USER, write('r2'));
    mockApi
      .mockRejectedValueOnce(new ApiError(0, 'offline', 'offline'))
      .mockRejectedValueOnce(new ApiError(400, 'bad_request', 'bad'));

    const result = await drainOutbox(USER);

    expect(result.sent).toBe(0);
    expect(result.failed).toBe(1); // only the 400 is a permanent failure
    const queue = await allWrites(USER);
    expect(queue.find((w) => w.requestId === 'r1')).toMatchObject({ status: 'pending', attemptCount: 1 });
    expect(queue.find((w) => w.requestId === 'r2')).toMatchObject({ status: 'failed' });
  });

  it.each([408, 425, 429])('retries a %i instead of dropping the write', async (status) => {
    await enqueue(USER, write('r1'));
    mockApi.mockRejectedValueOnce(new ApiError(status, 'busy', 'try later'));

    const result = await drainOutbox(USER);

    expect(result.failed).toBe(0);
    expect((await allWrites(USER))[0]).toMatchObject({ status: 'pending', attemptCount: 1 });
  });
});

describe('keeping the outbox moving', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    mockApi.mockReset();
    // The app is open and in front.
    Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
  });

  it('holds back a later ayah of the journey until the one before it has arrived', async () => {
    const ayah = (requestId: string, learnerId = 'l1') => ({ ...write(requestId), type: 'teacher_journey_ayah' as const, learnerId });
    await enqueue(USER, ayah('a1'));
    await enqueue(USER, ayah('a2'));
    await enqueue(USER, ayah('b1', 'l2'));
    await enqueue(USER, write('r1'));
    const sent: string[] = [];
    let down = true;
    mockApi.mockImplementation(async (_path, init) => {
      const id = (init as { body: { request_id: string } }).body.request_id;
      if (id === 'a1' && down) throw new ApiError(503, 'unavailable', 'try later');
      sent.push(id);
      return { ok: true };
    });

    await drainOutbox(USER);
    expect(sent).toEqual(['b1', 'r1']);
    await drainOutbox(USER);
    expect(sent).toEqual(['b1', 'r1']);
    const [first, second] = await allWrites(USER);
    expect([first.status, second.status]).toEqual(['pending', 'pending']);
    // Nothing is due before the first one is: otherwise the app would wake again and again.
    expect(await nextAttemptTime(USER)).toBe(Date.parse(first.nextAttemptAt));

    down = false;
    const later = jest.spyOn(Date, 'now').mockReturnValue(Date.parse(first.nextAttemptAt) + 1);
    await drainOutbox(USER);
    later.mockRestore();
    expect(sent).toEqual(['b1', 'r1', 'a1', 'a2']);
    expect(await allWrites(USER)).toEqual([]);
  });

  it('sends a write queued while a drain is already running', async () => {
    await enqueue(USER, write('r1'));
    let release!: () => void;
    mockApi.mockImplementationOnce(() => new Promise((resolve) => { release = () => resolve({ ok: true }); }));
    mockApi.mockResolvedValue({ ok: true });

    const first = drainOutbox(USER);
    await waitUntil(() => mockApi.mock.calls.length === 1);
    await enqueue(USER, write('r2'));
    const second = drainOutbox(USER);
    release();

    expect((await first).sent).toBe(2);
    expect((await second).sent).toBe(2);
    expect(mockApi).toHaveBeenCalledTimes(2);
    expect(await allWrites(USER)).toEqual([]);
  });

  it('drains a newly queued save at once, without waiting for the app to reopen', async () => {
    mockApi.mockResolvedValue({ ok: true });
    const stop = startDrainOnActive(USER);
    await enqueue(USER, write('r1'));
    await waitUntil(() => mockApi.mock.calls.length === 1);
    await waitUntil(async () => (await allWrites(USER)).length === 0);
    stop();
  });

  it('tries an offline save again when its retry falls due', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    try {
      mockApi.mockRejectedValueOnce(new ApiError(0, 'offline', 'offline'));
      mockApi.mockResolvedValue({ ok: true });
      const stop = startDrainOnActive(USER);
      await enqueue(USER, write('r1'));
      await waitUntil(async () => (await allWrites(USER))[0]?.attemptCount === 1);
      expect(mockApi).toHaveBeenCalledTimes(1);
      await flush();
      jest.advanceTimersByTime(5 * 60_000);
      await waitUntil(async () => (await allWrites(USER)).length === 0);
      expect(mockApi).toHaveBeenCalledTimes(2);
      stop();
    } finally {
      jest.useRealTimers();
    }
  });
});

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
async function waitUntil(check: () => boolean | Promise<boolean>): Promise<void> {
  for (let i = 0; i < 200; i += 1) {
    if (await check()) return;
    await flush();
  }
  throw new Error('condition never became true');
}
