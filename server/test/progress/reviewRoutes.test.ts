import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, USER_A, USER_B } from '../helpers/userDataApp.js';

describe.skipIf(!TEST_DATABASE_URL)('unified review queue (Postgres + RLS)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  const clock = new Date('2026-11-19T11:00:00Z');
  let learner: string;

  beforeAll(async () => {
    t = await createTestDb();
    await createAuthUsers(t.url, [USER_A, USER_B]);
    ({ app } = await buildUserDataApp(t.db, { now: () => clock, meta: null }));
    for (const u of [USER_A, USER_B]) {
      await app.inject({ method: 'POST', url: '/v1/me', headers: auth(u), payload: { role: 'learner', adult_attested: true } });
    }
    const res = await app.inject({
      method: 'POST', url: '/v1/learners', headers: auth(USER_A),
      payload: { kind: 'self', nickname: 'Reader', age_band: '18_plus', level: 'memorizing', goal: 'memorize' },
    });
    learner = res.json().learner.id as string;
  });
  afterAll(async () => {
    await app?.close();
    await t?.drop();
  });

  const call = (id: string, method: 'GET' | 'POST', url: string, payload?: object, user = USER_A) =>
    app.inject({ method, url: `/v1/learners/${id}${url}`, headers: auth(user), ...(payload ? { payload } : {}) });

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

  it('isolates learners (USER_B gets 404 on USER_A)', async () => {
    const res = await call(learner, 'GET', '/reviews/due', undefined, USER_B);
    expect(res.statusCode).toBe(404);
  });
});
