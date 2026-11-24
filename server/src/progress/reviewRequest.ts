import type { Queryable } from '../db/db.js';

type ReviewItemType = 'word' | 'grammar_item';

/** A request_id may only ever answer for the item it was first used on. Handled as a 409 by the error handler. */
export class ReviewRequestConflictError extends Error {
  readonly statusCode = 409;
  constructor() {
    super('request_id already used for another item');
  }
}

/**
 * Serializes concurrent requests that share a request_id, across item types (one lock namespace,
 * so a word and a grammar review racing on the same id cannot both pass the replay check).
 */
export async function lockReviewRequest(q: Queryable, learnerId: string, requestId: string) {
  await q.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [
    `review-request:${learnerId}:${requestId}`,
  ]);
}

/**
 * Returns the stored result when this request_id was already used for the same item, null when it
 * is new, and throws when it was used for a different item type or key.
 */
export async function findReviewReplay<T>(
  q: Queryable,
  learnerId: string,
  requestId: string,
  itemType: ReviewItemType,
  itemKey: string,
): Promise<T | null> {
  const { rows } = await q.query<{ item_type: string; item_key: string; result: T }>(
    `select item_type, item_key, result from progress_review_events
      where learner_id = $1 and request_id = $2`,
    [learnerId, requestId],
  );
  const stored = rows[0];
  if (!stored) return null;
  if (stored.item_type !== itemType || stored.item_key !== itemKey) {
    throw new ReviewRequestConflictError();
  }
  return stored.result;
}
