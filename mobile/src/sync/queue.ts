import { ApiError } from '../api/client';
import { currentUserId } from './identity';
import { enqueue, type OutboxWriteType } from './outbox';

/**
 * Runs a write now; if the device is offline, durably queues it instead and
 * returns a caller-supplied local fallback. Online writes and real server errors
 * behave exactly as before — only `ApiError(0,'offline')` is intercepted.
 */
export async function writeOrQueue<T>(
  write: {
    type: OutboxWriteType;
    path: string;
    method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body: Record<string, unknown>;
    learnerId: string;
    occurredAtUtc?: string;
    requestId: string;
  },
  send: () => Promise<T>,
  offlineFallback: T,
): Promise<{ result: T; queued: boolean }> {
  try {
    return { result: await send(), queued: false };
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== 'offline') throw error;
    const userId = await currentUserId();
    if (!userId) throw error; // no account to scope the queue to; let the caller surface it
    await enqueue(userId, {
      requestId: write.requestId,
      type: write.type,
      path: write.path,
      method: write.method,
      body: write.body,
      learnerId: write.learnerId,
      occurredAtUtc: write.occurredAtUtc ?? new Date().toISOString(),
    });
    return { result: offlineFallback, queued: true };
  }
}

export { createRequestId } from './id';
