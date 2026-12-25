import type { Db } from '../../db/db.js';

export interface SyncState {
  token: string | null;
  lastSuccessAt: Date | null;
  /** A run since the last success was refused, rather than merely finding nobody at home. */
  refused: boolean;
  /** When a run last found Quran Foundation unreachable; null after a success. */
  unreachableAt: Date | null;
}

/** One compressed block; `resource` is `group:id`. */
export interface StoredBlock {
  resource: string;
  block: number;
  body: Buffer;
}

/** Everything one run changed, saved together or not at all. */
export interface SyncWrite {
  /** Every resource asked for. Anything else held is no longer synced, so it goes. */
  keep: string[];
  /** Resources whose old blocks go before the new ones are written. */
  clear: string[];
  blocks: StoredBlock[];
  token: string;
  at: Date;
}

export interface SyncStore {
  state(filter: string): Promise<SyncState>;
  /** Takes the turn to run; false when another server process has it. */
  claim(filter: string, now: Date): Promise<boolean>;
  blocks(resource?: string): Promise<StoredBlock[]>;
  save(filter: string, write: SyncWrite): Promise<void>;
  /** Notes why a run failed: they could not be reached at `unreachableAt`, or (null) anything else. */
  fail(filter: string, unreachableAt: Date | null): Promise<void>;
}

/** Long enough for a full copy; after a crash the next process waits at most this long. */
const TURN_MS = 15 * 60_000;

export class PgSyncStore implements SyncStore {
  constructor(private readonly db: Db) {}

  async state(filter: string): Promise<SyncState> {
    const [row] = await this.db.readAsService<{
      token: string | null;
      last_success_at: Date | null;
      refused: boolean;
      unreachable_at: Date | null;
    }>(
      'select token, last_success_at, refused, unreachable_at from qf.sync_state where filter = $1',
      [filter],
    );
    return {
      token: row?.token ?? null,
      lastSuccessAt: row?.last_success_at ?? null,
      refused: row?.refused ?? false,
      unreachableAt: row?.unreachable_at ?? null,
    };
  }

  async claim(filter: string, now: Date): Promise<boolean> {
    const rows = await this.db.readAsService(
      `insert into qf.sync_state (filter, running_until) values ($1, $2)
       on conflict (filter) do update set running_until = excluded.running_until
         where qf.sync_state.running_until is null or qf.sync_state.running_until <= $3
       returning filter`,
      [filter, new Date(now.getTime() + TURN_MS), now],
    );
    return rows.length === 1;
  }

  async blocks(resource?: string): Promise<StoredBlock[]> {
    return this.db.readAsService<StoredBlock & Record<string, unknown>>(
      'select resource, block, body from qf.blocks where $1::text is null or resource = $1',
      [resource ?? null],
    );
  }

  async save(filter: string, write: SyncWrite): Promise<void> {
    await this.db.asService(async (q) => {
      await q.query('delete from qf.blocks where resource = any($1) or resource <> all($2)', [
        write.clear,
        write.keep,
      ]);
      // A place in the changes for another list would no longer match the blocks.
      await q.query('delete from qf.sync_state where filter <> $1', [filter]);
      for (let i = 0; i < write.blocks.length; i += 100) {
        const part = write.blocks.slice(i, i + 100);
        await q.query(
          `insert into qf.blocks (resource, block, body)
           select * from unnest($1::text[], $2::int[], $3::bytea[])
           on conflict (resource, block) do update set body = excluded.body`,
          [part.map((b) => b.resource), part.map((b) => b.block), part.map((b) => b.body)],
        );
      }
      await q.query(
        `insert into qf.sync_state (filter, token, last_success_at) values ($1, $2, $3)
         on conflict (filter) do update set token = excluded.token,
           last_success_at = excluded.last_success_at, refused = false, unreachable_at = null,
           running_until = null`,
        [filter, write.token, write.at],
      );
    });
  }

  async fail(filter: string, unreachableAt: Date | null): Promise<void> {
    await this.db.readAsService(
      `update qf.sync_state set refused = refused or $2::timestamptz is null,
         unreachable_at = coalesce($2, unreachable_at), running_until = null
       where filter = $1`,
      [filter, unreachableAt],
    );
  }
}
