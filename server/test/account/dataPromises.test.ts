import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { LOCK_MINUTES, REVOKED_LABEL } from '../../src/child/devices.js';
import { takeTry } from '../../src/child/parentPin.js';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, confirmConsent, USER_A, USER_B } from '../helpers/userDataApp.js';

// What docs/PRIVACY.md promises about the download and about deletion.
describe.skipIf(!TEST_DATABASE_URL)('privacy promises (Postgres)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  let clock = new Date('2026-11-25T10:00:00Z');
  const childOf: Record<string, string> = {};

  const send = (method: 'POST' | 'PUT' | 'DELETE', url: string, u: typeof USER_A, payload = {}) =>
    app.inject({ method, url, headers: auth(u), payload });
  const childLogin = (u: typeof USER_A, pin: string, deviceLabel: string) =>
    app.inject({
      method: 'POST',
      url: '/v1/child/login',
      payload: { parentEmail: u.email, username: 'kid', pin, deviceLabel, platform: 'ios' },
    });
  const rows = (sql: string, params: unknown[] = []) =>
    t.db.asService(async (q) => (await q.query(sql, params)).rows as Record<string, unknown>[]);

  beforeAll(async () => {
    t = await createTestDb();
    await createAuthUsers(t.url, [USER_A, USER_B]);
    let sent;
    ({ app, sent } = await buildUserDataApp(t.db, { now: () => clock }));
    for (const u of [USER_A, USER_B]) {
      await send('POST', '/v1/me', u, { role: 'parent', adult_attested: true });
      await send('POST', '/v1/consent/request', u);
      await confirmConsent(app, sent.at(-1)!);
      const made = await send('POST', '/v1/learners', u, {
        kind: 'child',
        nickname: 'Little star',
        age_band: 'under_13',
        level: 'cannot_read',
        goal: 'learn_to_read',
      });
      const id = made.json().learner.id as string;
      childOf[u.id] = id;
      const set = await send('PUT', `/v1/learners/${id}/login`, u, {
        username: 'kid',
        pin: '482915',
      });
      expect(set.statusCode).toBe(200);
      const phone = u === USER_A ? 'Phone of A' : 'Phone of B';
      expect((await childLogin(u, '482915', phone)).statusCode).toBeLessThan(300);
      await rows('insert into quran_lock_settings (learner_id, enabled) values ($1, true)', [id]);
    }
  });
  afterAll(async () => {
    await app?.close();
    await t?.drop();
  });

  it('the download names every table that holds something about the account', async () => {
    const body = (await app.inject({ url: '/v1/me/export', headers: auth(USER_A) })).json();
    const held = await rows(
      `select distinct c.table_name as name
         from information_schema.columns c
         join information_schema.tables b using (table_schema, table_name)
        where c.table_schema = 'public' and b.table_type = 'BASE TABLE'
          and c.column_name in ('learner_id', 'account_id', 'parent_account_id', 'plan_id')`,
    );
    expect(held.length).toBeGreaterThan(20);
    expect(held.map((r) => r.name).filter((n) => !(String(n) in body))).toEqual([]);
  });

  it('the download holds the family rows, without secrets or another family', async () => {
    const res = await app.inject({ url: '/v1/me/export', headers: auth(USER_A) });
    const body = res.json();
    expect(body.child_credentials).toEqual([
      expect.objectContaining({ learner_id: childOf[USER_A.id], username: 'kid' }),
    ]);
    expect(body.child_devices).toEqual([
      expect.objectContaining({ label: 'Phone of A', platform: 'ios' }),
    ]);
    expect(body.quran_lock_settings).toHaveLength(1);
    expect(res.body).not.toMatch(/pin_hash|token_hash|auth_user_id/);
    expect(res.body).not.toContain('Phone of B');
    expect(res.body).not.toContain(childOf[USER_B.id]);
  });

  it('deleting the account leaves only random ids of the phone, and no PIN tries', async () => {
    const key = `parent:${USER_A.id}`;
    await takeTry(t.db, [{ key, max: 5 }], clock);
    expect((await send('DELETE', '/v1/me', USER_A)).statusCode).toBe(204);
    const left = await rows('select * from child_devices where revoked_at is not null');
    expect(left).toEqual([
      expect.objectContaining({
        label: REVOKED_LABEL,
        platform: null,
        last_seen_at: null,
        learner_id: null,
        parent_account_id: null,
      }),
    ]);
    expect(await rows('select 1 from child_login_attempts where key = $1', [key])).toEqual([]);
    // The other family's phone is untouched.
    expect(await rows('select label from child_devices where revoked_at is null')).toEqual([
      { label: 'Phone of B' },
    ]);
  });

  it('tries older than the lock-out go with the next try, whoever makes it', async () => {
    await takeTry(t.db, [{ key: 'child-client:192.0.2.1', max: 5 }], clock);
    const left = () => rows("select 1 from child_login_attempts where key like 'child-client:%'");
    clock = new Date(clock.getTime() + (LOCK_MINUTES - 1) * 60_000);
    await childLogin(USER_B, '000000', 'Phone');
    expect(await left()).toHaveLength(1);
    clock = new Date(clock.getTime() + 60_000);
    await childLogin(USER_B, '000000', 'Phone');
    expect(await left()).toHaveLength(0);
  });

  it('the migration clears phones revoked before this, and keeps signed-in ones', async () => {
    await rows(
      `insert into child_devices (auth_user_id, label, platform, last_seen_at, revoked_at)
       values (gen_random_uuid(), 'Old phone', 'android', now(), now())`,
    );
    const sql = readFileSync(
      join(
        import.meta.dirname,
        '../../../supabase/migrations/20261226000001_clear_revoked_phone_details.sql',
      ),
      'utf8',
    );
    await rows(sql);
    expect(
      await rows(
        `select 1 from child_devices where revoked_at is not null
            and (label <> $1 or platform is not null or last_seen_at is not null)`,
        [REVOKED_LABEL],
      ),
    ).toEqual([]);
    expect(
      await rows('select label, platform from child_devices where revoked_at is null'),
    ).toEqual([{ label: 'Phone of B', platform: 'ios' }]);
  });
});
