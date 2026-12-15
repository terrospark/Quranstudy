import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import type { GrammarItem } from '../../src/grammar/bank.js';
import { auth, buildUserDataApp, USER_A, USER_B } from '../helpers/userDataApp.js';

const generated = (n: number): GrammarItem => ({
  id: `q.word-types.1:1:${n}`,
  topic: 'word-types',
  type: 'multiple_choice',
  prompt: 'Is this word a noun, a verb or a particle?',
  arabic: 'بِسْمِ',
  options: ['Noun', 'Verb', 'Particle'],
  answer: 0,
  explanation: 'It names something, so it is a noun (ism).',
  source: { kind: 'quran', chapter: 1, verse: 1 },
});
const GENERATED = [1, 2, 3, 4, 5, 6].map(generated);

describe.skipIf(!TEST_DATABASE_URL)('unified review queue (Postgres + RLS)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  const clock = new Date('2026-11-19T11:00:00Z');
  let learner: string;

  beforeAll(async () => {
    t = await createTestDb();
    await createAuthUsers(t.url, [USER_A, USER_B]);
    ({ app } = await buildUserDataApp(t.db, {
      now: () => clock,
      meta: null,
      grammarCorpus: { get: async () => GENERATED },
    }));
    for (const u of [USER_A, USER_B]) {
      await app.inject({
        method: 'POST',
        url: '/v1/me',
        headers: auth(u),
        payload: { role: 'learner', adult_attested: true },
      });
    }
    const res = await app.inject({
      method: 'POST',
      url: '/v1/learners',
      headers: auth(USER_A),
      payload: {
        kind: 'self',
        nickname: 'Reader',
        age_band: '18_plus',
        level: 'memorizing',
        goal: 'memorize',
      },
    });
    learner = res.json().learner.id as string;
  });
  afterAll(async () => {
    await app?.close();
    await t?.drop();
  });

  const call = (id: string, method: 'GET' | 'POST', url: string, payload?: object, user = USER_A) =>
    app.inject({
      method,
      url: `/v1/learners/${id}${url}`,
      headers: auth(user),
      ...(payload ? { payload } : {}),
    });

  it('merges word and vocabulary due items, oldest due first with a stable tie-break', async () => {
    await t.db.asService(async (q) => {
      await q.query(
        `insert into word_progress (learner_id, lemma, state, due_on, started_on) values
           ($1, 'عِلْم', 'learning', '2026-11-17', '2026-11-01'),
           ($1, 'قَلْب', 'learning', '2026-11-18', '2026-11-01')`,
        [learner],
      );
      await q.query(
        `insert into user_vocab_records (learner_id, lemma, learning_state, next_review_at) values
           ($1, 'كِتَاب', 'learning', '2026-11-16'),
           ($1, 'نُور', 'learning', '2026-11-18')`,
        [learner],
      );
    });
    const res = await call(learner, 'GET', '/reviews/due');
    expect(res.statusCode).toBe(200);
    const due = res.json().due as Array<{ lemma: string; item_type: string; due_on: string }>;
    // 11-16 vocab, 11-17 word, then both 11-18: source asc breaks the tie (vocab < word).
    expect(due.map((d) => d.lemma)).toEqual(['كِتَاب', 'عِلْم', 'نُور', 'قَلْب']);
    expect(due.map((d) => d.item_type)).toEqual(['vocab_record', 'word', 'vocab_record', 'word']);
  });

  it('deduplicates a lemma present in both word_progress and user_vocab_records, preferring user_vocab_records', async () => {
    await t.db.asService(async (q) => {
      await q.query('delete from word_progress where learner_id = $1', [learner]);
      await q.query('delete from user_vocab_records where learner_id = $1', [learner]);
      await q.query(
        `insert into word_progress (learner_id, lemma, state, due_on, started_on)
         values ($1, 'حَمْد', 'learning', '2026-11-17', '2026-11-01')`,
        [learner],
      );
      await q.query(
        `insert into user_vocab_records (learner_id, lemma, learning_state, next_review_at)
         values ($1, 'حَمْد', 'developing', '2026-11-18')`,
        [learner],
      );
    });
    const res = await call(learner, 'GET', '/reviews/due');
    expect(res.statusCode).toBe(200);
    const due = res.json().due as Array<{ lemma: string; item_type: string; due_on: string }>;
    expect(due).toEqual([
      expect.objectContaining({ lemma: 'حَمْد', item_type: 'vocab_record', due_on: '2026-11-18' }),
    ]);
  });

  describe('grammar items', () => {
    const insertGrammar = (l: string, id: string, dueOn: string, topic = 'word-types') =>
      t.db.asService((q) =>
        q.query(
          `insert into grammar_progress (learner_id, item_id, topic, state, due_on, reps)
           values ($1, $2, $3, 'learning', $4, 1)`,
          [l, id, topic, dueOn],
        ),
      );
    // One self learner per account, so every test starts from a clean slate on the shared learner.
    const newLearner = async (_nickname: string) => {
      await t.db.asService(async (q) => {
        await q.query('delete from grammar_progress where learner_id = $1', [learner]);
        await q.query('delete from word_progress where learner_id = $1', [learner]);
        await q.query('delete from user_vocab_records where learner_id = $1', [learner]);
      });
      return learner;
    };

    it('includes due grammar items with item_type grammar_item and topic', async () => {
      const gl = await newLearner('Grammar');
      await insertGrammar(gl, 'cases.10', '2026-11-18', 'cases');
      await insertGrammar(gl, 'q.word-types.1:1:1', '2026-11-30');
      await t.db.asService((q) =>
        q.query(
          `insert into word_progress (learner_id, lemma, state, due_on, started_on)
           values ($1, 'عِلْم', 'learning', '2026-11-19', '2026-11-01')`,
          [gl],
        ),
      );
      const res = await call(gl, 'GET', '/reviews/due?include=grammar_item');
      expect(res.statusCode).toBe(200);
      const due = res.json().due as Array<Record<string, unknown>>;
      expect(due).toHaveLength(2); // future-dated grammar card is not due
      expect(due[0]).toMatchObject({
        item_type: 'grammar_item',
        key: 'cases.10',
        lemma: null,
        example: null,
        topic: 'cases',
        due_on: '2026-11-18',
      });
      expect(due[0]!.nextIntervals).toBeDefined();
      expect(due[1]).toMatchObject({ item_type: 'word', key: 'عِلْم' });
    });

    it('leaves grammar items out unless the client opts in with include=grammar_item', async () => {
      const l = await newLearner('Optin');
      await t.db.asService((q) =>
        q.query(
          `insert into word_progress (learner_id, lemma, state, due_on, started_on)
           values ($1, 'عِلْم', 'learning', '2026-11-19', '2026-11-01')`,
          [l],
        ),
      );
      await insertGrammar(l, 'cases.10', '2026-11-10', 'cases');
      const keys = async (qs: string) =>
        ((await call(l, 'GET', `/reviews/due${qs}`)).json().due as Array<{ key: string }>).map(
          (d) => d.key,
        );
      expect(await keys('')).toEqual(['عِلْم']);
      expect(await keys('?include=other')).toEqual(['عِلْم']);
      expect(await keys('?include=grammar_item')).toEqual(['cases.10', 'عِلْم']);
      expect(await keys('?include=other,grammar_item')).toEqual(['cases.10', 'عِلْم']);
    });

    it('does not count grammar toward the cap without the opt-in', async () => {
      const l = await newLearner('NoCap');
      await t.db.asService((q) =>
        q.query(
          `insert into word_progress (learner_id, lemma, state, due_on, started_on) values
             ($1, 'a', 'learning', '2026-11-10', '2026-11-01'),
             ($1, 'b', 'learning', '2026-11-11', '2026-11-01')`,
          [l],
        ),
      );
      for (const g of GENERATED) await insertGrammar(l, g.id, '2026-11-05');
      const due = (await call(l, 'GET', '/reviews/due?limit=3')).json().due as Array<{
        item_type: string;
      }>;
      expect(due.map((d) => d.item_type)).toEqual(['word', 'word']);
    });

    it('does not consult the grammar catalog without the opt-in', async () => {
      const l = await newLearner('NoCatalog');
      await insertGrammar(l, 'cases.10', '2026-11-10', 'cases');
      let calls = 0;
      const spy = await buildUserDataApp(t.db, {
        now: () => clock,
        meta: null,
        grammarCorpus: {
          get: async () => {
            calls += 1;
            return GENERATED;
          },
        },
      });
      const res = await spy.app.inject({
        method: 'GET',
        url: `/v1/learners/${l}/reviews/due`,
        headers: auth(USER_A),
      });
      await spy.app.close();
      expect(res.statusCode).toBe(200);
      expect(calls).toBe(0);
    });

    it('grammar items share the cap with words and vocabulary', async () => {
      const l = await newLearner('Cap');
      await t.db.asService(async (q) => {
        await q.query(
          `insert into word_progress (learner_id, lemma, state, due_on, started_on) values
             ($1, 'a', 'learning', '2026-11-10', '2026-11-01'),
             ($1, 'b', 'learning', '2026-11-11', '2026-11-01'),
             ($1, 'c', 'learning', '2026-11-12', '2026-11-01')`,
          [l],
        );
      });
      for (const id of ['cases.10', 'cases.02', 'naat.11', 'word-types.13'])
        await insertGrammar(l, id, '2026-11-13', 'cases');
      const res = await call(l, 'GET', '/reviews/due?limit=5&include=grammar_item');
      const due = res.json().due as Array<{ item_type: string }>;
      expect(due).toHaveLength(5);
      expect(due.filter((d) => d.item_type === 'grammar_item')).toHaveLength(2);
    });

    it('skips grammar cards whose item is no longer in the bank', async () => {
      const l = await newLearner('Gone');
      await insertGrammar(l, 'gone.99', '2026-11-10');
      await insertGrammar(l, 'cases.02', '2026-11-11', 'cases');
      const due = (await call(l, 'GET', '/reviews/due?include=grammar_item')).json().due as Array<{
        key: string;
      }>;
      expect(due.map((d) => d.key)).toEqual(['cases.02']);
    });

    it('still returns word rows when the grammar catalog fails', async () => {
      const l = await newLearner('Broken');
      await t.db.asService((q) =>
        q.query(
          `insert into word_progress (learner_id, lemma, state, due_on, started_on)
           values ($1, 'عِلْم', 'learning', '2026-11-19', '2026-11-01')`,
          [l],
        ),
      );
      await insertGrammar(l, 'cases.10', '2026-11-10', 'cases');
      const broken = await buildUserDataApp(t.db, {
        now: () => clock,
        meta: null,
        grammarCorpus: {
          get: async () => {
            throw new Error('corpus down');
          },
        },
      });
      // cases.10 is hand-authored, so catalog.get() itself throws via the corpus source
      const res = await broken.app.inject({
        method: 'GET',
        url: `/v1/learners/${l}/reviews/due?include=grammar_item`,
        headers: auth(USER_A),
      });
      await broken.app.close();
      expect(res.statusCode).toBe(200);
      expect((res.json().due as Array<{ key: string }>).map((d) => d.key)).toEqual(['عِلْم']);
    });
  });

  it('isolates learners (USER_B gets 404 on USER_A)', async () => {
    const res = await call(learner, 'GET', '/reviews/due', undefined, USER_B);
    expect(res.statusCode).toBe(404);
  });
});
