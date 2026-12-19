import { AsyncLocalStorage } from 'node:async_hooks';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Db } from '../../src/db/db.js';
import { importRoots } from '../../src/roots/importRoots.js';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, USER_A } from '../helpers/userDataApp.js';
import { fakeQf, MINI_CORPUS } from '../roots/helpers.js';

/**
 * A request that opens a second pool connection while it still holds one can starve the
 * pool: with N such requests in flight every connection is held by a request waiting for
 * another, and all of them time out. Each route must take its connections one at a time.
 */
function watchNesting(db: Db): string[] {
  const holding = new AsyncLocalStorage<string>();
  const nested: string[] = [];
  const note = (name: string) => {
    const outer = holding.getStore();
    if (outer) nested.push(`${name} inside ${outer}`);
  };
  const asUser = db.asUser.bind(db);
  const asService = db.asService.bind(db);
  const readAsService = db.readAsService.bind(db);
  db.asUser = (userId, fn) => {
    note('asUser');
    return asUser(userId, (q) => holding.run('asUser', () => fn(q)));
  };
  db.asService = (fn) => {
    note('asService');
    return asService((q) => holding.run('asService', () => fn(q)));
  };
  db.readAsService = (text, values) => {
    note('readAsService');
    return readAsService(text, values);
  };
  return nested;
}

describe.skipIf(!TEST_DATABASE_URL)('one pool connection at a time per request', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  let nested: string[];
  let learner: string;
  const clock = new Date('2026-11-19T11:00:00Z');

  beforeAll(async () => {
    t = await createTestDb();
    await createAuthUsers(t.url, [USER_A]);
    await importRoots({ db: t.db, corpusText: MINI_CORPUS, qf: fakeQf(), chapters: [1] });
    nested = watchNesting(t.db);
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

  it.each([
    ['GET', '/plans/today'],
    ['POST', '/plans/generate'],
    ['GET', '/vocab/quiz?mode=meaning&count=10&chapter=1'],
    ['GET', '/vocab/words?chapter=1'],
  ] as const)('%s %s', async (method, path) => {
    nested.length = 0;
    const res = await app.inject({
      method,
      url: `/v1/learners/${learner}${path}`,
      headers: auth(USER_A),
      ...(method === 'POST' ? { payload: { force: true } } : {}),
    });
    expect(res.statusCode).toBeLessThan(300);
    expect(nested).toEqual([]);
  });
});
