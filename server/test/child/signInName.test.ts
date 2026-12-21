import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, confirmConsent, USER_A, USER_B } from '../helpers/userDataApp.js';
import type { Email } from '../../src/email/mailer.js';

const child = (nickname: string) => ({
  kind: 'child',
  nickname,
  age_band: 'under_13',
  level: 'cannot_read',
  goal: 'learn_to_read',
});

// A parent may give a child any sign-in name. Two families can use the same one, because a
// child's phone also sends the parent's email.
describe.skipIf(!TEST_DATABASE_URL)('child sign-in name (Postgres)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  let sent: Email[];
  let clock = new Date('2026-12-21T10:00:00Z');
  let a1 = '';
  let a2 = '';
  let b1 = '';

  const setLogin = (user: typeof USER_A, id: string, username: unknown, pin = '482915') =>
    app.inject({
      method: 'PUT',
      url: `/v1/learners/${id}/login`,
      headers: auth(user),
      payload: { username, pin },
    });
  const login = (parentEmail: unknown, username: string, pin: string) =>
    app.inject({
      method: 'POST',
      url: '/v1/child/login',
      payload: { parentEmail, username, pin, deviceLabel: 'Tablet' },
    });

  beforeAll(async () => {
    t = await createTestDb();
    await createAuthUsers(t.url, [USER_A, USER_B]);
    ({ app, sent } = await buildUserDataApp(t.db, { now: () => clock }));
    for (const u of [USER_A, USER_B]) {
      await app.inject({
        method: 'POST',
        url: '/v1/me',
        headers: auth(u),
        payload: { role: 'parent', adult_attested: true },
      });
      await app.inject({
        method: 'POST',
        url: '/v1/consent/request',
        headers: auth(u),
        payload: {},
      });
      await confirmConsent(app, sent.at(-1)!);
    }
    const add = async (u: typeof USER_A, nickname: string) =>
      (
        await app.inject({
          method: 'POST',
          url: '/v1/learners',
          headers: auth(u),
          payload: child(nickname),
        })
      ).json().learner.id as string;
    a1 = await add(USER_A, 'First');
    a2 = await add(USER_A, 'Second');
    b1 = await add(USER_B, 'Other');
  });
  afterAll(async () => {
    await app?.close();
    await t?.drop();
  });

  it('accepts capitals, spaces and other scripts, and gives the name back tidied', async () => {
    const spaced = await setLogin(USER_A, a1, '  Yusuf   Ali ');
    expect(spaced.statusCode).toBe(200);
    expect(spaced.json()).toEqual({ username: 'Yusuf Ali' });
    const got = await app.inject({
      method: 'GET',
      url: `/v1/learners/${a1}/login`,
      headers: auth(USER_A),
    });
    expect(got.json()).toEqual({ username: 'Yusuf Ali' });

    // A personal name in Arabic script, and one with Hausa hooked letters.
    expect((await setLogin(USER_A, a2, 'يوسف')).json()).toEqual({ username: 'يوسف' });
    expect((await setLogin(USER_A, a2, 'Ɗan Ƙarami')).json()).toEqual({ username: 'Ɗan Ƙarami' });
    // One character is enough, and so is a name with a hyphen or an apostrophe.
    expect((await setLogin(USER_A, a2, 'A')).statusCode).toBe(200);
    expect((await setLogin(USER_A, a2, "Al-Amin O'Neil")).statusCode).toBe(200);
  });

  it('refuses only an empty name and one longer than 30 characters', async () => {
    expect((await setLogin(USER_A, a2, '   ')).statusCode).toBe(400);
    expect((await setLogin(USER_A, a2, 'x'.repeat(31))).statusCode).toBe(400);
    expect((await setLogin(USER_A, a2, 'x'.repeat(30))).statusCode).toBe(200);
    expect((await setLogin(USER_A, a2, 42)).statusCode).toBe(400);
  });

  it('lets two families use the same name', async () => {
    await setLogin(USER_A, a1, 'Yusuf');
    const other = await setLogin(USER_B, b1, 'Yusuf', '730264');
    expect(other.statusCode).toBe(200);
    expect(other.json()).toEqual({ username: 'Yusuf' });
  });

  it('refuses the same name for two children of one family, whatever the capitals', async () => {
    const res = await setLogin(USER_A, a2, 'yUSUF');
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('username_taken');
    // A child keeps their own name when only the PIN changes.
    expect((await setLogin(USER_A, a1, 'Yusuf', '905173')).statusCode).toBe(200);
    expect((await setLogin(USER_A, a1, 'Yusuf')).statusCode).toBe(200);
  });

  it('never locks a parent out for trying names', async () => {
    for (let i = 0; i < 14; i++) expect((await setLogin(USER_A, a2, 'Yusuf')).statusCode).toBe(409);
    expect((await setLogin(USER_A, a2, 'Maryam')).statusCode).toBe(200);
  });

  it('signs each child in by the parent email, the name and the PIN', async () => {
    const a = await login(USER_A.email, 'Yusuf', '482915');
    expect(a.statusCode).toBe(200);
    expect(a.json().learnerId).toBe(a1);
    const b = await login(USER_B.email, 'Yusuf', '730264');
    expect(b.statusCode).toBe(200);
    expect(b.json().learnerId).toBe(b1);
    // Capitals and stray spaces in the email or the name do not matter.
    const loose = await login('  A@Example.ORG ', ' yusuf ', '482915');
    expect(loose.statusCode).toBe(200);
    expect(loose.json().learnerId).toBe(a1);
    // Capitals outside a to z compare the same way too (Hausa hooked letters here).
    await setLogin(USER_B, b1, 'Ɗan Ƙarami', '730264');
    const hooked = await login(USER_B.email, 'ɗan ƙarami', '730264');
    expect(hooked.statusCode).toBe(200);
    expect(hooked.json().learnerId).toBe(b1);
    await setLogin(USER_B, b1, 'Yusuf', '730264');
  });

  it('gives one answer for a wrong email, a wrong name and a wrong PIN', async () => {
    const wrongPin = await login(USER_A.email, 'Maryam', '000000');
    expect(wrongPin.statusCode).toBe(401);
    expect(wrongPin.json().error.code).toBe('wrong_credentials');
    // The other family's PIN does not open this family's child.
    expect((await login(USER_A.email, 'Yusuf', '730264')).json()).toEqual(wrongPin.json());
    expect((await login('nobody@example.org', 'Yusuf', '482915')).json()).toEqual(wrongPin.json());
    expect((await login(USER_A.email, 'Nobody', '482915')).json()).toEqual(wrongPin.json());
    // Without the parent's email there is no sign-in at all.
    expect((await login(undefined, 'Yusuf', '482915')).statusCode).toBe(400);
    expect((await login('not-an-email', 'Yusuf', '482915')).statusCode).toBe(400);
  });

  it('locks one child out after 5 wrong tries, and not the same name in another family', async () => {
    clock = new Date(clock.getTime() + 16 * 60_000);
    for (let i = 0; i < 5; i++) await login(USER_A.email, 'Yusuf', '000000');
    expect((await login(USER_A.email, 'Yusuf', '482915')).statusCode).toBe(429);
    // Capitals do not get round the lock-out.
    expect((await login('A@EXAMPLE.ORG', 'YUSUF', '482915')).statusCode).toBe(429);
    expect((await login(USER_B.email, 'Yusuf', '730264')).statusCode).toBe(200);
    clock = new Date(clock.getTime() + 16 * 60_000);
    expect((await login(USER_A.email, 'Yusuf', '482915')).statusCode).toBe(200);
  });
});
