import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, USER_A, USER_B } from '../helpers/userDataApp.js';

// The Fātiḥah journey (ADR 0010) against the real schema and RLS: ayat are done in order, a
// later ayah waits its turn, a replay is not counted twice, and another account sees nothing.
describe.skipIf(!TEST_DATABASE_URL)('Fātiḥah journey (Postgres + RLS)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  let learnerId: string;

  const done = (verseKey: string, user = USER_A, request_id: string = randomUUID()) =>
    app.inject({
      method: 'POST',
      url: `/v1/learners/${learnerId}/teacher/journey/ayah-done`,
      headers: auth(user),
      payload: { request_id, verseKey },
    });
  const journey = async (user = USER_A) =>
    app.inject({
      method: 'GET',
      url: `/v1/learners/${learnerId}/teacher/journey`,
      headers: auth(user),
    });
  const session = (verseKey: string) =>
    app.inject({
      method: 'GET',
      url: `/v1/learners/${learnerId}/teacher/session?verseKey=${verseKey}`,
      headers: auth(USER_A),
    });

  beforeAll(async () => {
    t = await createTestDb();
    await createAuthUsers(t.url, [USER_A, USER_B]);
    const client = new pg.Client({ connectionString: t.url });
    await client.connect();
    await client.query(
      `insert into quran_words (location, chapter, verse, position, lemma, pos, form_label, gloss)
       values ('1:1:1', 1, 1, 1, 'ٱسْم', 'N', 'noun', 'In (the) name'),
              ('1:1:2', 1, 1, 2, 'ٱللَّه', 'PN', 'proper noun', '(of) Allah'),
              ('1:1:3', 1, 1, 3, 'رَحْمَٰن', 'ADJ', 'adjective', 'the Most Gracious'),
              ('1:1:4', 1, 1, 4, 'رَحِيم', 'ADJ', 'adjective', 'the Most Merciful'),
              ('1:2:1', 1, 2, 1, 'حَمْد', 'N', 'noun', 'All praises and thanks'),
              ('1:2:2', 1, 2, 2, 'ٱللَّه', 'PN', 'proper noun', '(be) to Allah')`,
    );
    await client.end();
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

  it('starts at ayah 1 with nothing done', async () => {
    const res = await journey();
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json();
    expect(body.chapter).toBe(1);
    expect(body.current).toBe('1:1');
    expect(body.ayahs).toHaveLength(7);
    expect(body.ayahs[0]).toEqual({ verseKey: '1:1', state: 'current', completedAt: null });
  });

  it('teaches the current ayah and makes a later one wait', async () => {
    const first = await session('1:1');
    expect(first.statusCode, first.body).toBe(200);
    expect(first.json().verseKey).toBe('1:1');
    expect(first.json().session.beats.unlockAyah.verseKey).toBe('1:1');
    expect(first.json().session.target.nodeId).toMatch(/^l2:lemma:/);

    expect((await session('1:2')).statusCode).toBe(409);
    expect((await session('1:8')).statusCode).toBe(400);
    expect((await done('1:2')).statusCode).toBe(409);
  });

  it('marks ayat done in order, replays safely, and lets a done ayah be sat again', async () => {
    const id = randomUUID();
    const a = await done('1:1', USER_A, id);
    expect(a.statusCode, a.body).toBe(201);
    expect(a.json()).toEqual({ verseKey: '1:1', done: true, current: '1:2' });
    const replay = await done('1:1', USER_A, id);
    expect(replay.statusCode).toBe(200);

    const again = await done('1:1');
    expect(again.statusCode).toBe(201);
    expect(again.json().current).toBe('1:2');

    expect((await session('1:1')).statusCode).toBe(200);
    expect((await session('1:2')).statusCode).toBe(200);

    const after = (await journey()).json();
    expect(after.current).toBe('1:2');
    expect(after.ayahs[0].state).toBe('done');
    expect(typeof after.ayahs[0].completedAt).toBe('string');
  });

  it('hides the journey from another account', async () => {
    expect((await journey(USER_B)).statusCode).toBe(404);
    expect((await done('1:2', USER_B)).statusCode).toBe(404);
  });
});
