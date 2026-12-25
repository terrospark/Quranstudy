import { LRUCache } from 'lru-cache';
import { resourcesFilter, type Block, type ResourceRef } from '../../qf/sync/resources.js';
import { runSync, unpackBlock, type SyncResult } from '../../qf/sync/runSync.js';
import type { SyncState, SyncStore } from '../../qf/sync/store.js';
import { SyncError, type QfSyncClient } from '../../qf/sync/syncClient.js';
import { IncompleteCopy, LocalContent } from './localContent.js';

const DAY_MS = 24 * 60 * 60_000;
/** Quran Foundation's terms: sync at least every 7 days whenever they can be reached. */
export const MOST_AGE_MS = 7 * DAY_MS;
/**
 * Past this the copy only stands in when the live API fails. A phone keeps a page 6 days, so what it
 * is given must be at most a day old for the whole to stay within 7.
 */
export const RECENT_MS = DAY_MS;
/** Twice a day, so one failed run does not make the copy a day old. */
const EVERY_MS = DAY_MS / 2;

/**
 * - fresh: synced within 7 days.
 * - outage: older, and a sync within the last day found Quran Foundation unreachable; the terms let
 *   it stay. It has to have been recorded: a fault on our side must not pass for an outage.
 * - expired: older for any other reason. Must not be used.
 * - empty: never synced.
 */
export type CopyStatus = 'fresh' | 'outage' | 'expired' | 'empty';

export function copyStatus(state: SyncState, now: number): CopyStatus {
  if (!state.lastSuccessAt) return 'empty';
  if (now - state.lastSuccessAt.getTime() < MOST_AGE_MS) return 'fresh';
  const unreachable = state.unreachableAt && now - state.unreachableAt.getTime() < DAY_MS;
  return unreachable && !state.refused ? 'outage' : 'expired';
}

export interface CopyLog {
  info(obj: object, msg: string): void;
  warn(obj: object, msg: string): void;
  error(obj: object, msg: string): void;
}

export interface ContentCopyOptions {
  client: QfSyncClient;
  store: SyncStore;
  resources: readonly ResourceRef[];
  now?: () => number;
  log?: CopyLog;
}

const EMPTY: SyncState = { token: null, lastSuccessAt: null, refused: false, unreachableAt: null };
const quiet: CopyLog = { info: () => undefined, warn: () => undefined, error: () => undefined };

/**
 * The server's own copy of the Quran text, kept through Content Sync. The database keeps it across
 * restarts; this process answers from memory (about 11 MB compressed), so opening a page costs no
 * trip to the database.
 */
export class ContentCopy {
  readonly content = new LocalContent((resource, block) => this.read(resource, block));
  private state = EMPTY;
  private bodies = new Map<string, Buffer>();
  /** Recently opened blocks, unpacked. One is about 100 KB of JSON. */
  private readonly open = new LRUCache<string, Promise<Block>>({ max: 120 });
  private readonly filter: string;
  private readonly now: () => number;
  private log: CopyLog;
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly opts: ContentCopyOptions) {
    this.filter = resourcesFilter(opts.resources);
    this.now = opts.now ?? Date.now;
    this.log = opts.log ?? quiet;
  }

  status(): CopyStatus {
    return this.bodies.size === 0 ? 'empty' : copyStatus(this.state, this.now());
  }

  get usable(): boolean {
    const status = this.status();
    return status === 'fresh' || status === 'outage';
  }

  /** How much longer the copy counts as recent; 0 when it no longer does. */
  get recentForMs(): number {
    const last = this.bodies.size === 0 ? undefined : this.state.lastSuccessAt?.getTime();
    return last === undefined ? 0 : Math.max(0, last + RECENT_MS - this.now());
  }

  get syncedAt(): Date | null {
    return this.state.lastSuccessAt;
  }

  /** Names this version of the copy, so answers built from an older one are not reused. */
  get version(): string {
    return String(this.state.lastSuccessAt?.getTime() ?? 0);
  }

  /** Reads the saved copy, when this process has not got it or another process has updated it. */
  async load(): Promise<void> {
    const state = await this.opts.store.state(this.filter);
    if (
      state.lastSuccessAt &&
      state.lastSuccessAt.getTime() !== this.state.lastSuccessAt?.getTime()
    ) {
      const bodies = new Map<string, Buffer>();
      for (const b of await this.opts.store.blocks())
        bodies.set(`${b.resource}/${b.block}`, b.body);
      this.bodies = bodies;
      this.open.clear();
    }
    this.state = state;
  }

  /** Syncs when the copy is half a day old (or missing), then takes up whatever is saved. */
  async refresh(everyMs = EVERY_MS): Promise<SyncResult | null> {
    await this.load();
    const last = this.state.lastSuccessAt?.getTime();
    if (last !== undefined && this.now() - last < everyMs) return null;
    const result = await runSync({
      client: this.opts.client,
      store: this.opts.store,
      resources: this.opts.resources,
      now: () => new Date(this.now()),
    });
    await this.load();
    if (result.status === 'done') {
      this.log.info({ changed: result.changed }, 'Quran text synced');
    } else if (result.status === 'failed') {
      const err = result.error;
      const reason = err instanceof SyncError ? `${err.kind}: ${err.message}` : 'internal error';
      // Database errors can quote what was being written; keep the content out of the log.
      const code = (err as { code?: unknown })?.code;
      const old = last === undefined || this.now() - last > 5 * DAY_MS;
      this.log[old ? 'error' : 'warn']({ reason, code }, 'Quran text sync failed');
    }
    return result;
  }

  /** Looks once an hour, so a failed run is tried again within the hour. */
  start(log: CopyLog, firstMs = 60_000, everyMs = 60 * 60_000): void {
    this.log = log;
    const look = () =>
      void this.refresh().catch((err: unknown) =>
        this.log.error({ code: (err as { code?: unknown })?.code }, 'Quran text copy unavailable'),
      );
    void this.load().catch(() => undefined); // the first look reports a database fault
    this.timer = setTimeout(() => {
      look();
      this.timer = setInterval(look, everyMs);
      this.timer.unref();
    }, firstMs);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private async read(resource: string, block: number): Promise<Block | null> {
    const key = `${resource}/${block}`;
    const body = this.bodies.get(key);
    if (!body) return null;
    let opened = this.open.get(key);
    if (!opened) {
      // A block that will not open counts as missing, so the request is read live.
      opened = unpackBlock(body).catch(() => {
        this.open.delete(key);
        this.log.error({ block: key }, 'Quran text block is damaged');
        throw new IncompleteCopy();
      });
      this.open.set(key, opened);
    }
    return opened;
  }
}
