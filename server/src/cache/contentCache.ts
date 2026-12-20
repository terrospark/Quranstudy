import { LRUCache } from 'lru-cache';
import { MAX_CONTENT_CACHE_TTL_SECONDS } from '../config.js';

export interface ContentCacheOptions {
  ttlSeconds: number;
  maxEntries: number;
  /**
   * Cap on the cached responses' total size, counted as JSON characters (a rough stand-in
   * for memory). Entry count alone does not bound memory: one key can hold a large page.
   * A response bigger than an eighth of this is served but not kept.
   */
  maxBytes?: number;
  now?: () => number;
}

interface Entry {
  value: unknown;
  expiresAt: number;
}

export interface CacheResult<T> {
  value: T;
  /** Seconds until this entry expires; used for Cache-Control max-age. */
  remainingSeconds: number;
}

export const DEFAULT_MAX_BYTES = 32 * 1024 * 1024;

function jsonSize(value: unknown): number {
  try {
    return Math.max(1, JSON.stringify(value)?.length ?? 1);
  } catch {
    return Number.MAX_SAFE_INTEGER; // not serialisable: too big to keep
  }
}

/**
 * In-memory LRU cache for Quran Foundation responses.
 * Hard limit: entries never live longer than 7 days (QF Developer Terms).
 */
export class ContentCache {
  private readonly lru: LRUCache<string, Entry>;
  private readonly inflight = new Map<string, Promise<Entry>>();
  private readonly ttlMs: number;
  private readonly now: () => number;

  constructor(opts: ContentCacheOptions) {
    if (opts.ttlSeconds <= 0 || opts.ttlSeconds > MAX_CONTENT_CACHE_TTL_SECONDS) {
      throw new Error('Content cache TTL must be between 1 second and 7 days');
    }
    this.ttlMs = opts.ttlSeconds * 1000;
    this.now = opts.now ?? Date.now;
    const maxSize = opts.maxBytes ?? DEFAULT_MAX_BYTES;
    this.lru = new LRUCache<string, Entry>({
      max: opts.maxEntries,
      maxSize,
      maxEntrySize: Math.max(1, Math.floor(maxSize / 8)),
      sizeCalculation: (e, key) => key.length + jsonSize(e.value),
    });
  }

  get size(): number {
    return this.lru.size;
  }

  /** Total size of the cached responses (JSON characters plus keys). */
  get bytes(): number {
    return this.lru.calculatedSize;
  }

  has(key: string): boolean {
    const e = this.lru.peek(key);
    return !!e && e.expiresAt > this.now();
  }

  clear(): void {
    this.lru.clear();
  }

  async getOrLoad<T>(key: string, loader: () => Promise<T>): Promise<CacheResult<T>> {
    const hit = this.lru.get(key);
    if (hit && hit.expiresAt > this.now()) return this.result<T>(hit);
    if (hit) this.lru.delete(key);

    let pending = this.inflight.get(key);
    if (!pending) {
      pending = loader()
        .then((value) => {
          const entry = { value, expiresAt: this.now() + this.ttlMs };
          this.lru.set(key, entry);
          return entry;
        })
        .finally(() => this.inflight.delete(key));
      this.inflight.set(key, pending);
    }
    return this.result<T>(await pending);
  }

  private result<T>(e: Entry): CacheResult<T> {
    return {
      value: e.value as T,
      remainingSeconds: Math.max(0, Math.ceil((e.expiresAt - this.now()) / 1000)),
    };
  }
}
