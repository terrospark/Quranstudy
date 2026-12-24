import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, USER_A, USER_B } from '../helpers/userDataApp.js';
import { rankPathLemmas } from '../../src/progress/wordPath.js';

const rankingFixture = [
  {
    lemma: 'b',
    gloss: 'b',
    pos: 'N',
    root: 'root-b',
    occurrences: 4,
    surahs: [1, 2],
    example: '1:1:1',
    chapter: 1,
    verse: 1,
  },
  {
    lemma: 'a',
    gloss: 'a',
    pos: 'P',
    root: null,
    occurrences: 1,
    surahs: [1],
    example: '1:1:2',
    chapter: 1,
    verse: 1,
  },
  {
    lemma: 'd',
    gloss: 'd',
    pos: 'N',
    root: 'root-a',
    occurrences: 2,
    surahs: [1, 2],
    example: '1:2:1',
    chapter: 1,
    verse: 2,
  },
  {
    lemma: 'c',
    gloss: 'c',
    pos: 'PRON',
    root: null,
    occurrences: 1,
    surahs: [1],
    example: '1:2:2',
    chapter: 1,
    verse: 2,
  },
  {
    lemma: 'e',
    gloss: 'e',
    pos: 'N',
    root: 'root-a',
    occurrences: 2,
    surahs: [1, 2],
    example: '1:3:1',
    chapter: 1,
    verse: 3,
  },
];

describe('word path ranking', () => {
  it('puts particles and pronouns first, groups roots, and applies stable tie-breaks', () => {
    const rows = rankPathLemmas(rankingFixture);
    expect(rows.map((row) => row.lemma)).toEqual(['a', 'c', 'd', 'e', 'b']);
    expect(rows[2]!.group_key).toBe('root-a');
    expect(rows[3]!.group_key).toBe('root-a');
    expect(rankPathLemmas(rankingFixture)).toEqual(rows);
  });
});

describe.skipIf(!TEST_DATABASE_URL)('word path API (Postgres + RLS)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  let learner = '';
  const now = new Date('2026-11-17T11:00:00Z');

  beforeAll(async () => {
    t = await createTestDb();
    await createAuthUsers(t.url, [USER_A, USER_B]);
    await t.db.asService(async (q) => {
      await q.query(
        `insert into quran_roots (root, root_bw) values ('جذر', 'j*r'), ('كتب', 'ktb')`,
      );
      const entries = [
        ['2:1:1', 2, 1, 1, 'وَ', 'CONJ', 'and', null],
        ['2:1:2', 2, 1, 2, 'هُوَ', 'PRON', 'he', null],
        ['2:1:3', 2, 1, 3, 'كِتَاب', 'N', 'book', 'كتب'],
        ['2:2:1', 2, 2, 1, 'كُتُب', 'N', 'books', 'كتب'],
        ['2:2:2', 2, 2, 2, 'فِي', 'PREP', 'in', null],
      ] as const;
      for (const [location, chapter, verse, position, lemma, pos, gloss, root] of entries) {
        await q.query(
          `insert into quran_words (location, chapter, verse, position, lemma, pos, form_label, gloss, root)
           values ($1, $2, $3, $4, $5, $6, 'word', $7, $8)`,
          [location, chapter, verse, position, lemma, pos, gloss, root],
        );
      }
    });
    ({ app } = await buildUserDataApp(t.db, { now: () => now }));
    for (const user of [USER_A, USER_B]) {
      await app.inject({
        method: 'POST',
        url: '/v1/me',
        headers: auth(user),
        payload: { role: 'learner', adult_attested: true },
      });
    }
    const created = await app.inject({
      method: 'POST',
      url: '/v1/learners',
      headers: auth(USER_A),
      payload: {
        kind: 'self',
        nickname: 'Reader',
        age_band: '18_plus',
        level: 'reads_fluently',
        goal: 'understand',
      },
    });
    learner = created.json().learner.id;
  });

  afterAll(async () => {
    await app?.close();
    await t?.drop();
  });

  const get = (url: string, user = USER_A) =>
    app.inject({ method: 'GET', url, headers: auth(user) });
  const post = (url: string, payload: object, user = USER_A) =>
    app.inject({ method: 'POST', url, headers: auth(user), payload });

  it('returns deterministic stages, coverage and path particles while preserving unlock semantics', async () => {
    const url = `/v1/learners/${learner}/word-path?stage=50`;
    const response = await get(url);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      stage: 50,
      new_words_per_day: 10,
      remaining_today: 10,
      total: 5,
      stage_total: 5,
      stages: [
        { count: 50, unlocked: true, completed: false, coverage: 1 },
        { count: 150, unlocked: false, completed: false, coverage: 1 },
        { count: 300, unlocked: false, completed: false, coverage: 1 },
        { count: 500, unlocked: false, completed: false, coverage: 1 },
      ],
    });
    const items = response.json().items;
    expect(items.map((item: { lemma: string }) => item.lemma).slice(0, 3)).toEqual([
      'فِي',
      'هُوَ',
      'وَ',
    ]);
    expect(items.find((item: { lemma: string }) => item.lemma === 'كِتَاب')).toMatchObject({
      group_key: 'كتب',
      verse_key: '2:1',
    });
    expect(response.json().stages[0].coverage).toBeCloseTo(1, 10);

    const forbidden = await get(url, USER_B);
    expect(forbidden.statusCode).toBe(404);
  });

  it('enforces the learner daily cap and keeps already-started words idempotent', async () => {
    const settings = await app.inject({
      method: 'PUT',
      url: `/v1/learners/${learner}/settings`,
      headers: auth(USER_A),
      payload: { new_words_per_day: 1 },
    });
    expect(settings.statusCode).toBe(200);
    expect(settings.json().settings.new_words_per_day).toBe(1);

    const starts = [
      [`/v1/learners/${learner}/vocab/words/${encodeURIComponent('وَ')}/start`, '2:1:1'],
      [`/v1/learners/${learner}/vocab/words/${encodeURIComponent('هُوَ')}/start`, '2:1:2'],
    ] as const;
    const raced = await Promise.all(
      starts.map(([url, example]) => post(url, { example, date: '2026-11-17' })),
    );
    expect(raced.map((response) => response.statusCode).sort()).toEqual([200, 429]);
    const winner = raced.findIndex((response) => response.statusCode === 200);
    expect(
      (await post(starts[winner]![0], { example: starts[winner]![1], date: '2026-11-17' }))
        .statusCode,
    ).toBe(200);
    expect(raced.find((response) => response.statusCode === 429)?.json()).toMatchObject({
      error: { code: 'new_word_daily_cap_reached' },
    });

    const path = await get(`/v1/learners/${learner}/word-path?stage=50&date=2026-11-17`);
    expect(path.json()).toMatchObject({ new_words_per_day: 1, remaining_today: 0 });

    await app.inject({
      method: 'PUT',
      url: `/v1/learners/${learner}/settings`,
      headers: auth(USER_A),
      payload: { new_words_per_day: 0 },
    });
    const capZero = await post(
      `/v1/learners/${learner}/vocab/words/${encodeURIComponent('كِتَاب')}/start`,
      { example: '2:1:3', date: '2026-11-17' },
    );
    expect(capZero.statusCode).toBe(429);
    expect(
      (await get(`/v1/learners/${learner}/word-path?stage=50&date=2026-11-17`)).json(),
    ).toMatchObject({
      new_words_per_day: 0,
      remaining_today: 0,
    });
    await app.inject({
      method: 'PUT',
      url: `/v1/learners/${learner}/settings`,
      headers: auth(USER_A),
      payload: { new_words_per_day: 10 },
    });
  });

  it('starts a particle, reviews it once per request id, and lists due words in date order', async () => {
    const lemma = encodeURIComponent('وَ');
    const path = `/v1/learners/${learner}/vocab/words/${lemma}`;
    expect((await post(`${path}/start`, { example: '2:1:1', date: '2026-11-17' })).statusCode).toBe(
      200,
    );
    const reviewUrl = `/v1/learners/${learner}/vocab/words/${lemma}/review`;
    const body = {
      rating: 'again',
      date: '2026-11-17',
      request_id: '9f132bd4-96ac-4cac-8a50-4f31426a6c0a',
    };
    const first = await post(reviewUrl, body);
    expect(first.statusCode).toBe(200);
    expect(first.json()).toMatchObject({
      item_type: 'word',
      key: 'وَ',
      rating: 'again',
      state: 'learning',
      reps: 1,
      lapses: 0,
      due_on: '2026-11-17',
    });
    expect(await post(reviewUrl, body).then((response) => response.json())).toEqual(first.json());
    const due = (await get(`/v1/learners/${learner}/vocab/due?date=2026-11-17`)).json().due;
    expect(due).toHaveLength(1);
    expect(due[0].nextIntervals).toEqual({
      again: expect.any(String),
      hard: expect.any(String),
      good: expect.any(String),
      easy: expect.any(String),
    });
    expect(
      (
        await post(
          `/v1/learners/${learner}/vocab/words/${encodeURIComponent('فِي')}/review`,
          { ...body, request_id: '9f132bd4-96ac-4cac-8a50-4f31426a6c0b' },
          USER_B,
        )
      ).statusCode,
    ).toBe(404);
  });

  it('does not replay a stored result of another type or lemma for the same request_id', async () => {
    const lemma = encodeURIComponent('وَ');
    const path = `/v1/learners/${learner}/vocab/words/${lemma}`;
    await post(`${path}/start`, { example: '2:1:1', date: '2026-11-17' });
    const seed = (itemType: string, itemKey: string, requestId: string) =>
      t.db.asService((q) =>
        q.query(
          `insert into progress_review_events (learner_id, item_type, item_key, request_id, result)
           values ($1, $2, $3, $4, '{"item_type":"x"}'::jsonb)`,
          [learner, itemType, itemKey, requestId],
        ),
      );
    const grammarReq = '9f132bd4-96ac-4cac-8a50-4f31426a6c10';
    await seed('grammar_item', 'cases.01', grammarReq);
    const wordReq = '9f132bd4-96ac-4cac-8a50-4f31426a6c11';
    await seed('word', 'فِي', wordReq);
    for (const request_id of [grammarReq, wordReq]) {
      const res = await post(`${path}/review`, { rating: 'good', date: '2026-11-17', request_id });
      expect(res.statusCode).toBe(409);
      expect(res.json().error.message).toBe('request_id already used for another item');
    }
  });

  it('only returns FSRS-mastered lemmas in the known-word query', async () => {
    await t.db.asService((q) =>
      q.query(
        `update word_progress set fsrs_state = 2, stability = 21
          where learner_id = $1 and lemma = $2`,
        [learner, 'وَ'],
      ),
    );
    const known = await get(`/v1/learners/${learner}/vocab/known?chapter=2`);
    expect(known.statusCode).toBe(200);
    expect(known.json()).toEqual({ chapter: 2, lemmas: ['وَ'] });
  });

  describe('the new words offered are the new words accepted', () => {
    let other = '';
    const catalogWords = [
      ['وَ', '2:1:1'],
      ['هُوَ', '2:1:2'],
      ['كِتَاب', '2:1:3'],
      ['كُتُب', '2:2:1'],
      ['فِي', '2:2:2'],
    ] as const;

    beforeAll(async () => {
      const created = await post(
        '/v1/learners',
        {
          kind: 'self',
          nickname: 'Other',
          age_band: '18_plus',
          level: 'reads_fluently',
          goal: 'understand',
        },
        USER_B,
      );
      other = created.json().learner.id;
    });

    /** Words from earlier days, all waiting for review; one has no start date, as old rows do. */
    const backlog = (count: number) =>
      t.db.asService(async (q) => {
        await q.query(`delete from word_progress where learner_id = $1`, [other]);
        await q.query(
          `insert into word_progress (learner_id, lemma, state, due_on, started_on)
           select $1, 'older-' || n, 'learning', '2026-11-16',
                  case when n = 1 then null else '2026-11-10'::date end
             from generate_series(1, $2::int) n`,
          [other, count],
        );
      });
    const remaining = async () =>
      (await get(`/v1/learners/${other}/word-path?stage=50&date=2026-11-17`, USER_B)).json()
        .remaining_today;
    const start = ([lemma, example]: readonly [string, string]) =>
      post(
        `/v1/learners/${other}/vocab/words/${encodeURIComponent(lemma)}/start`,
        { example, date: '2026-11-17' },
        USER_B,
      );

    it('does not count words started today as backlog', async () => {
      await backlog(8);
      expect(await remaining()).toBe(10);
      const statuses: number[] = [];
      for (const word of catalogWords) statuses.push((await start(word)).statusCode);
      expect(statuses).toEqual([200, 200, 200, 200, 200]);
      expect(await remaining()).toBe(5);
    });

    it('still lowers the limit for an older backlog, by the same number in both places', async () => {
      await backlog(11);
      expect(await remaining()).toBe(3);
      for (const word of catalogWords.slice(0, 3)) {
        expect((await start(word)).statusCode).toBe(200);
      }
      expect(await remaining()).toBe(0);
      const refused = await start(catalogWords[3]!);
      expect(refused.statusCode).toBe(429);
      expect(refused.json().error.code).toBe('new_word_daily_cap_reached');
    });
  });
});
