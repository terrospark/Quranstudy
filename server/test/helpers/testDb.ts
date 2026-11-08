import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { Db } from '../../src/db/db.js';

const SUPABASE_DIR = join(import.meta.dirname, '../../../supabase');

/** Base URL of a Postgres server we may create throwaway databases on (tests skip if unset). */
export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

/** Creates a fresh database with the Supabase shim and all migrations applied. */
export async function createTestDb(): Promise<{ db: Db; url: string; drop: () => Promise<void> }> {
  if (!TEST_DATABASE_URL) throw new Error('TEST_DATABASE_URL not set');
  const name = `jariya_t_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  const admin = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await admin.connect();
  await admin.query(`create database ${name}`);
  await admin.end();

  const url = new URL(TEST_DATABASE_URL);
  url.pathname = `/${name}`;
  const setup = new pg.Client({ connectionString: url.toString() });
  await setup.connect();
  await setup.query(readFileSync(join(SUPABASE_DIR, 'tests/local/00_supabase_shim.sql'), 'utf8'));
  for (const f of readdirSync(join(SUPABASE_DIR, 'migrations')).sort()) {
    await setup.query(readFileSync(join(SUPABASE_DIR, 'migrations', f), 'utf8'));
  }
  await setup.end();

  const db = Db.fromUrl(url.toString());
  return {
    db,
    url: url.toString(),
    drop: async () => {
      await db.close();
      const a = new pg.Client({ connectionString: TEST_DATABASE_URL });
      await a.connect();
      await a.query(`drop database if exists ${name} with (force)`);
      await a.end();
    },
  };
}

/** Inserts users into the shim's auth.users table. */
export async function createAuthUsers(url: string, users: { id: string; email: string }[]) {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  for (const u of users)
    await c.query('insert into auth.users (id, email) values ($1, $2)', [u.id, u.email]);
  await c.end();
}
