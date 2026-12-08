import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from './helpers/testDb.js';
import { auth, buildUserDataApp, USER_A } from './helpers/userDataApp.js';

// Saving a lesson against the real schema. The route-only tests mock the database, so they
// could not see that the stored lesson id broke the lesson_progress check constraint.
describe.skipIf(!TEST_DATABASE_URL)('Quran lesson saves (Postgres + RLS)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  let learnerId: string;

  beforeAll(async () => {
    t = await createTestDb();
    await createAuthUsers(t.url, [USER_A]);
    ({ app } = await buildUserDataApp(t.db));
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
        nickname: 'Reader',
        age_band: '18_plus',
        level: 'memorizing',
        goal: 'memorize',
      },
    });
    learnerId = res.json().learner.id;
  });
  afterAll(async () => {
    await app?.close();
    await t?.drop();
  });

  it('completes a lesson and lists it as done, including on a second save', async () => {
    const url = `/v1/learners/${learnerId}/quran-lessons/stage1-lesson-1/complete`;
    const first = await app.inject({ method: 'POST', url, headers: auth(USER_A), payload: {} });
    expect(first.statusCode, first.body).toBe(200);
    expect(first.json().completedIds).toEqual(['stage1-lesson-1']);

    const again = await app.inject({ method: 'POST', url, headers: auth(USER_A), payload: {} });
    expect(again.statusCode, again.body).toBe(200);

    const progress = await app.inject({
      method: 'GET',
      url: `/v1/learners/${learnerId}/quran-lessons`,
      headers: auth(USER_A),
    });
    expect(progress.statusCode, progress.body).toBe(200);
    expect(progress.json().completedIds).toEqual(['stage1-lesson-1']);
  });
});
