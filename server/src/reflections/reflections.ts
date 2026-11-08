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

/** The reflection for a 'YYYY-MM-DD' date: rotates daily from 2026-01-01. */
export function reflectionFor(list: Reflections, date: string): { from: string; to: string } {
  const [y, m, d] = date.split('-').map(Number);
  const days = Math.round((Date.UTC(y!, m! - 1, d!) - EPOCH_MS) / 86_400_000);
  const n = list.entries.length;
  const e = list.entries[((days % n) + n) % n]!;
  return { from: e.from, to: e.to ?? e.from };
}
