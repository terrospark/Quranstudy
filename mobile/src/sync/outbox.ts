import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Durable offline-write outbox. One queue per signed-in account stored in
 * AsyncStorage under `jariya.outbox:<userId>`. This is the single source of truth
 * for writes that happened while offline; React Query only holds UI/optimistic state.
 *
 * The queue never holds credentials. `userId` is part of the key so a shared family
 * phone can never replay one account's writes under another account's session.
 */

export type OutboxStatus = 'pending' | 'inflight' | 'failed';

/**
 * Write types the outbox knows how to replay. Every entry must be server-idempotent by
 * request_id. Tier A already was; Tier B endpoints gained a generic replay ledger
 * (server/src/progress/replay.ts + migration 20261124000001_offline_replay_events.sql).
 */
export type OutboxWriteType =
  | 'reading_session'
  | 'vocab_exercise'
  | 'vocab_word_review'
  | 'vocab_answer'
  | 'reading_time'
  | 'daily_portion_log'
  | 'daily_portion_done'
  // Server-idempotent by request_id, and by slot and day.
  | 'daily_portion_adhkar'
  | 'vocab_exposure'
  | 'hifz_review'
  | 'grammar_item_review'
  | 'plan_activity'
  // Naturally idempotent: the server upserts lesson_progress and uses fixed review ids.
  | 'quran_lesson_complete'
  // Teacher Engine idempotent writes backed by offline_replay_events.
  | 'teacher_session_complete'
  | 'teacher_queue_word'
  | 'teacher_slate'
  | 'teacher_journey_ayah';

export interface QueuedWrite {
  /** Same value sent to the server as `request_id` — the idempotency key. */
  requestId: string;
  type: OutboxWriteType;
  /** API path relative to the base URL, e.g. `/v1/learners/l1/reading/sessions`. */
  path: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** JSON-serialisable request body, already in the shape `api()` expects. */
  body: unknown;
  learnerId: string;
  /** When the action actually happened (ISO UTC) — for display/ordering only. */
  occurredAtUtc: string;
  createdAt: string;
  attemptCount: number;
  nextAttemptAt: string;
  status: OutboxStatus;
  lastError?: string;
}

const PREFIX = 'jariya.outbox:';
const keyFor = (userId: string) => `${PREFIX}${userId}`;

const nowIso = () => new Date().toISOString();

/** Backoff after a retryable failure: 30s, 1m, 2m, 4m … capped at 30m. */
export function backoffDelay(attemptCount: number): number {
  const step = Math.min(Math.max(attemptCount, 1), 7);
  return Math.min(30 * 1000 * 2 ** (step - 1), 30 * 60 * 1000);
}

function parseQueue(raw: string | null): QueuedWrite[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedWrite[]) : [];
  } catch {
    return [];
  }
}

async function readQueue(userId: string): Promise<QueuedWrite[]> {
  return parseQueue(await AsyncStorage.getItem(keyFor(userId)));
}

async function writeQueue(userId: string, queue: QueuedWrite[]): Promise<void> {
  if (queue.length === 0) {
    await AsyncStorage.removeItem(keyFor(userId));
  } else {
    await AsyncStorage.setItem(keyFor(userId), JSON.stringify(queue));
  }
  emit(userId);
}


/**
 * Each change reads the whole queue, edits it and writes it back. Two changes running together
 * (a save queued while another is being sent, two saves failing at once) would each write their
 * own copy and the later one would erase the other's edit, losing a save. Changes to one
 * account's queue therefore run one after another.
 */
const chains = new Map<string, Promise<unknown>>();
function update<T>(userId: string, change: (queue: QueuedWrite[]) => { queue: QueuedWrite[] | null; result: T }): Promise<T> {
  const run = (chains.get(userId) ?? Promise.resolve()).then(async () => {
    const { queue, result } = change(await readQueue(userId));
    if (queue) await writeQueue(userId, queue);
    return result;
  });
  const settled = run.catch(() => undefined);
  chains.set(userId, settled);
  void settled.then(() => {
    if (chains.get(userId) === settled) chains.delete(userId);
  });
  return run;
}

/**
 * Add a write to the queue. A write with a requestId already present is a no-op
 * (dedupe on double taps / re-enqueue). Returns the queue length for that account.
 */
export async function enqueue(
  userId: string,
  write: Omit<QueuedWrite, 'createdAt' | 'attemptCount' | 'nextAttemptAt' | 'status'>,
): Promise<number> {
  return update(userId, (queue) => {
    if (queue.some((w) => w.requestId === write.requestId)) return { queue: null, result: queue.length };
    queue.push({
      ...write,
      createdAt: nowIso(),
      attemptCount: 0,
      nextAttemptAt: nowIso(),
      status: 'pending',
    });
    return { queue, result: queue.length };
  });
}

/**
 * Finished ayat of the journey must arrive in the order they were finished: the server refuses an
 * ayah whose one before it has not arrived, and a refused write is given up.
 */
export const keepsOrder = (w: QueuedWrite): boolean => w.type === 'teacher_journey_ayah';

/**
 * Waiting writes with the moment each may be tried. One that keeps order waits for every earlier
 * one of the same Learner. The queue is in order of creation.
 */
function waiting(queue: readonly QueuedWrite[]): { write: QueuedWrite; at: number }[] {
  const line = new Map<string, number>();
  return queue
    .filter((w) => w.status === 'pending')
    .map((write) => {
      const own = Date.parse(write.nextAttemptAt);
      if (!keepsOrder(write)) return { write, at: own };
      const at = Math.max(own, line.get(write.learnerId) ?? 0);
      line.set(write.learnerId, at);
      return { write, at };
    });
}

/** Writes ready to send now: pending, not waiting for a retry. FIFO by creation. */
export async function dueWrites(userId: string): Promise<QueuedWrite[]> {
  const now = Date.now();
  const queue = await readQueue(userId);
  return waiting(queue)
    .filter((w) => w.at <= now)
    .map((w) => w.write)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
}

export async function markInflight(userId: string, requestId: string): Promise<void> {
  await update(userId, (queue) => ({
    queue: queue.map((w) => (w.requestId === requestId ? { ...w, status: 'inflight' as const } : w)),
    result: undefined,
  }));
}

/** Permanently remove a write after the server accepted it (fresh or replay). */
export async function markDone(userId: string, requestId: string): Promise<void> {
  await update(userId, (queue) => ({ queue: queue.filter((w) => w.requestId !== requestId), result: undefined }));
}

/** Retryable failure: bump attempt count and schedule the next try. */
export async function markRetry(
  userId: string,
  requestId: string,
  error: string,
): Promise<void> {
  await update(userId, (queue) => ({
    queue: queue.map((w) => {
      if (w.requestId !== requestId) return w;
      const attemptCount = w.attemptCount + 1;
      return {
        ...w,
        status: 'pending' as const,
        attemptCount,
        nextAttemptAt: new Date(Date.now() + backoffDelay(attemptCount)).toISOString(),
        lastError: error,
      };
    }),
    result: undefined,
  }));
}

/** Permanent failure (4xx): stop retrying, keep the item for the user to see. */
export async function markFailed(userId: string, requestId: string, error: string): Promise<void> {
  await update(userId, (queue) => ({
    queue: queue.map((w) => (w.requestId === requestId ? { ...w, status: 'failed' as const, lastError: error } : w)),
    result: undefined,
  }));
}

/** Recover writes left `inflight` by a crash: they are safe to retry (server dedupes). */
export async function recoverInflight(userId: string): Promise<void> {
  await update(userId, (queue) => ({
    queue: queue.map((w) => (w.status === 'inflight' ? { ...w, status: 'pending' as const } : w)),
    result: undefined,
  }));
}

/** When the next waiting write may be tried (ms since epoch), or null when nothing is waiting. */
export async function nextAttemptTime(userId: string): Promise<number | null> {
  const times = waiting(await readQueue(userId)).map((w) => w.at);
  return times.length ? Math.min(...times) : null;
}

export async function allWrites(userId: string): Promise<QueuedWrite[]> {
  return readQueue(userId);
}

export async function pendingCount(userId: string): Promise<number> {
  return (await readQueue(userId)).length;
}

/** Privacy: wipe one account's queue, or every queue (account deletion / full reset). */
export async function wipeUser(userId: string): Promise<void> {
  await update(userId, () => ({ queue: null, result: undefined }));
  await AsyncStorage.removeItem(keyFor(userId));
  emit(userId);
}

export async function wipeAll(): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  const outboxKeys = keys.filter((k) => k.startsWith(PREFIX));
  if (outboxKeys.length) await AsyncStorage.multiRemove(outboxKeys);
  for (const key of outboxKeys) emit(key.slice(PREFIX.length));
}

// --- Tiny pub/sub so the UI can show a pending-changes badge -------------------

type Listener = () => void;
const listeners = new Map<string, Set<Listener>>();

function emit(userId: string): void {
  listeners.get(userId)?.forEach((fn) => fn());
}

export function subscribeOutbox(userId: string, listener: Listener): () => void {
  if (!listeners.has(userId)) listeners.set(userId, new Set());
  listeners.get(userId)!.add(listener);
  return () => listeners.get(userId)?.delete(listener);
}
