import pg from 'pg';

export type Queryable = Pick<pg.PoolClient, 'query'>;

/** A value written into SQL text as an escaped literal, for readTogether. */
export const literal = (value: string): string => pg.escapeLiteral(value);

/**
 * Several reads in one trip to the database, answered in order. Each trip costs the same however
 * little it asks, so a route's independent reads go together. Statements sent together take no
 * parameters: write values in with `literal`.
 */
export async function readTogether(
  q: Queryable,
  statements: readonly string[],
): Promise<pg.QueryResult[]> {
  const result = (await q.query(statements.join(';\n'))) as unknown;
  return Array.isArray(result) ? (result as pg.QueryResult[]) : [result as pg.QueryResult];
}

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
    // One statement opens the transaction and sets the caller, saving a round trip to the
    // database on every request. A multi-statement query takes no parameters, so the claims
    // are written in as an escaped literal.
    const claims = pg.escapeLiteral(JSON.stringify({ sub: userId, role: 'authenticated' }));
    return this.tx(
      fn,
      `begin; select set_config('request.jwt.claims', ${claims}, true), set_config('role', 'authenticated', true)`,
    );
  }

  async asService<T>(fn: (q: Queryable) => Promise<T>): Promise<T> {
    return this.tx(fn);
  }

  /**
   * One read as the connection's own role (bypasses RLS, like asService), with no transaction
   * around it: a single statement is already atomic, and this costs one trip instead of three.
   */
  async readAsService<R extends pg.QueryResultRow>(text: string, values: unknown[]): Promise<R[]> {
    return (await this.pool.query<R>(text, values)).rows;
  }

  async ping(): Promise<void> {
    await this.pool.query('select 1');
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  private async tx<T>(fn: (client: pg.PoolClient) => Promise<T>, open = 'begin'): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query(open);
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
