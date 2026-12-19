import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';

describe.skipIf(!TEST_DATABASE_URL)('website waitlist (join_waitlist)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let pool: pg.Pool;
  const join = async (email: string) => {
    const c = await pool.connect();
    try {
      await c.query('begin; set local role anon');
      await c.query('select public.join_waitlist($1)', [email]);
      await c.query('commit');
    } finally {
      c.release();
    }
  };
  const count = async () =>
    Number((await pool.query('select count(*) as n from public.waitlist')).rows[0].n);

  beforeAll(async () => {
    t = await createTestDb();
    pool = new pg.Pool({ connectionString: t.url, max: 8 });
  });
  afterAll(async () => {
    await pool?.end();
    await t?.drop();
  });

  it('adds an address once, whatever its case', async () => {
    await join('Reader@Example.org');
    await join('reader@example.org ');
    expect(await count()).toBe(1);
  });

  it('a flood of sign-ups stops at 100 in ten minutes, without an error', async () => {
    await Promise.all(Array.from({ length: 150 }, (_, i) => join(`bot${i}@example.org`)));
    expect(await count()).toBe(100);
    // Ten minutes on, sign-ups are taken again.
    await pool.query(`update public.waitlist set created_at = now() - interval '11 minutes'`);
    await join('late@example.org');
    expect(await count()).toBe(101);
  });
});
