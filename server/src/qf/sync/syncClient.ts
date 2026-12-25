import type { TokenSource } from '../contentClient.js';
import type { Row } from './resources.js';

/** One change in Quran Foundation's list of changes. */
export interface Mutation {
  sequence: number;
  type: string;
  resource_group: string;
  resource_id: number;
  record_type: string | null;
  record_key: string | null;
  data: Row | null;
  snapshot_url: string | null;
}

export interface SyncPage {
  mutations: Mutation[];
  nextPageUrl: string | null;
  /** Only the last page's token may be kept. */
  nextSyncToken: string | null;
}

/**
 * - unreachable: Quran Foundation could not be reached or is overloaded. The terms allow the last
 *   copy to stay in use through this, however long it lasts.
 * - restart: the saved place in the list of changes is no longer valid; start again from a full copy.
 * - rejected: they answered, and said no (or answered nonsense). The copy may not outlive 7 days.
 */
export type SyncErrorKind = 'unreachable' | 'restart' | 'rejected';

export class SyncError extends Error {
  constructor(
    readonly kind: SyncErrorKind,
    message: string,
  ) {
    super(message);
  }
}

export interface SyncClientOptions {
  /** The Content API base, ending in /api/v4. */
  baseUrl: string;
  tokens: TokenSource;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

const RESTART_CODES = new Set(['resync_required', 'token_filter_mismatch', 'invalid_sync_token']);

/** Speaks Quran Foundation's Content Sync protocol, the permitted way to keep a copy. */
export class QfSyncClient {
  private readonly base: string;
  private readonly fetchFn: typeof fetch;

  constructor(private readonly opts: SyncClientOptions) {
    this.base = opts.baseUrl.replace(/\/$/, '');
    this.fetchFn = opts.fetch ?? fetch;
  }

  /** The changes since `token`, or the whole list of resources when there is no token yet. */
  async firstPage(resources: string, token: string | null): Promise<SyncPage> {
    const query = new URLSearchParams({ resources, per_page: '100' });
    if (token) query.set('sync_token', token);
    else query.set('bootstrap', 'true');
    return this.page(`${this.base}/resources/sync?${query}`);
  }

  async nextPage(url: string): Promise<SyncPage> {
    return this.page(this.resolve(url));
  }

  /** Every row of one resource as it stands now. */
  async snapshot(url: string): Promise<Row[]> {
    const body = (await this.get(this.resolve(url))) as { records?: unknown };
    if (!Array.isArray(body?.records)) throw new SyncError('rejected', 'malformed snapshot');
    return body.records as Row[];
  }

  /** Links in answers are paths like /api/v4/resources/…; anything else is not followed. */
  private resolve(url: string): string {
    if (!/^\/api\/v4\/resources\/[^\\]*$/.test(url) || url.includes('..')) {
      throw new SyncError('rejected', 'unexpected link in a sync answer');
    }
    return this.base + url.slice('/api/v4'.length);
  }

  private async page(url: string): Promise<SyncPage> {
    const body = (await this.get(url)) as {
      sync?: {
        mutations?: unknown;
        has_more?: unknown;
        next_page_url?: unknown;
        next_sync_token?: unknown;
      };
    };
    if (!Array.isArray(body?.sync?.mutations)) {
      throw new SyncError('rejected', 'malformed sync answer');
    }
    const { has_more: more, next_page_url: next, next_sync_token: token } = body.sync;
    if (more === true && typeof next !== 'string') {
      throw new SyncError('rejected', 'sync answer has more pages but no link to them');
    }
    return {
      mutations: body.sync.mutations as Mutation[],
      nextPageUrl: more === true ? (next as string) : null,
      nextSyncToken: typeof token === 'string' ? token : null,
    };
  }

  private async get(url: string, retried = false): Promise<unknown> {
    let res: Response;
    try {
      const token = await this.opts.tokens.getToken();
      res = await this.fetchFn(url, {
        redirect: 'error',
        headers: {
          Accept: 'application/json',
          'x-auth-token': token,
          'x-client-id': this.opts.tokens.clientId,
        },
        signal: AbortSignal.timeout(this.opts.timeoutMs ?? 120_000),
      });
    } catch (err) {
      // The token request fails with "HTTP 4xx" when the credentials or the scope are refused.
      const refused = /HTTP 4(?!29)\d\d/.exec(err instanceof Error ? err.message : '');
      throw new SyncError(refused ? 'rejected' : 'unreachable', refused?.[0] ?? 'no answer');
    }
    if (res.status === 401 && !retried) {
      this.opts.tokens.invalidate();
      return this.get(url, true);
    }
    if (res.ok) {
      try {
        return await res.json();
      } catch {
        // Cut off part way, or not JSON: neither says our access has ended.
        throw new SyncError('unreachable', 'the answer broke off');
      }
    }
    if (res.status === 429 || res.status >= 500) {
      throw new SyncError('unreachable', `HTTP ${res.status}`);
    }
    const code = await res
      .json()
      .then((b) => (b as { error?: { code?: unknown } })?.error?.code)
      .catch(() => undefined);
    const restart = res.status === 410 || (typeof code === 'string' && RESTART_CODES.has(code));
    throw new SyncError(restart ? 'restart' : 'rejected', `HTTP ${res.status}`);
  }
}
