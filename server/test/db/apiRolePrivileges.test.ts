import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';

/**
 * What the API roles may do directly, bypassing the server. Supabase gives anon and
 * authenticated every privilege on a new table in public, so this checks the migrations take
 * back what no client needs.
 */
describe.skipIf(!TEST_DATABASE_URL)('API role privileges', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let pool: pg.Pool;
  const can = async (role: string, table: string, privilege: string) =>
    (
      await pool.query<{ ok: boolean }>('select has_table_privilege($1, $2, $3) as ok', [
        role,
        table,
        privilege,
      ])
    ).rows[0]!.ok;

  beforeAll(async () => {
    t = await createTestDb();
    pool = new pg.Pool({ connectionString: t.url });
    // As on Supabase: every privilege to the API roles first, then the migrations' revokes.
    await pool.query(
      `grant all on public.accounts, public.tutor_daily_usage, public.vocab_lemma_frequency
         to anon, authenticated`,
    );
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    await pool.query(
      readFileSync(
        fileURLToPath(
          new URL(
            '../../../supabase/migrations/20261219000001_server_only_writes.sql',
            import.meta.url,
          ),
        ),
        'utf8',
      ),
    );
  });
  afterAll(async () => {
    await pool?.end();
    await t?.drop();
  });

  it('a user cannot delete their account row directly (only DELETE /v1/me can)', async () => {
    expect(await can('authenticated', 'public.accounts', 'DELETE')).toBe(false);
    expect(await can('authenticated', 'public.accounts', 'SELECT')).toBe(true);
    expect(await can('authenticated', 'public.accounts', 'UPDATE')).toBe(true);
    expect(await can('anon', 'public.accounts', 'SELECT')).toBe(false);
  });

  it('a user can read their tutor usage but not change it', async () => {
    expect(await can('authenticated', 'public.tutor_daily_usage', 'SELECT')).toBe(true);
    for (const p of ['INSERT', 'UPDATE', 'DELETE']) {
      expect(await can('authenticated', 'public.tutor_daily_usage', p)).toBe(false);
    }
  });

  it('the word-frequency view is for signed-in users only', async () => {
    expect(await can('anon', 'public.vocab_lemma_frequency', 'SELECT')).toBe(false);
    expect(await can('authenticated', 'public.vocab_lemma_frequency', 'SELECT')).toBe(true);
  });
});
