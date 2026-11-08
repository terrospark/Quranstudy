import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { loadConfig } from '../../src/config.js';
import {
  catalogSchema,
  lessonBadges,
  loadCatalog,
  streakBadges,
} from '../../src/lessons/catalog.js';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, USER_A, USER_B } from '../helpers/userDataApp.js';

describe('lesson catalog', () => {
  const catalog = loadCatalog();

  it('ships a valid placeholder catalog with letters, sounds and joining', () => {
    expect(catalog.units.map((u) => u.id)).toEqual(['letters', 'sounds', 'joining']);
    expect(catalog.units[0]!.lessons.flatMap((l) => l.items)).toHaveLength(28);
  });

  it('only accepts https audio URLs', () => {
    const bad = structuredClone(catalog);
    bad.units[0]!.lessons[0]!.items[0]!.audio = 'http://insecure.example/a.mp3';
    expect(catalogSchema.safeParse(bad).success).toBe(false);
  });

  it('awards badges for the first lesson and complete units', () => {
    expect(lessonBadges(catalog, new Set())).toEqual([]);
    expect(lessonBadges(catalog, new Set(['letters.1']))).toEqual(['first_lesson']);
    expect(lessonBadges(catalog, new Set(['joining.1']))).toEqual(['first_lesson', 'unit_joining']);
  });

  it('awards streak badges', () => {
    expect(streakBadges(2)).toEqual([]);
    expect(streakBadges(7)).toEqual(['streak_3', 'streak_7']);
  });

  it('is served publicly', async () => {
    const app = await buildApp({ config: loadConfig({ NODE_ENV: 'test' }), content: null });
    const res = await app.inject('/v1/lessons');
    expect(res.statusCode).toBe(200);
    expect(res.json().units).toHaveLength(3);
    await app.close();
  });
});

describe.skipIf(!TEST_DATABASE_URL)('lesson progress and badges (Postgres + RLS)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  let learnerId: string;

  beforeAll(async () => {
    t = await createTestDb();
    await createAuthUsers(t.url, [USER_A, USER_B]);
    ({ app } = await buildUserDataApp(t.db));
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
        nickname: 'Beginner',
        age_band: '18_plus',
        level: 'cannot_read',
        goal: 'learn_to_read',
      },
    });
    learnerId = res.json().learner.id;
  });
  afterAll(async () => {
    await app?.close();
    await t?.drop();
  });

  const put = (lesson: string, stars: number, user = USER_A) =>
    app.inject({
      method: 'PUT',
      url: `/v1/learners/${learnerId}/lessons/${lesson}`,
      headers: auth(user),
      payload: { stars },
    });

  it('records stars, keeps the best score and awards badges once', async () => {
    let res = await put('joining.1', 2);
    expect(res.json()).toMatchObject({ stars: 2, new_badges: ['first_lesson', 'unit_joining'] });
    res = await put('joining.1', 1);
    expect(res.json()).toMatchObject({ stars: 2, new_badges: [] });
    res = await put('joining.1', 3);
    expect(res.json().stars).toBe(3);
    const list = (
      await app.inject({ url: `/v1/learners/${learnerId}/lessons`, headers: auth(USER_A) })
    ).json();
    expect(list.progress).toEqual([{ lesson_id: 'joining.1', stars: 3 }]);
    expect(list.badges.map((b: { badge_key: string }) => b.badge_key)).toEqual([
      'first_lesson',
      'unit_joining',
    ]);
  });

  it('rejects unknown lessons and other users', async () => {
    expect((await put('nope.1', 3)).statusCode).toBe(404);
    expect((await put('letters.1', 3, USER_B)).statusCode).toBe(404);
  });
});
