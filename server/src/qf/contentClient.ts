export interface TokenSource {
  readonly clientId: string;
  getToken(): Promise<string>;
  invalidate(): void;
}

export class UpstreamError extends Error {
  constructor(
    readonly status: number,
    readonly path: string,
  ) {
    super(`Quran Foundation API returned HTTP ${status} for ${path}`);
    this.name = 'UpstreamError';
  }
}

export interface ContentClientOptions {
  /** e.g. https://apis.quran.foundation/content/api/v4 */
  baseUrl: string;
  tokens: TokenSource;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

/** Read-only client for the Quran Foundation Content API v4. Returns upstream JSON unchanged. */
export class QfContentClient {
  private readonly fetchFn: typeof fetch;

  constructor(private readonly opts: ContentClientOptions) {
    this.fetchFn = opts.fetch ?? fetch;
  }

  /** Builds the upstream URL with query params sorted, so equal requests share a cache key. */
  buildUrl(path: string, query: Record<string, string> = {}): string {
    const params = new URLSearchParams(
      Object.entries(query).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    );
    const qs = params.toString();
    return `${this.opts.baseUrl.replace(/\/$/, '')}${path}${qs ? `?${qs}` : ''}`;
  }

  async get(path: string, query: Record<string, string> = {}): Promise<unknown> {
    const url = this.buildUrl(path, query);
    let res = await this.send(url);
    if (res.status === 401) {
      this.opts.tokens.invalidate();
      res = await this.send(url);
    }
    if (!res.ok) throw new UpstreamError(res.status, path);
    return res.json();
  }

  private async send(url: string): Promise<Response> {
    const token = await this.opts.tokens.getToken();
    return this.fetchFn(url, {
      method: 'GET',
      // The credentials are in headers fetch would resend on a cross-site redirect: follow none.
      redirect: 'error',
      headers: {
        Accept: 'application/json',
        'x-auth-token': token,
        'x-client-id': this.opts.tokens.clientId,
      },
      signal: AbortSignal.timeout(this.opts.timeoutMs ?? 10_000),
    });
  }
}
