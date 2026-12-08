import pg from 'pg';

export type Queryable = Pick<pg.PoolClient, 'query'>;

/**
 * Postgres access with two modes:
 *  - asUser: runs as the `authenticated` role with the user's id in `request.jwt.claims`,
 *    exactly like Supabase's own API, so the row-level-security policies decide access.
 *  - asService: runs as the connection's own role (bypasses RLS). Used only for consent
 *    records and account deletion, which users must not be able to write themselves.
 */
export class Db {
  constructor(private readonly pool: pg.Pool) {}

  static fromUrl(url: string): Db {
    const pool = new pg.Pool({
      connectionString: url,
      max: 12,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
    pool.on('error', () => undefined);
    return new Db(pool);
  }

  async asUser<T>(userId: string, fn: (q: Queryable) => Promise<T>): Promise<T> {
    return this.tx(async (client) => {
      await client.query(
        `select set_config('request.jwt.claims', $1, true), set_config('role', 'authenticated', true)`,
        [JSON.stringify({ sub: userId, role: 'authenticated' })],
      );
      return fn(client);
    });
  }

  async asService<T>(fn: (q: Queryable) => Promise<T>): Promise<T> {
    return this.tx(fn);
  }

  async ping(): Promise<void> {
    await this.pool.query('select 1');
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  private async tx<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('begin');
      const result = await fn(client);
      // After a failed statement Postgres answers COMMIT with ROLLBACK instead of an error, so
      // a caught query error would otherwise lose every write while the request succeeds.
      const done = await client.query('commit');
      if (done.command === 'ROLLBACK') throw new Error('Transaction was rolled back');
      return result;
    } catch (err) {
      await client.query('rollback').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }
}

/** Maps Postgres errors to HTTP-friendly ones. */
export function pgErrorStatus(err: unknown): { status: number; code: string } | null {
  const code = (err as { code?: string })?.code;
  switch (code) {
    case '42501': // insufficient_privilege / RLS violation
      return { status: 403, code: 'forbidden' };
    case '23514': // check_violation
    case '22P02': // invalid_text_representation (e.g. bad uuid)
    case '22007':
    case '22008':
      return { status: 400, code: 'invalid_data' };
    case '23505':
      return { status: 409, code: 'conflict' };
    case '23503':
      return { status: 404, code: 'not_found' };
    default:
      return null;
  }
}
