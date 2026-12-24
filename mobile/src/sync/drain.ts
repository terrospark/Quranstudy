import { AppState, type AppStateStatus } from 'react-native';
import { queryClient } from '../api/queryClient';
import { api, ApiError } from '../api/client';
import { VOCAB_KEYS } from '../api/vocab';
import {
  dueWrites,
  keepsOrder,
  markDone,
  markFailed,
  markInflight,
  markRetry,
  nextAttemptTime,
  recoverInflight,
  subscribeOutbox,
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

let draining: Promise<DrainResult> | null = null;
let again = false;

/**
 * Send what is due. A call made while a drain is running does not start a second one, but it is
 * not dropped either: the running drain goes round once more, so a write queued mid-drain is sent.
 */
export async function drainOutbox(userId: string): Promise<DrainResult> {
  if (!userId) return { sent: 0, failed: 0, pausedForAuth: false, remaining: 0 };
  if (draining) {
    again = true;
    return draining;
  }
  draining = (async () => {
    const total: DrainResult = { sent: 0, failed: 0, pausedForAuth: false, remaining: 0 };
    do {
      again = false;
      const round = await drainOnce(userId);
      total.sent += round.sent;
      total.failed += round.failed;
      total.pausedForAuth = round.pausedForAuth;
      total.remaining = round.remaining;
    } while (again && !total.pausedForAuth);
    return total;
  })();
  try {
    return await draining;
  } finally {
    draining = null;
    again = false;
  }
}

async function drainOnce(userId: string): Promise<DrainResult> {
  const result: DrainResult = { sent: 0, failed: 0, pausedForAuth: false, remaining: 0 };
  await recoverInflight(userId);
  const queue = await dueWrites(userId);
  /** Learners whose journey write must be tried again first; their later ones wait for it. */
  const held = new Set<string>();
  for (const write of queue) {
    if (keepsOrder(write) && held.has(write.learnerId)) continue;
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
        if (keepsOrder(write)) held.add(write.learnerId);
      } else {
        await markFailed(userId, write.requestId, describe(error));
        result.failed += 1;
      }
    }
  }
  result.remaining = (await dueWrites(userId)).length;
  return result;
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
    ...[VOCAB_KEYS.summary, VOCAB_KEYS.words, VOCAB_KEYS.due, VOCAB_KEYS.path].map((key) => queryClient.invalidateQueries({ queryKey: [key, write.learnerId] })),
    queryClient.invalidateQueries({ queryKey: ['daily-plan', write.learnerId] }),
    queryClient.invalidateQueries({ queryKey: ['daily-portion', write.learnerId] }),
    queryClient.invalidateQueries({ queryKey: ['reviews-due', write.learnerId] }),
    queryClient.invalidateQueries({ queryKey: ['quran-lesson-progress', write.learnerId] }),
    queryClient.invalidateQueries({ queryKey: ['quran-lesson-unlocked', write.learnerId] }),
    queryClient.invalidateQueries({ queryKey: ['grammar-progress', write.learnerId] }),
    queryClient.invalidateQueries({ queryKey: ['teacher', 'journey', write.learnerId] }),
    queryClient.invalidateQueries({ queryKey: ['teacher', 'feed', write.learnerId] }),
  ]);
}

/** The longest wait before a waiting write is tried again while the app is open. */
const MAX_RETRY_WAIT_MS = 5 * 60_000;

/**
 * Keep the outbox moving while the app is open: drain on start and on returning to the
 * foreground, as soon as a new write is queued, and again when the earliest retry falls due.
 * Before, a save that failed offline waited until the app was next reopened. Returns an
 * unsubscribe function.
 */
export function startDrainOnActive(userId: string | null): () => void {
  if (!userId) return () => undefined;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  const clear = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
  const schedule = async () => {
    const at = await nextAttemptTime(userId);
    if (stopped) return;
    clear();
    if (at === null || AppState.currentState !== 'active') return;
    timer = setTimeout(run, Math.min(MAX_RETRY_WAIT_MS, Math.max(1_000, at - Date.now())));
  };
  const run = () => {
    if (stopped || AppState.currentState !== 'active') return;
    clear();
    void drainOutbox(userId).then((result) => {
      // An expired sign-in waits for the next foreground or new save, not a timer.
      if (!result.pausedForAuth) void schedule();
    });
  };
  run();
  const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
    if (state === 'active') run();
    else clear();
  });
  const unsub = subscribeOutbox(userId, () => {
    // Only a newly queued write starts a drain; the drain's own edits do not.
    void nextAttemptTime(userId).then((at) => {
      if (stopped || at === null) return;
      if (at <= Date.now()) run();
    });
  });
  return () => {
    stopped = true;
    clear();
    sub.remove();
    unsub();
  };
}
