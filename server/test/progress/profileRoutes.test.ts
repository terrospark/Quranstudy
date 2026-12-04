import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, USER_A, USER_B } from '../helpers/userDataApp.js';

describe.skipIf(!TEST_DATABASE_URL)('aggregate learner profile (Postgres + RLS)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  const clock = new Date('2026-11-19T11:00:00Z');
  let learner: string;

  beforeAll(async () => {
    t = await createTestDb();
    await createAuthUsers(t.url, [USER_A, USER_B]);
    ({ app } = await buildUserDataApp(t.db, { now: () => clock, meta: null }));
    await app.inject({
      method: 'POST',
      url: '/v1/me',
      headers: auth(USER_A),
      payload: { role: 'learner', adult_attested: true },
    });
    const res = await app.inject({
      method: 'POST',
      url: '/v1/learners',
      headers: auth(USER_A),
      payload: {
        kind: 'self',
        nickname: 'Profile Reader',
        age_band: '18_plus',
        level: 'reads_fluently',
        goal: 'daily_reading',
      },
    });
    learner = res.json().learner.id as string;

    // Seed a goal so habit metrics are produced, plus real reading + vocab + hifz data.
    await t.db.asService(async (q) => {
      await q.query(
        `insert into daily_portion_settings (learner_id, unit, amount, timezone, position)
         values ($1, 'ayahs', 5, 'Africa/Lagos', '2:5')`,
        [learner],
      );
      await q.query(
        `insert into daily_portion_days (learner_id, local_date, amount_done, completed) values
           ($1, '2026-11-19', 2, true), ($1, '2026-11-18', 1, false)`,
        [learner],
      );
      await q.query(
        `insert into daily_portion_ayah_done (learner_id, local_date, verse_key) values
           ($1, '2026-11-19', '2:1'), ($1, '2026-11-19', '2:2'), ($1, '2026-11-18', '2:3')`,
        [learner],
      );
      await q.query(
        `insert into reading_time (learner_id, local_date, seconds) values ($1, '2026-11-19', 120)`,
        [learner],
      );
      await q.query(
        `insert into user_vocab_records (learner_id, lemma, learning_state, recognition_score,
           meaning_score, context_score, retention_score, total_reviews, correct_reviews, last_reviewed_on)
         values ($1, 'عِلْم', 'established', 80, 90, 70, 60, 10, 8, '2026-11-19'),
                ($1, 'قَلْب', 'learning', 40, 50, 30, 20, 5, 3, '2026-11-18')`,
        [learner],
      );
      await q.query(
        `insert into ayah_progress (learner_id, verse_key, chapter, juz, status)
         values ($1, '2:1', 2, 1, 'memorized'), ($1, '2:2', 2, 1, 'learning')`,
        [learner],
      );
    });
    // Ensure a plan exists for today (read-only aggregate must find it).
    await app.inject({
      method: 'GET',
      url: `/v1/learners/${learner}/plans/today`,
      headers: auth(USER_A),
    });
  });
  afterAll(async () => {
    await app?.close();
    await t?.drop();
  });

  it('returns identity, all progress domains and §19 analytics in one call', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/v1/learners/${learner}/profile`,
      headers: auth(USER_A),
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.identity.displayName).toBe('Profile Reader');
    expect(body.identity.level).toBe('reads_fluently');
    expect(body.date).toBe('2026-11-19');

    expect(body.reading.ayat_read).toBe(3);
    expect(body.reading.seconds).toBe(120);
    expect(body.reading.last_position).toBe('2:5');

    expect(body.habit.goal.amount).toBe(5);
    // C and G are separate (:141-142).
    expect(body.habit.consistency_28d).toBeGreaterThan(0);
    expect(typeof body.habit.goal_completion_28d).toBe('number');

    expect(body.vocabulary.introduced).toBe(2);
    expect(body.vocabulary.stageCounts.established).toBe(1);
    expect(body.vocabulary.stageCounts.learning).toBe(1);
    expect(body.vocabulary.dimensions.recognition).toBe(60); // avg of 80 and 40
    // The test DB has no corpus import, so the verified-lemma total is legitimately 0.
    expect(body.vocabulary.total).toBe(0);

    expect(body.hifz.memorized).toBe(1);
    expect(body.hifz.learning).toBe(1);
    expect(body.todayPlan).not.toBeNull();
    expect(body.analytics.recallAccuracy).toBeCloseTo(11 / 15, 2);
    expect(body.analytics.contextualUnderstanding).toBe(50);
    expect(body.algorithmVersion).toBeTruthy();
  });

  it('shows null "not yet assessed" metrics for a learner with no data', async () => {
    // A second adult cannot be self in the same account (one self learner), so use USER_B.
    await app.inject({
      method: 'POST',
      url: '/v1/me',
      headers: auth(USER_B),
      payload: { role: 'learner', adult_attested: true },
    });
    const fresh = await app.inject({
      method: 'POST',
      url: '/v1/learners',
      headers: auth(USER_B),
      payload: {
        kind: 'self',
        nickname: 'Empty',
        age_band: '18_plus',
        level: 'reads_slowly',
        goal: 'daily_reading',
      },
    });
    expect(fresh.statusCode).toBe(201);
    const id = fresh.json().learner.id as string;
    const res = await app.inject({
      method: 'GET',
      url: `/v1/learners/${id}/profile`,
      headers: auth(USER_B),
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.reading.ayat_read).toBe(0);
    expect(body.habit).toBeNull();
    expect(body.analytics.recallAccuracy).toBeNull();
    expect(body.analytics.contextualUnderstanding).toBeNull();
  });

  it('isolates learners (USER_B cannot read USER_A profile)', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/v1/learners/${learner}/profile`,
      headers: auth(USER_B),
    });
    expect(res.statusCode).toBe(404);
  });
});
