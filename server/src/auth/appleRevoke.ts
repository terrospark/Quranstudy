import { importPKCS8, SignJWT } from 'jose';

/**
 * Apple requires apps that offer Sign in with Apple to revoke the user's Apple tokens when they
 * delete their account. The app sends a fresh one-time authorization code from Apple's sheet;
 * we trade it for a refresh token and revoke that, which also removes Jariya from the person's
 * "Sign in with Apple" list in their Apple ID settings.
 */
export interface AppleRevoker {
  revokeWithCode(authorizationCode: string): Promise<void>;
}

export interface AppleRevokeOptions {
  teamId: string;
  keyId: string;
  /** Contents of the .p8 key (PKCS#8 PEM). Literal "\n" sequences are accepted. */
  privateKey: string;
  /** The app's bundle id: the audience of tokens from the native sheet. */
  clientId: string;
  fetchFn?: typeof fetch;
  now?: () => Date;
  timeoutMs?: number;
}

const APPLE = 'https://appleid.apple.com';

export class AppleSignInRevoker implements AppleRevoker {
  private readonly fetchFn: typeof fetch;
  private readonly now: () => Date;
  private key: Promise<CryptoKey> | null = null;

  constructor(private readonly opts: AppleRevokeOptions) {
    this.fetchFn = opts.fetchFn ?? fetch;
    this.now = opts.now ?? (() => new Date());
  }

  /** The short-lived client secret Apple asks for: an ES256 JWT signed with the .p8 key. */
  async clientSecret(): Promise<string> {
    this.key ??= importPKCS8(this.opts.privateKey.replace(/\\n/g, '\n'), 'ES256');
    const iat = Math.floor(this.now().getTime() / 1000);
    return new SignJWT({})
      .setProtectedHeader({ alg: 'ES256', kid: this.opts.keyId })
      .setIssuer(this.opts.teamId)
      .setSubject(this.opts.clientId)
      .setAudience(APPLE)
      .setIssuedAt(iat)
      .setExpirationTime(iat + 300)
      .sign(await this.key);
  }

  private async post(path: string, form: Record<string, string>): Promise<Response> {
    return this.fetchFn(`${APPLE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(form).toString(),
      signal: AbortSignal.timeout(this.opts.timeoutMs ?? 10_000),
    });
  }

  async revokeWithCode(authorizationCode: string): Promise<void> {
    const client = { client_id: this.opts.clientId, client_secret: await this.clientSecret() };
    const tokenRes = await this.post('/auth/token', {
      ...client,
      grant_type: 'authorization_code',
      code: authorizationCode,
    });
    if (!tokenRes.ok) throw new Error(`Apple token exchange failed with HTTP ${tokenRes.status}`);
    const tokens = (await tokenRes.json()) as { refresh_token?: string; access_token?: string };
    const [token, hint] = tokens.refresh_token
      ? [tokens.refresh_token, 'refresh_token']
      : [tokens.access_token, 'access_token'];
    if (!token) throw new Error('Apple token exchange returned no token');
    const revokeRes = await this.post('/auth/revoke', { ...client, token, token_type_hint: hint });
    if (!revokeRes.ok) throw new Error(`Apple revoke failed with HTTP ${revokeRes.status}`);
  }
}
