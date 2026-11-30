import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  backoffDelay,
  dueWrites,
  enqueue,
  markDone,
  markFailed,
  markInflight,
  markRetry,
  pendingCount,
  recoverInflight,
  subscribeOutbox,
  wipeAll,
  wipeUser,
  allWrites,
  type OutboxWriteType,
} from '../outbox';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const USER = 'user-a';
const write = (requestId: string, type: OutboxWriteType = 'reading_session', learnerId = 'l1') => ({
  requestId,
  type,
  method: 'POST' as const,
  path: `/v1/learners/${learnerId}/reading/sessions`,
  body: { request_id: requestId, ayahs_completed: 5 },
  learnerId,
  occurredAtUtc: '2026-11-19T10:00:00.000Z',
});

describe('outbox core', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('enqueues writes FIFO and dedupes by requestId', async () => {
    expect(await enqueue(USER, write('r1'))).toBe(1);
    expect(await enqueue(USER, write('r2', 'vocab_answer'))).toBe(2);
    expect(await enqueue(USER, write('r1'))).toBe(2); // duplicate ignored
    const queue = await allWrites(USER);
    expect(queue.map((w) => w.requestId)).toEqual(['r1', 'r2']);
    expect(queue[0]).toMatchObject({ status: 'pending', attemptCount: 0, learnerId: 'l1' });
  });

  it('isolates queues per account', async () => {
    await enqueue('user-a', write('r1'));
    await enqueue('user-b', write('r1'));
    expect(await pendingCount('user-a')).toBe(1);
    expect(await pendingCount('user-b')).toBe(1);
  });

  it('returns only due pending writes in creation order', async () => {
    await enqueue(USER, write('r1'));
    await enqueue(USER, write('r2'));
    await markRetry(USER, 'r1', 'offline');
    // r1 is now backed off into the future; only r2 is due.
    expect((await dueWrites(USER)).map((w) => w.requestId)).toEqual(['r2']);
    await markInflight(USER, 'r2');
    expect(await dueWrites(USER)).toEqual([]);
  });

  it('marks done removes, failed stops retries, and inflight recovers after a crash', async () => {
    await enqueue(USER, write('r1'));
    await enqueue(USER, write('r2'));
    await enqueue(USER, write('r3'));
    await markDone(USER, 'r1');
    await markFailed(USER, 'r2', '400 bad request');
    await markInflight(USER, 'r3');
    expect((await allWrites(USER)).find((w) => w.requestId === 'r1')).toBeUndefined();
    expect((await allWrites(USER)).find((w) => w.requestId === 'r2')).toMatchObject({
      status: 'failed',
      lastError: '400 bad request',
    });
    expect(await dueWrites(USER)).toEqual([]); // r3 inflight, not due
    await recoverInflight(USER);
    expect((await dueWrites(USER)).map((w) => w.requestId)).toEqual(['r3']);
  });

  it('backs off with increasing delays capped at 30 minutes', () => {
    expect(backoffDelay(1)).toBe(30_000);
    expect(backoffDelay(2)).toBe(60_000);
    expect(backoffDelay(3)).toBe(120_000);
    expect(backoffDelay(99)).toBe(30 * 60 * 1000);
  });

  it('wipes a single user or all users for privacy', async () => {
    await enqueue('user-a', write('r1'));
    await enqueue('user-b', write('r2'));
    await wipeUser('user-a');
    expect(await pendingCount('user-a')).toBe(0);
    expect(await pendingCount('user-b')).toBe(1);
    await wipeAll();
    expect(await pendingCount('user-b')).toBe(0);
  });

  it('notifies subscribers on queue changes', async () => {
    const listener = jest.fn();
    const unsub = subscribeOutbox(USER, listener);
    await enqueue(USER, write('r1'));
    await markDone(USER, 'r1');
    expect(listener).toHaveBeenCalledTimes(2);
    unsub();
    await enqueue(USER, write('r2'));
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('tolerates corrupt storage without crashing', async () => {
    await AsyncStorage.setItem('jariya.outbox:user-a', '{not json');
    expect(await allWrites(USER)).toEqual([]);
    expect(await dueWrites(USER)).toEqual([]);
  });
});

describe('concurrent changes to one queue', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('keeps every write queued at the same moment', async () => {
    await Promise.all(['a', 'b', 'c', 'd'].map((id) => enqueue(USER, write(id))));
    expect((await allWrites(USER)).map((w) => w.requestId).sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('does not lose a write queued while another is being removed', async () => {
    await enqueue(USER, write('sent'));
    await Promise.all([markDone(USER, 'sent'), enqueue(USER, write('new'))]);
    expect((await allWrites(USER)).map((w) => w.requestId)).toEqual(['new']);
  });

  it('records two failures at once without one undoing the other', async () => {
    await enqueue(USER, write('a'));
    await enqueue(USER, write('b'));
    await Promise.all([markRetry(USER, 'a', 'offline'), markFailed(USER, 'b', '400 bad')]);
    const queue = await allWrites(USER);
    expect(queue.find((w) => w.requestId === 'a')?.attemptCount).toBe(1);
    expect(queue.find((w) => w.requestId === 'b')?.status).toBe('failed');
  });
});
