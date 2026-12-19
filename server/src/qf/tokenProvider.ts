export interface TokenProviderOptions {
  clientId: string;
  clientSecret: string;
  /** e.g. https://oauth2.quran.foundation */
  oauthBaseUrl: string;
  scope: string;
  fetch?: typeof fetch;
  now?: () => number;
  /** Refresh this long before the token actually expires. */
  safetyWindowMs?: number;
}

interface CachedToken {
  value: string;
  expiresAt: number;
}

/**
 * OAuth2 client-credentials token for the Quran Foundation APIs.
 * The token is cached in memory until shortly before it expires, and concurrent callers
 * share a single in-flight request.
 */
export class QfTokenProvider {
  private cached: CachedToken | null = null;
  private inflight: Promise<string> | null = null;
  private readonly fetchFn: typeof fetch;
  private readonly now: () => number;
  private readonly safetyWindowMs: number;

  constructor(private readonly opts: TokenProviderOptions) {
    this.fetchFn = opts.fetch ?? fetch;
    this.now = opts.now ?? Date.now;
    this.safetyWindowMs = opts.safetyWindowMs ?? 60_000;
  }

  get clientId(): string {
    return this.opts.clientId;
  }

  async getToken(): Promise<string> {
    if (this.cached && this.now() < this.cached.expiresAt - this.safetyWindowMs) {
      return this.cached.value;
    }
    if (!this.inflight) {
      this.inflight = this.requestToken().finally(() => {
        this.inflight = null;
      });
    }
    return this.inflight;
  }

  /** Drop the cached token, e.g. after the API rejected it with 401. */
  invalidate(): void {
    this.cached = null;
  }

  private async requestToken(): Promise<string> {
    const url = `${this.opts.oauthBaseUrl.replace(/\/$/, '')}/oauth2/token`;
    const basic = Buffer.from(`${this.opts.clientId}:${this.opts.clientSecret}`).toString('base64');
    const res = await this.fetchFn(url, {
      method: 'POST',
      // The credentials are in headers fetch would resend on a cross-site redirect: follow none.
      redirect: 'error',
      headers: {
        Accept: 'application/json',
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ grant_type: 'client_credentials', scope: this.opts.scope }),
    });
    if (!res.ok) {
      // Do not include the response body: it may echo request details.
      throw new Error(`Quran Foundation token request failed with HTTP ${res.status}`);
    }
    const data = (await res.json()) as { access_token?: unknown; expires_in?: unknown };
    if (typeof data.access_token !== 'string' || typeof data.expires_in !== 'number') {
      throw new Error('Quran Foundation token response was malformed');
    }
    this.cached = { value: data.access_token, expiresAt: this.now() + data.expires_in * 1000 };
    return data.access_token;
  }
}
