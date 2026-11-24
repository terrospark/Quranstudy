import { describe, expect, it, vi } from 'vitest';
import { grammarItemSchema, type GrammarItem } from '../../src/grammar/bank.js';
import {
  createCorpusItemSource,
  generateCorpusItems,
  type CorpusWordRow,
} from '../../src/grammar/corpusItems.js';
import { bwToArabic, parseCorpus, type CorpusSegment } from '../../src/roots/corpus.js';
import type { Db } from '../../src/db/db.js';
import { MINI_CORPUS } from '../roots/helpers.js';

const stem = (form: string, ...features: string[]): CorpusSegment => ({
  form,
  tag: features.find((f) => f.startsWith('POS:'))?.slice(4) ?? 'N',
  features: ['STEM', ...features],
});
const prefix = (form: string, feature: string): CorpusSegment => ({
  form,
  tag: 'P',
  features: ['PREFIX', feature],
});
const row = (location: string, ...segments: CorpusSegment[]): CorpusWordRow => {
  const [chapter, verse] = location.split(':').map(Number);
  return { location, chapter: chapter!, verse: verse!, segments };
};
const topicItems = (items: GrammarItem[], topic: string) => items.filter((i) => i.topic === topic);
const option = (item: GrammarItem, i = (item as { answer: number }).answer) =>
  (item as { options: string[] }).options[i];

describe('generateCorpusItems', () => {
  it('generates a cases choose_ending item for a word with a visible kasra', () => {
    const items = generateCorpusItems([row('1:2:3', stem('rab~i', 'POS:N', 'M', 'GEN'))]);
    const [item] = topicItems(items, 'cases');
    expect(topicItems(items, 'cases')).toHaveLength(1);
    expect(item).toMatchObject({
      type: 'choose_ending',
      id: 'q.cases.1:2:3',
      source: { kind: 'quran', chapter: 1, verse: 2 },
    });
    expect(option(item!)).toBe(bwToArabic('rab~i'));
    expect((item as { options: string[] }).options.slice().sort()).toEqual(
      [bwToArabic('rab~u'), bwToArabic('rab~a'), bwToArabic('rab~i')].sort(),
    );
    expect(item!.explanation).toMatch(/kasra/);
    expect(item!.explanation).toMatch(/majrūr/);
  });

  it('keeps tanwin endings in the distractors', () => {
    const [item] = topicItems(
      generateCorpusItems([row('1:2:3', stem('kitaAbN', 'POS:N', 'M', 'NOM', 'INDEF'))]),
      'cases',
    );
    expect((item as { options: string[] }).options).toEqual(
      ['kitaAbN', 'kitaAbF', 'kitaAbK'].map(bwToArabic),
    );
    expect((item as { answer: number }).answer).toBe(0);
  });

  it('keeps clitics around the stem in every option', () => {
    const [item] = topicItems(
      generateCorpusItems([
        row('1:2:3', prefix('bi', 'bi+'), stem('rab~i', 'POS:N', 'M', 'GEN'), {
          form: 'hi',
          tag: 'PRON',
          features: ['SUFFIX', 'PRON:3MS'],
        }),
      ]),
      'cases',
    );
    expect(option(item!)).toBe(bwToArabic('birab~ihi'));
    expect((item as { arabic: string }).arabic).toBe(
      `${bwToArabic('birab~')}____${bwToArabic('hi')}`,
    );
  });

  it('skips words without a visible case ending', () => {
    const items = generateCorpusItems([
      row('1:1:1', stem('kitaAbo', 'POS:N', 'M', 'NOM')),
      row('1:1:2', stem('kitaAb', 'POS:N', 'M', 'NOM')),
      row('1:1:3', stem('maEaA', 'POS:N', 'M', 'ACC')),
      row('1:1:4', stem('kitaAba', 'POS:N', 'M')),
    ]);
    expect(topicItems(items, 'cases')).toEqual([]);
  });

  it('skips a case item when the visible vowel does not match the case', () => {
    // sound masculine plural genitive ends in a fatha (-ina), not a kasra
    const items = generateCorpusItems([row('1:1:1', stem('Ea`lamiyna', 'POS:N', 'MP', 'GEN'))]);
    expect(topicItems(items, 'cases')).toEqual([]);
  });

  it('skips words outside chapters 1 and 78-114', () => {
    const word = (loc: string) => row(loc, stem('rab~i', 'POS:N', 'M', 'GEN'));
    const items = generateCorpusItems([
      word('2:1:1'),
      word('77:1:1'),
      word('78:1:1'),
      word('114:1:1'),
      word('1:1:1'),
    ]);
    const chapters = new Set(items.map((i) => (i.source.kind === 'quran' ? i.source.chapter : 0)));
    expect([...chapters].sort((a, b) => a - b)).toEqual([1, 78, 114]);
  });

  it('builds ids like q.<topic>.<location>', () => {
    const items = generateCorpusItems([
      row('1:1:1', stem('rab~i', 'POS:N', 'MS', 'GEN')),
      row('1:2:1', stem('yaktubu', 'POS:V', 'IMPF', '3MS')),
    ]);
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) expect(item.id).toBe(`q.${item.topic}.${item.id.split('.')[2]}`);
    expect(items.map((i) => i.id)).toContain('q.verb-tenses.1:2:1');
    expect(items.map((i) => i.id)).toContain('q.number.1:1:1');
  });

  it('makes at most one item per topic and location', () => {
    const items = generateCorpusItems([
      row('1:1:1', stem('rab~i', 'POS:N', 'MS', 'GEN', 'INDEF')),
      row('1:1:2', prefix('Al', 'Al+'), stem('kitaAbi', 'POS:N', 'MS', 'GEN')),
    ]);
    const ids = items.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('caps each topic at 40, taking the first 40 by location', () => {
    const rows = Array.from({ length: 50 }, (_, i) =>
      row(`114:${i + 1}:1`, stem('rab~i', 'POS:N', 'MS', 'GEN')),
    );
    const items = generateCorpusItems([...rows].reverse());
    for (const topic of ['word-types', 'gender', 'number', 'cases']) {
      const ids = topicItems(items, topic).map((i) => i.id);
      expect(ids).toHaveLength(40);
      expect(ids[0]).toBe(`q.${topic}.114:1:1`);
      // numeric order: verse 2 sorts before verse 10
      expect(ids[1]).toBe(`q.${topic}.114:2:1`);
      expect(ids[39]).toBe(`q.${topic}.114:40:1`);
    }
  });

  it('is deterministic', () => {
    const rows = parseCorpus(MINI_CORPUS).map((w) => ({
      location: w.location,
      chapter: w.chapter,
      verse: w.verse,
      segments: w.segments,
    }));
    expect(generateCorpusItems(rows)).toEqual(generateCorpusItems([...rows].reverse()));
    expect(generateCorpusItems(rows)).toEqual(generateCorpusItems(rows));
  });

  it('asks the right question for each topic', () => {
    const items = generateCorpusItems([
      row('1:1:1', stem('kitaAbN', 'POS:N', 'FS', 'NOM', 'INDEF')),
      row('1:1:2', prefix('Al', 'Al+'), stem('rajuli', 'POS:N', 'MD', 'GEN')),
      row('1:1:3', stem('katabo', 'POS:V', 'PERF', '3MS')),
      row('1:1:4', stem('min', 'POS:P')),
      row('1:1:5', stem('ya', 'POS:V', 'IMPF', '3MS')),
      row('1:1:6', stem('{ktub', 'POS:V', 'IMPV', '2MS')),
    ]);
    const answerOf = (id: string) => {
      const item = items.find((i) => i.id === id);
      expect(item, id).toBeDefined();
      return option(item!);
    };
    expect(answerOf('q.word-types.1:1:1')).toBe('Noun');
    expect(answerOf('q.word-types.1:1:3')).toBe('Verb');
    expect(answerOf('q.word-types.1:1:4')).toBe('Particle');
    expect(answerOf('q.definite-indefinite.1:1:1')).toBe('Indefinite');
    expect(answerOf('q.definite-indefinite.1:1:2')).toBe('Definite');
    expect(answerOf('q.gender.1:1:1')).toBe('Feminine');
    expect(answerOf('q.gender.1:1:2')).toBe('Masculine');
    expect(answerOf('q.number.1:1:2')).toBe('Dual');
    expect(answerOf('q.verb-tenses.1:1:3')).toBe('Past');
    expect(answerOf('q.verb-tenses.1:1:5')).toBe('Present');
    expect(answerOf('q.verb-tenses.1:1:6')).toBe('Command');
    // verbs get no noun-only topics
    expect(items.map((i) => i.id)).not.toContain('q.gender.1:1:3');
    expect(items.map((i) => i.id)).not.toContain('q.cases.1:1:3');
  });

  it('skips word-types for words with prefix segments but keeps their other topics', () => {
    const items = generateCorpusItems([
      row('1:1:1', prefix('bi', 'bi+'), stem('somi', 'POS:N', 'MS', 'GEN')),
      row('1:1:2', prefix('Al', 'Al+'), stem('rajuli', 'POS:N', 'MS', 'GEN')),
      row('1:1:3', stem('kitaAbN', 'POS:N', 'MS', 'NOM', 'INDEF')),
    ]);
    const ids = items.map((i) => i.id);
    expect(ids).not.toContain('q.word-types.1:1:1');
    expect(ids).not.toContain('q.word-types.1:1:2');
    expect(ids).toContain('q.word-types.1:1:3');
    expect(ids).toContain('q.definite-indefinite.1:1:2');
    expect(ids).toContain('q.cases.1:1:1');
  });

  it('explains definiteness without claiming the word starts with al', () => {
    const items = generateCorpusItems([
      row('1:1:1', prefix('bi', 'bi+'), prefix('Al', 'Al+'), stem('rajuli', 'POS:N', 'MS', 'GEN')),
      row('1:1:2', stem('kitaAbN', 'POS:N', 'MS', 'NOM', 'INDEF')),
    ]);
    const explanation = (id: string) => items.find((i) => i.id === id)!.explanation;
    expect(explanation('q.definite-indefinite.1:1:1')).toBe(
      "It has al (ٱلْ), so it is definite (ma'rifa).",
    );
    expect(explanation('q.definite-indefinite.1:1:2')).toBe(
      'It has no al (ٱلْ), so it is indefinite (nakira).',
    );
  });

  it('skips a topic when its feature is missing', () => {
    const items = generateCorpusItems([row('1:1:1', stem('kitaAbN', 'POS:N', 'NOM'))]);
    const topics = items.map((i) => i.topic);
    expect(topics).toContain('word-types');
    expect(topics).toContain('cases');
    expect(topics).not.toContain('gender');
    expect(topics).not.toContain('number');
    expect(topics).not.toContain('definite-indefinite');
    expect(topics).not.toContain('verb-tenses');
  });

  it('puts the blank marker in every choose_ending item', () => {
    const items = generateCorpusItems(
      parseCorpus(MINI_CORPUS).map((w) => ({
        location: w.location,
        chapter: w.chapter,
        verse: w.verse,
        segments: w.segments,
      })),
    );
    const endings = items.filter((i) => i.type === 'choose_ending');
    expect(endings.length).toBeGreaterThan(0);
    for (const item of endings) expect((item as { arabic: string }).arabic).toContain('____');
  });

  it('only produces items that pass the bank item schema', () => {
    const items = generateCorpusItems(
      parseCorpus(MINI_CORPUS).map((w) => ({
        location: w.location,
        chapter: w.chapter,
        verse: w.verse,
        segments: w.segments,
      })),
    );
    expect(items.length).toBeGreaterThan(5);
    for (const item of items) {
      const parsed = grammarItemSchema.safeParse(item);
      expect(parsed.success, `${item.id}: ${JSON.stringify(parsed.error?.issues)}`).toBe(true);
    }
  });
});

describe('createCorpusItemSource', () => {
  const dbReturning = (fn: () => Promise<unknown[]>) => {
    const calls = { n: 0 };
    const db = {
      asService: async (run: (q: { query: () => Promise<{ rows: unknown[] }> }) => unknown) => {
        calls.n += 1;
        return run({ query: async () => ({ rows: await fn() }) });
      },
    } as unknown as Db;
    return { db, calls };
  };

  it('generates once from the query rows and caches the result', async () => {
    const { db, calls } = dbReturning(async () => [
      { location: '1:2:3', chapter: 1, verse: 2, segments: [stem('rab~i', 'POS:N', 'M', 'GEN')] },
    ]);
    const source = createCorpusItemSource(db);
    const first = await source.get();
    expect(first.map((i) => i.id)).toContain('q.cases.1:2:3');
    expect(await source.get()).toBe(first);
    expect(calls.n).toBe(1);
  });

  it('returns [] when the query throws, logs the error, and tries again next time', async () => {
    let fail = true;
    const { db, calls } = dbReturning(async () => {
      if (fail) throw new Error('relation "quran_words" does not exist');
      return [
        { location: '1:2:3', chapter: 1, verse: 2, segments: [stem('rab~i', 'POS:N', 'M', 'GEN')] },
      ];
    });
    const warn = vi.fn();
    const source = createCorpusItemSource(db, { warn });
    expect(await source.get()).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]![1])).toMatch(/corpus/i);
    expect(warn.mock.calls[0]![0]).toMatchObject({ err: expect.any(Error) });
    fail = false;
    expect((await source.get()).length).toBeGreaterThan(0);
    expect(calls.n).toBe(2);
  });

  it('does not cache an empty result, so it retries once the corpus is imported', async () => {
    let rows: unknown[] = [];
    const { db, calls } = dbReturning(async () => rows);
    const source = createCorpusItemSource(db);
    expect(await source.get()).toEqual([]);
    rows = [
      { location: '1:2:3', chapter: 1, verse: 2, segments: [stem('rab~i', 'POS:N', 'M', 'GEN')] },
    ];
    const second = await source.get();
    expect(second.map((i) => i.id)).toContain('q.cases.1:2:3');
    expect(calls.n).toBe(2);
    expect(await source.get()).toBe(second);
    expect(calls.n).toBe(2);
  });

  it('ignores rows whose segments are not a valid array', async () => {
    const { db } = dbReturning(async () => [
      { location: '1:2:3', chapter: 1, verse: 2, segments: null },
    ]);
    expect(await createCorpusItemSource(db).get()).toEqual([]);
  });
});
