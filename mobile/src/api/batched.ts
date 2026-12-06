/**
 * Answers fetched ahead in one POST /v1/batch (see warmToday), waiting for the GET that asks for them.
 * `api()` takes each one once; a path nobody asks for within a few seconds is fetched afresh later.
 * No imports, so the api client can use it without a cycle.
 */
export interface BatchedAnswer {
  status: number;
  body: unknown;
}

/** Long enough for start-up to ask, short enough that a later refetch never gets an old answer. */
const KEEP_MS = 15_000;

const waiting = new Map<string, { at: number; answer: Promise<BatchedAnswer | undefined> }>();

export function expectBatched(paths: string[], results: Promise<Record<string, BatchedAnswer> | undefined>, now = Date.now()): void {
  for (const path of paths) {
    waiting.set(path, { at: now, answer: results.then((r) => r?.[path], () => undefined) });
  }
}

export function takeBatched(path: string, now = Date.now()): Promise<BatchedAnswer | undefined> | undefined {
  const w = waiting.get(path);
  if (!w) return undefined;
  waiting.delete(path);
  return now - w.at <= KEEP_MS ? w.answer : undefined;
}

export function forgetBatched(): void {
  waiting.clear();
}
