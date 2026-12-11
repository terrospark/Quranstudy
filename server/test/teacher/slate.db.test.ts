import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, USER_A, USER_B } from '../helpers/userDataApp.js';

// The slate (ADR 0009) against the real schema and RLS: written after a lesson, offered on a later
// day, washed only by a clean reading, and never visible to another account.
describe.skipIf(!TEST_DATABASE_URL)('Teacher slate (Postgres + RLS)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  let learnerId: string;
  let clock = new Date('2026-12-11T09:00:00Z');

  const slate = (payload: Record<string, unknown>, user = USER_A) =>
    app.inject({
      method: 'POST',
      url: `/v1/learners/${learnerId}/teacher/slate`,
      headers: auth(user),
      payload: { request_id: randomUUID(), ...payload },
    });
  const feedSlate = async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/v1/learners/${learnerId}/teacher/feed`,
      headers: auth(USER_A),
    });
    expect(res.statusCode, res.body).toBe(200);
    return res.json().slate;
  };

  beforeAll(async () => {
    t = await createTestDb();
    await createAuthUsers(t.url, [USER_A, USER_B]);
    const client = new pg.Client({ connectionString: t.url });
    await client.connect();
    await client.query(
      `insert into quran_words (location, chapter, verse, position, lemma, pos, form_label)
       values ('112:1:1', 112, 1, 1, 'قَالَ', 'V', 'verb'),
              ('112:2:1', 112, 2, 1, 'ٱللَّه', 'PN', 'proper noun')`,
    );
    await client.end();
    ({ app } = await buildUserDataApp(t.db, { now: () => clock }));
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

  it('writes, offers on a later day, keeps on a slip and washes on a clean reading', async () => {
    const written = await slate({ verseKey: '112:1', kind: 'write', clean: true });
    expect(written.statusCode, written.body).toBe(201);
    expect(written.json()).toEqual({ verseKey: '112:1', onSlate: true, washed: false });

    // Not offered on the day it was written.
    expect(await feedSlate()).toBeNull();

    clock = new Date('2026-12-12T09:00:00Z');
    expect(await feedSlate()).toEqual({ verseKey: '112:1', writtenOn: '2026-12-11' });

    const slip = await slate({ verseKey: '112:1', kind: 'recall', clean: false });
    expect(slip.statusCode, slip.body).toBe(201);
    expect(slip.json()).toEqual({ verseKey: '112:1', onSlate: true, washed: false });
    expect(await feedSlate()).toEqual({ verseKey: '112:1', writtenOn: '2026-12-11' });

    const clean = await slate({ verseKey: '112:1', kind: 'recall', clean: true });
    expect(clean.json()).toEqual({ verseKey: '112:1', onSlate: false, washed: true });
    expect(await feedSlate()).toBeNull();

    // Washed: a further recall has nothing to read back.
    const again = await slate({ verseKey: '112:1', kind: 'recall', clean: true });
    expect(again.statusCode).toBe(404);
  });

  it('replays a request_id without counting it twice', async () => {
    await slate({ verseKey: '112:2', kind: 'write', clean: true });
    const id = randomUUID();
    const first = await slate({ request_id: id, verseKey: '112:2', kind: 'recall', clean: false });
    const second = await slate({ request_id: id, verseKey: '112:2', kind: 'recall', clean: false });
    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(200);
    const client = new pg.Client({ connectionString: t.url });
    await client.connect();
    const { rows } = await client.query(
      `select recall_attempts from learner_slate where learner_id = $1 and verse_key = '112:2'`,
      [learnerId],
    );
    await client.end();
    expect(rows[0].recall_attempts).toBe(1);
  });

  it('rejects an ayah that does not exist and another account', async () => {
    expect((await slate({ verseKey: '115:1', kind: 'write', clean: true })).statusCode).toBe(400);
    expect(
      (await slate({ verseKey: '112:1', kind: 'write', clean: true }, USER_B)).statusCode,
    ).toBe(404);
  });
});
