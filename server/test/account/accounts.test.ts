import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import {
  auth,
  buildUserDataApp,
  confirmConsent as confirmByButton,
  tokenFromEmail,
  USER_A,
  USER_B,
} from '../helpers/userDataApp.js';
import type { Email } from '../../src/email/mailer.js';
import type { Db } from '../../src/db/db.js';

const child = {
  kind: 'child',
  nickname: 'Little star',
  age_band: 'under_13',
  level: 'cannot_read',
  goal: 'learn_to_read',
};
const self = {
  kind: 'self',
  nickname: 'Me',
  age_band: '18_plus',
  level: 'reads_slowly',
  goal: 'daily_reading',
};

describe.skipIf(!TEST_DATABASE_URL)('accounts, consent and learners (Postgres + RLS)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  let sent: Email[];
  let deletedUsers: string[];
  let appleCodes: string[];
  let db: Db;
  let clock = new Date('2026-11-07T10:00:00Z');

  beforeAll(async () => {
    t = await createTestDb();
    db = t.db;
    await createAuthUsers(t.url, [USER_A, USER_B]);
    ({ app, sent, deletedUsers, appleCodes } = await buildUserDataApp(db, { now: () => clock }));
  });
  afterAll(async () => {
    await app?.close();
    await t?.drop();
  });
  beforeEach(() => {
    sent.length = 0;
  });

  const post = (url: string, user: typeof USER_A, payload?: object) =>
    app.inject({ method: 'POST', url, headers: auth(user), payload: payload ?? {} });

  async function confirmConsent(user: typeof USER_A) {
    const res = await post('/v1/consent/request', user);
    expect(res.statusCode).toBe(202);
    return confirmByButton(app, sent.at(-1)!);
  }

  it('rejects requests without a valid token', async () => {
    expect((await app.inject('/v1/me')).statusCode).toBe(401);
    const res = await app.inject({ url: '/v1/me', headers: { authorization: 'Bearer nope' } });
    expect(res.statusCode).toBe(401);
  });

  it('requires the 18+ attestation to create an account', async () => {
    const res = await post('/v1/me', USER_A, { role: 'parent' });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.message).toMatch(/18/);
  });

  it('creates accounts and reports no consent yet', async () => {
    expect(
      (await post('/v1/me', USER_A, { role: 'parent', adult_attested: true })).statusCode,
    ).toBe(201);
    expect(
      (await post('/v1/me', USER_B, { role: 'learner', adult_attested: true })).statusCode,
    ).toBe(201);
    const me = (await app.inject({ url: '/v1/me', headers: auth(USER_A) })).json();
    expect(me.account.role).toBe('parent');
    expect(me.learners).toEqual([]);
    expect(me.consent.status).toBe('none');
  });

  it('lets an adult create their own profile', async () => {
    const res = await post('/v1/learners', USER_B, self);
    expect(res.statusCode).toBe(201);
    expect(res.json().learner.kind).toBe('self');
    // only one personal profile per account
    expect((await post('/v1/learners', USER_B, self)).statusCode).toBe(409);
  });

  it('blocks child profiles until consent is confirmed by email', async () => {
    const res = await post('/v1/learners', USER_A, child);
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('consent_required');
  });

  it('emails a consent link; an invalid link is rejected', async () => {
    expect((await app.inject('/v1/consent/confirm?token=' + 'x'.repeat(43))).statusCode).toBe(400);
    const res = await post('/v1/consent/request', USER_A);
    expect(res.statusCode).toBe(202);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toBe(USER_A.email);
    expect(sent[0]!.text).toContain('https://api.jariya.test/v1/consent/confirm?token=');
    expect(sent[0]!.text).toMatch(/Nigeria Data Protection Act/);
    // Everything kept about a child (docs/PRIVACY.md) is named before the parent agrees.
    const text = sent[0]!.text.replace(/\s+/g, ' ');
    for (const kept of [
      'nickname',
      'age band',
      'reading level and goal',
      'progress',
      'sign-in name',
      'PIN',
      'devices',
      'Quran Lock',
      'apps you choose to keep open',
    ])
      expect(text).toContain(kept);
    expect(text).not.toMatch(/No real names/);
    const status = (await app.inject({ url: '/v1/consent', headers: auth(USER_A) })).json();
    expect(status.status).toBe('pending');
  });

  it('expired links do not confirm consent', async () => {
    await post('/v1/consent/request', USER_A);
    const token = tokenFromEmail(sent[0]!);
    clock = new Date(clock.getTime() + 49 * 3600_000);
    const res = await app.inject(`/v1/consent/confirm?token=${token}`);
    expect(res.statusCode).toBe(400);
    expect(res.body).toMatch(/expired/i);
  });

  it('opening the link only asks; the button confirms (link scanners cannot consent)', async () => {
    await post('/v1/consent/request', USER_A);
    const token = tokenFromEmail(sent.at(-1)!);
    const opened = await app.inject(`/v1/consent/confirm?token=${token}`);
    expect(opened.statusCode).toBe(200);
    expect(opened.body).toContain('method="post"');
    expect(opened.headers['cache-control']).toBe('no-store');
    expect(opened.headers['content-security-policy']).toContain("form-action 'self'");
    // Opening it (as a mail scanner would) changes nothing; the next test presses the button.
    const status = (await app.inject({ url: '/v1/consent', headers: auth(USER_A) })).json();
    expect(status.status).toBe('pending');
    const bad = await app.inject({
      method: 'POST',
      url: '/v1/consent/confirm',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      payload: 'token=%22%3E%3Cscript%3E',
    });
    expect(bad.statusCode).toBe(400);
    expect(bad.body).not.toContain('<script>');
  });

  it('confirms consent, then allows child profiles with child mode on', async () => {
    const res = await confirmConsent(USER_A);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.body).toMatch(/Consent confirmed/);
    expect(res.body).not.toContain(tokenFromEmail(sent.at(-1)!));
    const created = await post('/v1/learners', USER_A, child);
    expect(created.statusCode).toBe(201);
    expect(created.json().learner.child_mode).toBe(true);
    const me = (await app.inject({ url: '/v1/me', headers: auth(USER_A) })).json();
    expect(me.consent.status).toBe('confirmed');
    expect(me.learners).toHaveLength(1);
  });

  it('rate-limits consent emails', async () => {
    // B has no consent; the 4th request inside an hour is refused.
    for (let i = 0; i < 3; i++)
      expect((await post('/v1/consent/request', USER_B)).statusCode).toBe(202);
    expect((await post('/v1/consent/request', USER_B)).statusCode).toBe(429);
  });

  it('keeps other users out of a child profile (RLS)', async () => {
    const me = (await app.inject({ url: '/v1/me', headers: auth(USER_A) })).json();
    const id = me.learners[0].id;
    const patch = await app.inject({
      method: 'PATCH',
      url: `/v1/learners/${id}`,
      headers: auth(USER_B),
      payload: { nickname: 'hacked' },
    });
    expect(patch.statusCode).toBe(404);
    const del = await app.inject({
      method: 'DELETE',
      url: `/v1/learners/${id}`,
      headers: auth(USER_B),
    });
    expect(del.statusCode).toBe(404);
    const settings = await app.inject({
      method: 'PUT',
      url: `/v1/learners/${id}/settings`,
      headers: auth(USER_B),
      payload: { translation_id: 20 },
    });
    expect(settings.statusCode).toBe(403);
    const bList = (await app.inject({ url: '/v1/learners', headers: auth(USER_B) })).json();
    expect(bList.learners.every((l: { id: string }) => l.id !== id)).toBe(true);
  });

  it('saves learner settings for the owner', async () => {
    const me = (await app.inject({ url: '/v1/me', headers: auth(USER_A) })).json();
    const id = me.learners[0].id;
    const res = await app.inject({
      method: 'PUT',
      url: `/v1/learners/${id}/settings`,
      headers: auth(USER_A),
      payload: { translation_id: 131, playback_rate: 0.75, new_words_per_day: 0 },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().settings).toMatchObject({
      translation_id: 131,
      playback_rate: 0.75,
      new_words_per_day: 0,
    });
    for (const invalid of [-1, 51, 1.5]) {
      const bad = await app.inject({
        method: 'PUT',
        url: `/v1/learners/${id}/settings`,
        headers: auth(USER_A),
        payload: { new_words_per_day: invalid },
      });
      expect(bad.statusCode).toBe(400);
    }
  });

  it('validates profile input', async () => {
    const bad = [
      { ...child, nickname: 'visit https://x.example' },
      { ...child, nickname: '' },
      { ...self, age_band: 'under_13' },
      { ...child, age_band: '18_plus' },
      { ...child, email: 'kid@example.org' },
    ];
    for (const payload of bad) {
      expect(
        (await post('/v1/learners', USER_A, payload)).statusCode,
        JSON.stringify(payload),
      ).toBe(400);
    }
  });

  it('exports all of a user’s data', async () => {
    const me = (await app.inject({ url: '/v1/me', headers: auth(USER_A) })).json();
    const learnerId = me.learners[0].id as string;
    const c = new pg.Client({ connectionString: t.url });
    await c.connect();
    try {
      await c.query(
        `insert into memorization_targets (learner_id, scope, juz, weekly_pace) values ($1, 'juz', 30, 5)`,
        [learnerId],
      );
      await c.query(
        `insert into daily_portion_settings (learner_id, unit, amount, ways, memorize_unit, memorize_amount)
         values ($1, 'juz', 1, 'either', 'ayahs', 3)`,
        [learnerId],
      );
    } finally {
      await c.end();
    }
    const res = await app.inject({ url: '/v1/me/export', headers: auth(USER_A) });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.learners).toHaveLength(1);
    expect(body.parental_consents.length).toBeGreaterThan(0);
    expect(JSON.stringify(body)).not.toContain('token_hash');
    expect(Array.isArray(body.daily_portion_ayah_done)).toBe(true);
    expect(body.daily_portion_settings).toEqual([
      expect.objectContaining({
        unit: 'juz',
        ways: 'either',
        memorize_unit: 'ayahs',
        memorize_amount: 3,
      }),
    ]);
    expect(body.memorization_targets).toEqual([
      expect.objectContaining({ learner_id: learnerId, scope: 'juz', juz: 30, weekly_pace: 5 }),
    ]);
  });

  it('revoking consent deletes child profiles', async () => {
    const res = await post('/v1/consent/revoke', USER_A);
    expect(res.json().status).toBe('revoked');
    const me = (await app.inject({ url: '/v1/me', headers: auth(USER_A) })).json();
    expect(me.learners).toEqual([]);
  });

  it('deleting the account removes all data and the login', async () => {
    const res = await app.inject({ method: 'DELETE', url: '/v1/me', headers: auth(USER_B) });
    expect(res.statusCode).toBe(204);
    expect(deletedUsers).toContain(USER_B.id);
    expect(appleCodes).toEqual([]);
    const me = (await app.inject({ url: '/v1/me', headers: auth(USER_B) })).json();
    expect(me.account).toBeNull();
    expect(me.learners).toEqual([]);
  });

  it('revokes Sign in with Apple with the code the app sends', async () => {
    const res = await app.inject({
      method: 'DELETE',
      url: '/v1/me',
      headers: auth(USER_A),
      payload: { apple_authorization_code: 'apple-code-a' },
    });
    expect(res.statusCode).toBe(204);
    expect(deletedUsers).toContain(USER_A.id);
    expect(appleCodes).toEqual(['apple-code-a']);
  });
});

describe.skipIf(!TEST_DATABASE_URL)('account deletion when Apple revoke fails', () => {
  it('still deletes the account and answers 204', async () => {
    const t = await createTestDb();
    try {
      await createAuthUsers(t.url, [USER_A]);
      const { app, deletedUsers, appleCodes } = await buildUserDataApp(t.db, { failApple: true });
      await app.inject({
        method: 'POST',
        url: '/v1/me',
        headers: auth(USER_A),
        payload: { role: 'learner', adult_attested: true },
      });
      const res = await app.inject({
        method: 'DELETE',
        url: '/v1/me',
        headers: auth(USER_A),
        payload: { apple_authorization_code: 'expired' },
      });
      expect(res.statusCode).toBe(204);
      expect(appleCodes).toEqual(['expired']);
      expect(deletedUsers).toContain(USER_A.id);
      const me = (await app.inject({ url: '/v1/me', headers: auth(USER_A) })).json();
      expect(me.account).toBeNull();
      await app.close();
    } finally {
      await t.drop();
    }
  });
});
