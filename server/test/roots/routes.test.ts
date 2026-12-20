import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { loadConfig } from '../../src/config.js';
import { createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { bwToArabic } from '../../src/roots/corpus.js';
import { importRoots } from '../../src/roots/importRoots.js';
import { MIN_ROOT_OCCURRENCES } from '../../src/roots/routes.js';
import { fakeQf, MINI_CORPUS } from './helpers.js';

const ALH = bwToArabic('Alh');
const HMD = bwToArabic('Hmd');
const get = (app: FastifyInstance, url: string) => app.inject({ method: 'GET', url });
const app_ = async (db: Awaited<ReturnType<typeof createTestDb>>['db']) =>
  buildApp({
    config: loadConfig({ NODE_ENV: 'test', RATE_LIMIT_PER_MINUTE: '10000' }),
    roots: { db },
  });

describe.skipIf(!TEST_DATABASE_URL)('root routes (Postgres)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;

  beforeAll(async () => {
    t = await createTestDb();
    await importRoots({ db: t.db, corpusText: MINI_CORPUS, qf: fakeQf(), chapters: [1] });
    const written = bwToArabic('ktb');
    const verbRows = [
      {
        location: '3:1:1',
        chapter: 3,
        verse: 1,
        features: ['STEM', 'POS:V', 'PERF', '(I)', 'LEM:ktb', 'ROOT:ktb', '3MS'],
      },
      {
        location: '3:2:1',
        chapter: 3,
        verse: 2,
        features: ['STEM', 'POS:V', 'IMPF', '(I)', 'LEM:ktb', 'ROOT:ktb', '3MS', 'MOOD:IND'],
      },
      {
        location: '3:3:1',
        chapter: 3,
        verse: 3,
        features: ['STEM', 'POS:V', 'IMPV', '(I)', 'LEM:ktb', 'ROOT:ktb', '2MS'],
      },
      {
        location: '3:4:1',
        chapter: 3,
        verse: 4,
        features: ['STEM', 'POS:V', 'PERF', '(I)', 'LEM:ktb', 'ROOT:ktb', '3MS', 'PASS'],
      },
    ];
    await t.db.asService(async (q) => {
      for (const row of verbRows) {
        await q.query(
          `insert into quran_words (location, chapter, verse, position, lemma, pos, form_label, gloss, segments)
           values ($1, $2, $3, 1, $4, 'V', 'verb', 'wrote', $5::jsonb)`,
          [
            row.location,
            row.chapter,
            row.verse,
            written,
            JSON.stringify([{ form: 'kataba', tag: 'V', features: row.features }]),
          ],
        );
      }
      await q.query(
        `insert into quran_words (location, chapter, verse, position, lemma, pos, form_label, segments)
         values ('3:5:1', 3, 5, 1, $1, 'V', 'verb', $2::jsonb)`,
        [
          written,
          JSON.stringify([
            { form: 'wa', tag: 'CONJ', features: ['PREFIX', 'wa+'] },
            {
              form: 'yaktubu',
              tag: 'V',
              features: ['STEM', 'POS:V', 'IMPF', 'LEM:ktb', 'ROOT:ktb', '3MP', 'MOOD:IND'],
            },
          ]),
        ],
      );
    });
    // Give the fixture a root that is common enough for root-of-the-day.
    await t.db.asService(async (q) => {
      for (let i = 1; i < MIN_ROOT_OCCURRENCES; i++) {
        await q.query(
          `insert into quran_words (location, chapter, verse, position, root, lemma, pos, form_label, gloss)
           values ($1, 2, $2, 1, $3, $4, 'PN', 'proper noun', 'Allah')`,
          [`2:${i}:1`, i, ALH, bwToArabic('{al~ah')],
        );
      }
      // A particle: a word with no root.
      await q.query(
        `insert into quran_words (location, chapter, verse, position, pos, form_label, gloss)
         values ('2:9:1', 2, 9, 1, 'P', 'word', 'and')`,
      );
      await q.query(
        `update quran_roots r set occurrences = c.occ, forms = c.forms
         from (select root, count(*)::int occ, count(distinct lemma)::int forms from quran_words where root is not null group by root) c
         where r.root = c.root`,
      );
    });
    app = await app_(t.db);
  });
  afterAll(async () => {
    await app.close();
    await t.drop();
  });

  it('word route returns root, meaning, form and gloss', async () => {
    const res = await get(app, '/v1/roots/word/1:2:2');
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toMatchObject({
      location: '1:2:2',
      formLabel: 'proper noun',
      gloss: '(be) to Allah',
      root: { letters: ALH },
    });
    // Brackets and leading little words are removed, lower-cased, most frequent first, at most 4.
    expect(body.root.meaning).toContain('Allah');
    expect(body.root.meaning.length).toBeLessThanOrEqual(4);
    expect(body.root.occurrences).toBe(2 + (MIN_ROOT_OCCURRENCES - 1));
    // The word's own meanings and related words come from the corpus too.
    expect(Array.isArray(body.meanings)).toBe(true);
    expect(Array.isArray(body.siblings)).toBe(true);
    expect(body.siblings.length).toBeLessThanOrEqual(2);
  });

  it('word with no root returns root null', async () => {
    const res = await get(app, '/v1/roots/word/2:9:1');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      location: '2:9:1',
      root: null,
      siblings: [],
      formLabel: 'word',
      gloss: 'and',
    });
  });

  it('grammar route describes the stem and attached segments', async () => {
    const res = await get(app, '/v1/roots/grammar/3:5:1');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      location: '3:5:1',
      lemma: bwToArabic('ktb'),
      pos: 'verb',
      aspect: 'imperfect',
      person: '3rd person',
      gender: 'masculine',
      number: 'plural',
      mood: 'indicative',
      prefixes: ['wa- (and)'],
      line: 'Verb · imperfect · 3rd person masculine plural · indicative · with prefix wa- (and)',
    });
  });

  it('lemma route returns occurrences and the attested verb paradigm', async () => {
    const url = `/v1/roots/lemma/${encodeURIComponent(bwToArabic('ktb'))}`;
    const res = await get(app, url);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      count: 5,
      occurrences: [
        { location: '3:1:1', verseKey: '3:1' },
        { location: '3:2:1', verseKey: '3:2' },
        { location: '3:3:1', verseKey: '3:3' },
        { location: '3:4:1', verseKey: '3:4' },
        { location: '3:5:1', verseKey: '3:5' },
      ],
      paradigm: expect.arrayContaining([
        expect.objectContaining({ aspect: 'perfect', person: '3rd person', voice: null, count: 1 }),
        // yaktubu (3ms, 3:2) and yaktubuuna (3mp, 3:5) are different cells of the paradigm.
        expect.objectContaining({ aspect: 'imperfect', number: 'singular', count: 1 }),
        expect.objectContaining({ aspect: 'imperfect', number: 'plural', count: 1 }),
      ]),
    });
    const paradigm = (await get(app, `${url}/paradigm`)).json();
    // Five attested words fill exactly five cells: nothing is merged or dropped.
    expect(paradigm.forms).toHaveLength(5);
    expect(paradigm.forms).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ aspect: 'perfect', voice: null, count: 1 }),
        expect.objectContaining({ aspect: 'perfect', voice: 'passive', count: 1 }),
        expect.objectContaining({ aspect: 'imperfect', number: 'singular', count: 1 }),
        expect.objectContaining({ aspect: 'imperfect', number: 'plural', count: 1 }),
        expect.objectContaining({ aspect: 'imperative', person: '2nd person', count: 1 }),
      ]),
    );
  });

  it('pages lemma occurrences with Arabic words, glosses and surah counts', async () => {
    const base = `/v1/roots/lemma/${encodeURIComponent(bwToArabic('ktb'))}/occurrences?limit=2`;
    const first = await get(app, base);
    expect(first.statusCode).toBe(200);
    expect(first.json()).toEqual({
      lemma: bwToArabic('ktb'),
      total: 5,
      next: '2',
      occurrences: [
        {
          chapter: 3,
          verse: 1,
          chapterCount: 5,
          location: '3:1:1',
          word: bwToArabic('kataba'),
          gloss: 'wrote',
          translation: null,
        },
        {
          chapter: 3,
          verse: 2,
          chapterCount: 5,
          location: '3:2:1',
          word: bwToArabic('kataba'),
          gloss: 'wrote',
          translation: null,
        },
      ],
    });

    const second = await get(app, `${base}&cursor=2`);
    expect(second.statusCode).toBe(200);
    expect(second.json()).toMatchObject({ total: 5, next: '4' });
    expect(second.json().occurrences.map((o: { location: string }) => o.location)).toEqual([
      '3:3:1',
      '3:4:1',
    ]);
    const last = await get(app, `${base}&cursor=4`);
    expect(last.json()).toMatchObject({ total: 5, next: null });
    expect(last.json().occurrences).toHaveLength(1);
    expect(last.json().occurrences[0]).toMatchObject({
      location: '3:5:1',
      word: bwToArabic('wayaktubu'),
    });
  });

  it('accepts corpus orthography marks in lemma values', async () => {
    const corpusLemma = 'أَن[بَأَ';
    await t.db.asService((q) =>
      q.query(
        `insert into quran_words (location, chapter, verse, position, lemma, pos, form_label)
         values ('3:6:1', 3, 6, 1, $1, 'N', 'noun')`,
        [corpusLemma],
      ),
    );
    const res = await get(app, `/v1/roots/lemma/${encodeURIComponent(corpusLemma)}`);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      lemma: corpusLemma,
      count: 1,
      occurrences: [{ location: '3:6:1', verseKey: '3:6' }],
      paradigm: null,
    });
  });

  it('unknown location and root return 404 not_found', async () => {
    const a = await get(app, '/v1/roots/word/99:9:9');
    expect(a.statusCode).toBe(404);
    expect(a.json().error.code).toBe('not_found');
    const b = await get(app, `/v1/roots/${encodeURIComponent('ززز')}`);
    expect(b.statusCode).toBe(404);
  });

  it('root route groups forms by count with occurrences in Quran order', async () => {
    const res = await get(app, `/v1/roots/${encodeURIComponent(HMD)}`);
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toMatchObject({ letters: HMD, occurrences: 1 });
    expect(body.forms).toEqual([
      expect.objectContaining({
        lemma: bwToArabic('Hamod'),
        formLabel: 'noun',
        count: 1,
        occurrences: [{ location: '1:2:1', verseKey: '1:2' }],
      }),
    ]);
    const alh = (await get(app, `/v1/roots/${encodeURIComponent(ALH)}`)).json();
    const locs = alh.forms.flatMap((f: { occurrences: { location: string }[] }) =>
      f.occurrences.map((o) => o.location),
    );
    expect(locs).toEqual(['1:1:2', '1:2:2', '2:1:1', '2:2:1'].slice(0, locs.length));
    expect(alh.forms[0].count).toBeGreaterThanOrEqual(alh.forms[alh.forms.length - 1].count);
  });

  it('ayah route returns every word with its root, in order, in one request', async () => {
    const res = await get(app, '/v1/roots/ayah/1:1');
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.verseKey).toBe('1:1');
    expect(body.words.map((w: { location: string }) => w.location)).toEqual([
      '1:1:1',
      '1:1:2',
      '1:1:3',
      '1:1:4',
    ]);
    expect(body.words[1]).toMatchObject({
      location: '1:1:2',
      root: { letters: ALH },
      formLabel: 'proper noun',
      gloss: '(of) Allah',
    });
    expect(body.words[1].root.occurrences).toBe(2 + (MIN_ROOT_OCCURRENCES - 1));
    const particle = (await get(app, '/v1/roots/ayah/2:9')).json();
    expect(particle.words).toEqual([
      expect.objectContaining({ location: '2:9:1', root: null, formLabel: 'word' }),
    ]);
    expect(res.headers['cache-control']).toBe('public, max-age=86400');
  });

  it('ayah route: unknown verse is 404, malformed key is 400', async () => {
    expect((await get(app, '/v1/roots/ayah/99:99')).statusCode).toBe(404);
    expect((await get(app, '/v1/roots/ayah/abc')).statusCode).toBe(400);
    expect((await get(app, '/v1/roots/ayah/1:2:3')).statusCode).toBe(400);
  });

  it('of-the-day is deterministic for date+chapter and has 3 words', async () => {
    const url = '/v1/roots/of-the-day?chapter=1&date=2026-11-09';
    const a = (await get(app, url)).json();
    const b = (await get(app, url)).json();
    expect(a).toEqual(b);
    expect(a.letters).toBe(ALH);
    expect(a.words).toHaveLength(3);
    expect(a.words[0]).toHaveProperty('location');
  });

  it('rejects malformed location, date and chapter with 400', async () => {
    expect((await get(app, '/v1/roots/word/abc')).statusCode).toBe(400);
    expect((await get(app, '/v1/roots/of-the-day?date=nope')).statusCode).toBe(400);
    expect((await get(app, '/v1/roots/of-the-day?date=2026-11-09&chapter=500')).statusCode).toBe(
      400,
    );
    expect((await get(app, '/v1/roots/not-arabic')).statusCode).toBe(400);
  });

  it('sets cache-control public, max-age=86400', async () => {
    const res = await get(app, '/v1/roots/word/1:2:2');
    expect(res.headers['cache-control']).toBe('public, max-age=86400');
  });

  it('never lets a shared cache keep an error', async () => {
    for (const url of ['/v1/roots/word/abc', '/v1/roots/ayah/99:99']) {
      const res = await get(app, url);
      expect(res.statusCode).toBeGreaterThanOrEqual(400);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    }
  });

  it('empty tables give 503 roots_unavailable', async () => {
    const empty = await createTestDb();
    const emptyApp = await app_(empty.db);
    try {
      const res = await get(emptyApp, '/v1/roots/word/1:2:2');
      expect(res.statusCode).toBe(503);
      expect(res.json().error.code).toBe('roots_unavailable');
      expect((await get(emptyApp, '/v1/roots/of-the-day?date=2026-11-09')).statusCode).toBe(503);
    } finally {
      await emptyApp.close();
      await empty.drop();
    }
  }, 30_000);
});

describe('root routes without a database', () => {
  it('answer 503 roots_unavailable', async () => {
    const app = await buildApp({ config: loadConfig({ NODE_ENV: 'test' }) });
    const res = await get(app, '/v1/roots/word/1:2:2');
    expect(res.statusCode).toBe(503);
    expect(res.json().error.code).toBe('roots_unavailable');
    await app.close();
  });
});
