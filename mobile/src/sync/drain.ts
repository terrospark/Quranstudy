import { AppState, type AppStateStatus } from 'react-native';
import { queryClient } from '../api/queryClient';
import { api, ApiError } from '../api/client';
import {
  dueWrites,
  markDone,
  markFailed,
  markInflight,
  markRetry,
  recoverInflight,
  type QueuedWrite,
} from './outbox';

/**
 * Drains the durable outbox to the server. Writes are sent sequentially (FIFO) —
 * order matters for flows like introduce → review. The server's request_id
 * dedupe (UNIQUE + advisory locks) is the final safety net for replays.
 */

export interface DrainResult {
  sent: number;
  failed: number;
  pausedForAuth: boolean;
  remaining: number;
}

let draining = false;

export async function drainOutbox(userId: string): Promise<DrainResult> {
  const result: DrainResult = { sent: 0, failed: 0, pausedForAuth: false, remaining: 0 };
  if (draining || !userId) return result;
  draining = true;
  try {
    await recoverInflight(userId);
    let queue = await dueWrites(userId);
    for (const write of queue) {
      await markInflight(userId, write.requestId);
      try {
        await send(write);
        await markDone(userId, write.requestId);
        result.sent += 1;
        invalidateFor(write);
      } catch (error) {
        if (isPermanentAuth(error)) {
          await markRetry(userId, write.requestId, 'auth');
          result.pausedForAuth = true;
          break; // never keep sending under a rejected/expired token
        }
        if (isRetryable(error)) {
          await markRetry(userId, write.requestId, describe(error));
        } else {
          await markFailed(userId, write.requestId, describe(error));
          result.failed += 1;
        }
      }
    }
    result.remaining = (await dueWrites(userId)).length;
    return result;
  } finally {
    draining = false;
  }
}

async function send(write: QueuedWrite): Promise<void> {
  // The idempotency key must always travel with the body, even if a caller
  // forgot to include it — the server keys dedupe off this field.
  const body = typeof write.body === 'object' && write.body !== null
    ? { ...(write.body as Record<string, unknown>), request_id: write.requestId }
    : write.body;
  await api(write.path, { method: write.method, body });
}

function isRetryable(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true;
  if (error.status === 0) return error.code === 'offline'; // transport/timeout
  // Timeout, too early, rate limited: the server asks to try again, so the write is kept.
  if (error.status === 408 || error.status === 425 || error.status === 429) return true;
  return error.status >= 500;
}

function isPermanentAuth(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

const describe = (error: unknown) =>
  error instanceof ApiError ? `${error.status} ${error.code}: ${error.message}` : String(error);

function invalidateFor(write: QueuedWrite): void {
  void Promise.all([
    queryClient.invalidateQueries({ queryKey: ['habits-dashboard', write.learnerId] }),
    queryClient.invalidateQueries({ queryKey: ['review-stats', write.learnerId] }),
    queryClient.invalidateQueries({ queryKey: ['vocab', write.learnerId] }),
    queryClient.invalidateQueries({ queryKey: ['daily-plan', write.learnerId] }),
  ]);
}

/** Wire a background drain trigger. Returns an unsubscribe function. */
export function startDrainOnActive(userId: string | null): () => void {
  const run = () => {
    if (userId && AppState.currentState === 'active') void drainOutbox(userId);
  };
  run();
  const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
    if (state === 'active') run();
  });
  return () => sub.remove();
}
