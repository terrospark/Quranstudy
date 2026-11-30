import type { Queryable } from '../db/db.js';

/**
 * Generic idempotency ledger for the durable outbox (QHVLE offline sync, Tier B).
 *
 * An endpoint that can be replayed wraps its mutation in `withReplay`:
 *
 *   const result = await withReplay(q, {
 *     learnerId, requestId: b.request_id, endpoint: 'reading-time',
 *     mutate: async () => { ...do the write...; return responseBody; },
 *   });
 *   if (result.replayed) return reply.code(200).send(result.value);
 *   return reply.code(201).send(result.value);
 *
 * An advisory lock keyed on the request id serializes concurrent replays; the UNIQUE
 * constraint on (learner_id, request_id) is the final safety net (a raced insert is caught
 * and the stored result re-read). When `requestId` is undefined the mutation runs straight
 * through, so callers that don't use offline sync keep the exact original behavior.
 */

export interface ReplayResult<T> {
  value: T;
  replayed: boolean;
}

export interface ReplayOptions<T> {
  q: Queryable;
  learnerId: string;
  requestId: string | undefined;
  endpoint: string;
  mutate: () => Promise<T>;
}

export async function withReplay<T>({
  q,
  learnerId,
  requestId,
  endpoint,
  mutate,
}: ReplayOptions<T>): Promise<ReplayResult<T>> {
  if (!requestId) return { value: await mutate(), replayed: false };

  // Serialize replays of the same logical action across concurrent devices/requests.
  await q.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [
    `offline-replay:${learnerId}:${requestId}`,
  ]);

  const { rows: prior } = await q.query<{ result: T }>(
    `select result from offline_replay_events where learner_id = $1 and request_id = $2`,
    [learnerId, requestId],
  );
  if (prior[0]) return { value: prior[0].result, replayed: true };

  const value = await mutate();
  const json = JSON.stringify(value ?? null);
  try {
    await q.query(
      `insert into offline_replay_events (learner_id, request_id, endpoint, result)
       values ($1, $2, $3, $4::jsonb)
       on conflict (learner_id, request_id) do nothing`,
      [learnerId, requestId, endpoint, json],
    );
  } catch {
    // A concurrent transaction won the UNIQUE race. Re-read its stored result so both
    // callers return the identical body and only one mutation took effect.
    const { rows: raced } = await q.query<{ result: T }>(
      `select result from offline_replay_events where learner_id = $1 and request_id = $2`,
      [learnerId, requestId],
    );
    if (raced[0]) return { value: raced[0].result, replayed: true };
    throw new Error('offline replay ledger insert failed');
  }
  return { value, replayed: false };
}
