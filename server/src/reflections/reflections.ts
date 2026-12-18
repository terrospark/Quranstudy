import { readFileSync } from 'node:fs';
import { z } from 'zod';

const key = z.string().regex(/^[1-9]\d{0,2}:[1-9]\d{0,2}$/);

const entry = z.object({ from: key, to: key.optional() }).refine(
  (e) => {
    if (!e.to) return true;
    const [fs, fa] = e.from.split(':').map(Number);
    const [ts, ta] = e.to.split(':').map(Number);
    return fs === ts && ta! >= fa! && ta! - fa! + 1 <= 5;
  },
  { message: 'to must be in the same surah, not before from, spanning at most 5 ayahs' },
);

export const reflectionsSchema = z.object({
  version: z.number().int().positive(),
  placeholder: z.boolean().optional(),
  note: z.string().optional(),
  entries: z.array(entry).min(1),
});

export type Reflections = z.infer<typeof reflectionsSchema>;

/** Loads and validates the curated reflection list (server/content/reflections.json). */
export function loadReflections(
  path: URL | string = new URL('../../content/reflections.json', import.meta.url),
): Reflections {
  return reflectionsSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
}

const EPOCH_MS = Date.UTC(2026, 0, 1);

/** A small seeded random generator (mulberry32): the same seed always gives the same numbers. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The order of entry indexes for one cycle: a Fisher–Yates shuffle seeded by the cycle number. */
function shuffled(n: number, cycle: number): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  const random = mulberry32(cycle * 2654435761 + 0x9e3779b9);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
}

/**
 * The entry order for a cycle, with no repeat across the seam: if the cycle would open with the
 * entry the previous cycle closed on, its first two are swapped (with three or more entries the
 * swap never touches the last one, so the check against the previous cycle stays true). Two
 * entries simply alternate.
 */
function cycleOrder(n: number, cycle: number): number[] {
  if (n <= 2) return Array.from({ length: n }, (_, i) => i);
  const order = shuffled(n, cycle);
  if (order[0] === shuffled(n, cycle - 1)[n - 1]) [order[0], order[1]] = [order[1]!, order[0]!];
  return order;
}

/**
 * The reflection for a 'YYYY-MM-DD' date. Every entry is shown once per cycle of `n` days (counted
 * from 2026-01-01), in an order shuffled afresh each cycle; the same date gives the same reflection
 * for everyone, and no entry is shown two days running.
 *
 * The app works the same pick out on the phone (mobile/src/api/reflectionOfDay.ts, with a copy of
 * the list in mobile/src/api/reflections.json), so Today shows it at once: change both together.
 * mobile/src/api/__tests__/reflectionOfDay.test.ts checks the list and these picks match.
 */
export function reflectionFor(list: Reflections, date: string): { from: string; to: string } {
  const [y, m, d] = date.split('-').map(Number);
  const days = Math.round((Date.UTC(y!, m! - 1, d!) - EPOCH_MS) / 86_400_000);
  const n = list.entries.length;
  const cycle = Math.floor(days / n);
  const e = list.entries[cycleOrder(n, cycle)[days - cycle * n]!]!;
  return { from: e.from, to: e.to ?? e.from };
}
