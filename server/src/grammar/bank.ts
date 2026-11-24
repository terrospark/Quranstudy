import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

/** Topic ids: lowercase words joined by hyphens. */
const topicId = z.string().regex(/^[a-z-]{1,30}$/);
/** Hand-authored item ids: `<topic>.<nn>`; the topic prefix is checked against `topic` on load. */
const itemId = z.string().regex(/^[a-z-]+\.\d{2}$/);

const text = (max: number) => z.string().min(1).max(max);
const example = z.object({ arabic: text(120), english: text(160) });

const topicSchema = z.object({
  id: topicId,
  level: z.enum(['beginner', 'intermediate']),
  order: z.number().int().positive(),
  title: text(60),
  arabicTerm: text(60),
  transliteration: text(60),
  rule: text(800),
  examples: z.tuple([example, example]),
});

const topicsFileSchema = z.object({
  version: z.number().int().positive(),
  topics: z.array(topicSchema).min(1),
});

/** Quran items are limited to chapter 1 and chapters 78-114 (short surahs). */
const sourceSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('invented') }),
  z.object({
    kind: z.literal('quran'),
    chapter: z
      .number()
      .int()
      .refine((c) => c === 1 || (c >= 78 && c <= 114), 'chapter must be 1 or 78-114'),
    verse: z.number().int().min(1).max(286),
  }),
]);

const base = {
  id: itemId,
  topic: topicId,
  prompt: text(300),
  explanation: text(600),
  source: sourceSchema,
};

const options = z
  .array(text(80))
  .min(2)
  .max(4)
  .refine((o) => new Set(o).size === o.length, 'options must be distinct');

const answerInRange = (len: number, answer: number) => answer < len;

const itemSchema = z.discriminatedUnion('type', [
  z
    .object({
      ...base,
      type: z.literal('multiple_choice'),
      arabic: text(200).optional(),
      options,
      answer: z.number().int().min(0),
    })
    .refine((i) => answerInRange(i.options.length, i.answer), {
      message: 'answer is out of range',
      path: ['answer'],
    }),
  z
    .object({
      ...base,
      type: z.literal('tap_word'),
      words: z.array(text(40)).min(2).max(12),
      answer: z.number().int().min(0),
    })
    .refine((i) => answerInRange(i.words.length, i.answer), {
      message: 'answer is out of range',
      path: ['answer'],
    }),
  z
    .object({
      ...base,
      type: z.literal('choose_ending'),
      arabic: text(200),
      options,
      answer: z.number().int().min(0),
    })
    .refine((i) => answerInRange(i.options.length, i.answer), {
      message: 'answer is out of range',
      path: ['answer'],
    }),
  z.object({
    ...base,
    type: z.literal('build_sentence'),
    english: text(200),
    tokens: z.array(text(40)).min(2).max(12),
  }),
  z
    .object({
      ...base,
      type: z.literal('find_root'),
      word: text(40),
      options,
      answer: z.number().int().min(0),
    })
    .refine((i) => answerInRange(i.options.length, i.answer), {
      message: 'answer is out of range',
      path: ['answer'],
    }),
]);

export type GrammarLevel = 'beginner' | 'intermediate';
export type GrammarTopic = z.infer<typeof topicSchema>;
export type GrammarSource = z.infer<typeof sourceSchema>;
export type GrammarItem = z.infer<typeof itemSchema>;
export type GrammarBank = { version: number; topics: GrammarTopic[]; items: GrammarItem[] };

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8'));
}

/**
 * Loads and validates the grammar bank: `topics.json` (`{ version, topics }`) plus every
 * `items/*.json` (each an array of items) under `dir`
 * (default server/content/grammar/).
 */
export function loadGrammarBank(
  dir: URL | string = new URL('../../content/grammar/', import.meta.url),
): GrammarBank {
  const root = typeof dir === 'string' ? dir : fileURLToPath(dir);
  const { version, topics } = topicsFileSchema.parse(readJson(join(root, 'topics.json')));

  const topicIds = topics.map((t) => t.id);
  const dupTopic = topicIds.find((x, i) => topicIds.indexOf(x) !== i);
  if (dupTopic) throw new Error(`Duplicate topic id in grammar bank: ${dupTopic}`);

  const itemsDir = join(root, 'items');
  const files = readdirSync(itemsDir)
    .filter((f) => f.endsWith('.json'))
    .sort();
  const items = files.flatMap((f) => z.array(itemSchema).parse(readJson(join(itemsDir, f))));

  const known = new Set(topicIds);
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.id)) throw new Error(`Duplicate item id in grammar bank: ${item.id}`);
    seen.add(item.id);
    if (!known.has(item.topic)) {
      throw new Error(`Item ${item.id} references unknown topic: ${item.topic}`);
    }
    if (item.id.slice(0, item.id.lastIndexOf('.')) !== item.topic) {
      throw new Error(`Item id ${item.id} does not start with its topic: ${item.topic}`);
    }
  }
  return { version, topics, items };
}

export type GrammarOutcome = { correctFirstTry: boolean; usedHint: boolean };

/**
 * Maps a Grammar Item outcome to a Review rating. Wrong on the first try is `again`; right
 * after opening the hint is `hard`; right first try is `good`. Never `easy`. Later retries
 * do not change the rating, so the client only reports the first-try outcome.
 */
export function gradeGrammarAnswer(o: GrammarOutcome): 'again' | 'hard' | 'good' {
  if (!o.correctFirstTry) return 'again';
  return o.usedHint ? 'hard' : 'good';
}
