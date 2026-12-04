import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, USER_A, USER_B } from '../helpers/userDataApp.js';
import { STAGE_THRESHOLDS } from '../../src/progress/learningStages.js';

describe.skipIf(!TEST_DATABASE_URL)('vocabulary records (Postgres + RLS)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  const clock = new Date('2026-11-19T11:00:00Z');

  let current: string | null = null;
  async function newLearner(user = USER_A) {
    if (current) {
      await app.inject({ method: 'DELETE', url: `/v1/learners/${current}`, headers: auth(user) });
    }
    const res = await app.inject({
      method: 'POST',
      url: '/v1/learners',
      headers: auth(user),
      payload: {
        kind: 'self',
        nickname: 'Reader',
        age_band: '18_plus',
        level: 'memorizing',
        goal: 'memorize',
      },
    });
    current = res.json().learner.id as string;
    return current;
  }

  beforeAll(async () => {
    t = await createTestDb();
    await createAuthUsers(t.url, [USER_A, USER_B]);
    ({ app } = await buildUserDataApp(t.db, { now: () => clock, meta: null }));
    for (const u of [USER_A, USER_B]) {
      await app.inject({
        method: 'POST',
        url: '/v1/me',
        headers: auth(u),
        payload: { role: 'learner', adult_attested: true },
      });
    }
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

  const reqId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

  it('creates an empty verified-lemma container (no fabricated rows)', async () => {
    const rows = await t.db.asService(async (q) => {
      const r = await q.query('select count(*)::int as n from quran_lemmas');
      return r.rows;
    });
    expect(rows[0].n).toBe(0);
  });

  it('persists FSRS state with a server-computed next review date (:904-905)', async () => {
    const id = await newLearner();
    await call(id, 'POST', '/vocab/records', { lemma: 'عِلْم' });
    const res = await call(id, 'POST', '/vocab/records/عِلْم/exercise', {
      request_id: reqId(70),
      exercise_type: 'arabic_to_meaning',
      correct: true,
      rating: 'good',
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.due_on).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(body.stability).toBeGreaterThan(0);
    expect(body.fsrs_state).toBeGreaterThanOrEqual(0);

    const row = await t.db.asService(async (q) => {
      const r = await q.query(
        `select to_char(next_review_at, 'YYYY-MM-DD') due_on, stability, fsrs_state,
                scheduler_version, reps, last_rating
           from user_vocab_records where learner_id = $1 and lemma = $2`,
        [id, 'عِلْم'],
      );
      return r.rows[0];
    });
    expect(row.due_on).toBe(body.due_on);
    expect(Number(row.stability)).toBeCloseTo(body.stability, 3);
    expect(Number(row.scheduler_version)).toBe(1);
    expect(Number(row.reps)).toBe(1);
    expect(Number(row.last_rating)).toBe(3); // FSRS Rating.Good
  });

  it('introduces a lemma and exposes the derived frequency source', async () => {
    const id = await newLearner();
    const created = await call(id, 'POST', '/vocab/records', {
      lemma: 'رَحْمَة',
      example: '1:1:1',
    });
    expect(created.statusCode).toBe(200);
    expect(created.json().learning_state).toBe('introduced');

    const list = await call(id, 'GET', '/vocab/records');
    expect(list.statusCode).toBe(200);
    expect(list.json().frequency_source).toBe('derived_unverified');
    expect(list.json().records.some((r: { lemma: string }) => r.lemma === 'رَحْمَة')).toBe(true);
  });

  it('never marks mastery after a single correct answer, and is idempotent by request_id', async () => {
    const id = await newLearner();
    await call(id, 'POST', '/vocab/records', { lemma: 'عِلْم' });
    const first = await call(id, 'POST', '/vocab/records/عِلْم/exercise', {
      request_id: reqId(1),
      exercise_type: 'arabic_to_meaning',
      correct: true,
      rating: 'good',
    });
    expect(first.statusCode).toBe(200);
    expect(first.json().learning_state).toBe('learning');
    expect(first.json().learning_state).not.toBe('mastered');

    const replay = await call(id, 'POST', '/vocab/records/عِلْم/exercise', {
      request_id: reqId(1),
      exercise_type: 'arabic_to_meaning',
      correct: true,
      rating: 'good',
    });
    expect(replay.json().replayed).toBe(true);

    // Mastery needs breadth across all four dimensions (:231, :284-300): mix the
    // first-wave meaning exercises with recognition/context/retention ones. The
    // second wave unlocks after two correct first-wave reviews.
    const mix: Record<number, string> = {
      2: 'arabic_to_meaning',
      3: 'listen_identify',
      4: 'word_in_ayah',
      5: 'fill_meaning',
      6: 'listen_identify',
      7: 'word_in_ayah',
      8: 'fill_meaning',
    };
    for (let i = 2; i <= STAGE_THRESHOLDS.mastered; i++) {
      const res = await call(id, 'POST', '/vocab/records/عِلْم/exercise', {
        request_id: reqId(i),
        exercise_type: mix[i],
        correct: true,
        rating: 'good',
      });
      expect(res.statusCode).toBe(200);
    }
    const done = await call(id, 'GET', '/vocab/records/عِلْم');
    expect(done.json().learning_state).toBe('mastered');
  });

  it('rejects second-wave exercises until they are unlocked (spec :253-254)', async () => {
    const id = await newLearner();
    await call(id, 'POST', '/vocab/records', { lemma: 'قَلْم' });
    const locked = await call(id, 'POST', '/vocab/records/قَلْم/exercise', {
      request_id: reqId(90),
      exercise_type: 'root_identification',
      correct: true,
      rating: 'good',
    });
    expect(locked.statusCode).toBe(400);
  });

  it('exposure is not recall: it never changes the learning stage', async () => {
    const id = await newLearner();
    await call(id, 'POST', '/vocab/records', { lemma: 'كِتَاب' });
    const exposure = await call(id, 'POST', '/vocab/records/كِتَاب/exposure', {
      location: '2:2:1',
      revealed: false,
      independently_recalled: false,
    });
    expect(exposure.json().context_understanding).toBe('exposed');
    expect(exposure.json().learning_state_unchanged).toBe(true);
    const rec = await call(id, 'GET', '/vocab/records/كِتَاب');
    expect(rec.json().learning_state).toBe('introduced');
  });

  it('isolates learners with RLS (USER_B cannot see USER_A)', async () => {
    const id = await newLearner(USER_A);
    await call(id, 'POST', '/vocab/records', { lemma: 'سَلَام' });
    const other = await call(id, 'GET', '/vocab/records', undefined, USER_B);
    expect(other.statusCode).toBe(404);
  });

  it('returns 503 for canonical data until a verified import exists', async () => {
    const id = await newLearner();
    const res = await call(id, 'GET', '/vocab/records/نُور/verified');
    expect(res.statusCode).toBe(503);
  });
});
