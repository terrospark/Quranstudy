import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { drainOutbox } from '../drain';
import { allWrites, enqueue } from '../outbox';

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

  it('always attaches the request_id to the body for idempotency', async () => {
    await enqueue(USER, { ...write('r1'), body: { ayahs_completed: 5 } });
    mockApi.mockResolvedValue({ ok: true });
    await drainOutbox(USER);
    const init = mockApi.mock.calls[0][1] as { body: Record<string, unknown> };
    expect(init.body.request_id).toBe('r1');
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
