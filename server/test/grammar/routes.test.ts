import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { loadConfig } from '../../src/config.js';
import {
  isLearnerVisible,
  isMushafForm,
  loadGrammarBank,
  type GrammarItem,
} from '../../src/grammar/bank.js';
import { createGrammarCatalog } from '../../src/grammar/routes.js';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, USER_A, USER_B } from '../helpers/userDataApp.js';

const GENERATED: GrammarItem = {
  id: 'q.word-types.1:1:1',
  topic: 'word-types',
  type: 'multiple_choice',
  prompt: 'Is this word a noun, a verb or a particle?',
  arabic: 'بِسْمِ',
  options: ['Noun', 'Verb', 'Particle'],
  answer: 0,
  explanation: 'It names something, so it is a noun (ism).',
  source: { kind: 'quran', chapter: 1, verse: 1 },
};
const corpus = (items: GrammarItem[]) => ({ get: async () => items });

describe('GET /v1/grammar (public)', () => {
  const build = (items: GrammarItem[]) =>
    buildApp({
      config: loadConfig({ NODE_ENV: 'test' }),
      content: null,
      grammarCorpus: corpus(items),
    });

  it('returns 13 topics and the Learner-visible hand items with an empty corpus source', async () => {
    const app = await build([]);
    const res = await app.inject({ method: 'GET', url: '/v1/grammar?forms=mushaf' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=3600');
    const body = res.json();
    expect(body.version).toBe(loadGrammarBank().version);
    expect(body.topics).toHaveLength(13);
    const ids = body.items.map((i: { id: string }) => i.id);
    expect(ids).toEqual(
      loadGrammarBank()
        .items.filter(isLearnerVisible)
        .map((i) => i.id),
    );
    expect(ids).toEqual(expect.arrayContaining(['cases.02', 'naat.11']));
    // Invented sentences are hidden until each has a real-ayah form (ADR 0012).
    expect(ids).not.toContain('cases.01');
    // No served Quran item carries retyped Arabic: it is drawn on the Mushaf instead.
    for (const item of body.items as GrammarItem[]) {
      if (item.source.kind === 'quran') expect(item).not.toHaveProperty('arabic');
    }
    await app.close();
  });

  it('keeps items asked on the Mushaf from apps that cannot draw the ayah', async () => {
    const app = await build([]);
    const res = await app.inject({ method: 'GET', url: '/v1/grammar' });
    const items = res.json().items as GrammarItem[];
    // Every item a Learner may see is asked on the Mushaf, so an older app gets none.
    expect(items.filter(isMushafForm)).toEqual([]);
    expect(items).toEqual([]);
    await app.close();
  });

  it('has no Playground route', async () => {
    const app = await build([]);
    const res = await app.inject({
      method: 'GET',
      url: '/v1/grammar/playground?chapter=1&verse=2',
    });
    expect(res.statusCode).toBe(404);
    await app.close();
  });

  it('does not serve generated items that retype Quran words', async () => {
    const app = await build([GENERATED]);
    const res = await app.inject({ method: 'GET', url: '/v1/grammar' });
    const ids = res.json().items.map((i: { id: string }) => i.id);
    expect(ids).not.toContain('q.word-types.1:1:1');
    await app.close();
  });

  it('createGrammarCatalog indexes items by id and drops generated ids that clash', async () => {
    const clash = { ...GENERATED, id: 'cases.01' } as GrammarItem;
    const cat = await createGrammarCatalog(loadGrammarBank(), corpus([GENERATED, clash])).get();
    expect(cat.byId.get('q.word-types.1:1:1')).toBe(GENERATED);
    expect(cat.bank.items).toHaveLength(loadGrammarBank().items.length + 1);
    expect(cat.byId.get('cases.01')?.type).toBe('choose_ending');
  });
});

describe.skipIf(!TEST_DATABASE_URL)('grammar learner routes (Postgres + RLS)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  let learner: string;
  const clock = new Date('2026-11-24T11:00:00Z');
  const REQ = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

  beforeAll(async () => {
    t = await createTestDb();
    await createAuthUsers(t.url, [USER_A, USER_B]);
    ({ app } = await buildUserDataApp(t.db, {
      now: () => clock,
      meta: null,
      grammarCorpus: corpus([GENERATED]),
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

  const review = (itemId: string, payload: object, user = USER_A, id = learner) =>
    app.inject({
      method: 'POST',
      url: `/v1/learners/${id}/grammar/items/${itemId}/review`,
      headers: auth(user),
      payload,
    });
  const progress = (user = USER_A, id = learner) =>
    app.inject({
      method: 'GET',
      url: `/v1/learners/${id}/grammar/progress`,
      headers: auth(user),
    });

  it('review with correct_first_try=false stores rating again', async () => {
    const res = await review('cases.10', {
      correct_first_try: false,
      used_hint: false,
      request_id: REQ(1),
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      item_type: 'grammar_item',
      key: 'cases.10',
      topic: 'cases',
      rating: 'again',
      state: 'learning',
      reps: 1,
    });
  });

  it('review with used_hint=true stores hard', async () => {
    const res = await review('cases.02', {
      correct_first_try: true,
      used_hint: true,
      request_id: REQ(2),
      date: '2026-11-24',
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().rating).toBe('hard');
  });

  it('a clean first-try answer stores good', async () => {
    const res = await review('naat.11', {
      correct_first_try: true,
      used_hint: false,
      request_id: REQ(3),
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ rating: 'good', topic: 'naat' });
  });

  it('a generated corpus item is hidden, so it cannot be reviewed', async () => {
    const res = await review('q.word-types.1:1:1', {
      correct_first_try: true,
      used_hint: false,
      request_id: REQ(40),
    });
    expect(res.statusCode).toBe(404);
  });

  it('rejects a body containing rating', async () => {
    const res = await review('cases.10', {
      correct_first_try: true,
      used_hint: false,
      request_id: REQ(4),
      rating: 'easy',
    });
    expect(res.statusCode).toBe(400);
  });

  it('rejects a missing request_id and a bad date', async () => {
    expect(
      (await review('cases.10', { correct_first_try: true, used_hint: false })).statusCode,
    ).toBe(400);
    expect(
      (
        await review('cases.10', {
          correct_first_try: true,
          used_hint: false,
          request_id: REQ(5),
          date: '2026-02-31',
        })
      ).statusCode,
    ).toBe(400);
  });

  it('unknown item -> 404', async () => {
    const res = await review('cases.99', {
      correct_first_try: true,
      used_hint: false,
      request_id: REQ(6),
    });
    expect(res.statusCode).toBe(404);
    expect(res.json().error.message).toBe('Unknown grammar item');
  });

  it('USER_B -> 404 on USER_A learner', async () => {
    const res = await review(
      'cases.10',
      { correct_first_try: true, used_hint: false, request_id: REQ(7) },
      USER_B,
    );
    expect(res.statusCode).toBe(404);
    expect((await progress(USER_B)).statusCode).toBe(404);
  });

  it('requires sign-in', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/v1/learners/${learner}/grammar/progress`,
    });
    expect(res.statusCode).toBe(401);
  });

  it('same request_id twice -> identical body, reviewed once', async () => {
    const payload = { correct_first_try: true, used_hint: false, request_id: REQ(8) };
    const first = await review('cases.10', payload);
    const second = await review('cases.10', payload);
    expect(second.statusCode).toBe(200);
    expect(second.json()).toEqual(first.json());
    const { reps } = first.json() as { reps: number };
    const { rows } = await t.db.asService((q) =>
      q.query(`select reps from grammar_progress where learner_id = $1 and item_id = 'cases.10'`, [
        learner,
      ]),
    );
    expect(rows[0].reps).toBe(reps);
  });

  it('a request_id already used for another item -> 409', async () => {
    const payload = { correct_first_try: true, used_hint: false, request_id: REQ(9) };
    expect((await review('cases.10', payload)).statusCode).toBe(200);
    const res = await review('cases.02', payload);
    expect(res.statusCode).toBe(409);
    expect(res.json().error.message).toBe('request_id already used for another item');
  });

  it('a request_id already used by a word review -> 409 and nothing is replayed', async () => {
    await t.db.asService((q) =>
      q.query(
        `insert into progress_review_events (learner_id, item_type, item_key, request_id, result)
         values ($1, 'word', 'cases.10', $2, '{"item_type":"word","key":"cases.10"}'::jsonb)`,
        [learner, REQ(10)],
      ),
    );
    const res = await review('cases.10', {
      correct_first_try: true,
      used_hint: false,
      request_id: REQ(10),
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.message).toBe('request_id already used for another item');
  });

  it('progress counts new/learning/mastered per topic', async () => {
    await t.db.asService((q) =>
      q.query(
        `update grammar_progress set state = 'mastered' where learner_id = $1 and item_id = 'cases.02'`,
        [learner],
      ),
    );
    const res = await progress();
    expect(res.statusCode).toBe(200);
    const body = res.json() as {
      topics: { topic: string; new: number; learning: number; mastered: number }[];
      items: { item_id: string; state: string; due_on: string }[];
    };
    const countTopic = (topic: string) =>
      loadGrammarBank().items.filter((i) => i.topic === topic && isLearnerVisible(i)).length;
    expect(body.topics.map((x) => x.topic)).toHaveLength(13);
    expect(body.topics.find((x) => x.topic === 'cases')).toEqual({
      topic: 'cases',
      new: countTopic('cases') - 2,
      learning: 1,
      mastered: 1,
    });
    expect(body.topics.find((x) => x.topic === 'word-types')).toEqual({
      topic: 'word-types',
      new: countTopic('word-types'),
      // The generated item's card stays stored but is not counted: it is not shown to Learners.
      learning: 0,
      mastered: 0,
    });
    expect(body.topics.find((x) => x.topic === 'gender')).toEqual({
      topic: 'gender',
      new: countTopic('gender'),
      learning: 0,
      mastered: 0,
    });
    expect(body.items.map((i) => i.item_id).sort()).toEqual(['cases.02', 'cases.10', 'naat.11']);
    expect(body.items.find((i) => i.item_id === 'cases.02')?.state).toBe('mastered');
    expect(body.items[0]!.due_on).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('progress ignores cards whose item is no longer in the catalog', async () => {
    await t.db.asService((q) =>
      q.query(
        `insert into grammar_progress (learner_id, item_id, topic, state, due_on, reps)
         values ($1, 'cases.77', 'cases', 'learning', '2026-11-25', 1)`,
        [learner],
      ),
    );
    const body = (await progress()).json();
    expect(body.topics.find((x: { topic: string }) => x.topic === 'cases')).toMatchObject({
      learning: 1,
      mastered: 1,
    });
    expect(body.items.map((i: { item_id: string }) => i.item_id)).not.toContain('cases.77');
  });
});
