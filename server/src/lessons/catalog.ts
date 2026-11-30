import { readFileSync } from 'node:fs';
import { z } from 'zod';

const id = z.string().regex(/^[a-z0-9_.-]{1,64}$/);
const audio = z
  .url({ protocol: /^https$/ })
  .nullable()
  .describe('URL of the audio clip; null until recorded');

const item = z.object({
  id,
  glyph: z.string().min(1).max(20),
  name: z.string().min(1).max(60),
  transliteration: z.string().max(30),
  audio,
});

const lesson = z.object({
  id,
  title: z.string().min(1).max(80),
  description: z.string().max(300),
  items: z.array(item).min(1).max(40),
});

const unit = z.object({
  id: z.string().regex(/^[a-z0-9_]{1,30}$/),
  title: z.string().min(1).max(60),
  description: z.string().max(300),
  lessons: z.array(lesson).min(1),
});

export const catalogSchema = z.object({
  version: z.number().int().positive(),
  placeholder: z.boolean().optional(),
  note: z.string().optional(),
  units: z.array(unit).min(1),
});

export type LessonCatalog = z.infer<typeof catalogSchema>;

/** Loads and validates the Qaida lesson catalog (server/content/qaida.json). */
export function loadCatalog(
  path: URL | string = new URL('../../content/qaida.json', import.meta.url),
): LessonCatalog {
  const catalog = catalogSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
  const ids = catalog.units.flatMap((u) => u.lessons.map((l) => l.id));
  const dup = ids.find((x, i) => ids.indexOf(x) !== i);
  if (dup) throw new Error(`Duplicate lesson id in catalog: ${dup}`);
  return catalog;
}

/** Badge keys earned from completed lessons. */
export function lessonBadges(catalog: LessonCatalog, completed: ReadonlySet<string>): string[] {
  const badges: string[] = [];
  if (completed.size > 0) badges.push('first_lesson');
  for (const u of catalog.units) {
    if (u.lessons.every((l) => completed.has(l.id))) badges.push(`unit_${u.id}`);
  }
  return badges;
}

/** Badge keys earned from a daily portion streak. */
export function streakBadges(current: number): string[] {
  return [3, 7, 30, 100].filter((n) => current >= n).map((n) => `streak_${n}`);
}
